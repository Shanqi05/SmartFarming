"""Integration tests for the C++ CLI; standard Python libraries only."""
import copy
import json
import os
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXE = Path(os.environ.get("IRRIGATION_EXE", ROOT.parents[1] / "Irrigation Dashboard and Control Interface" / "runtime/controller" /
           ("irrigation_controller.exe" if os.name == "nt" else "irrigation_controller")))
BASE = json.loads((ROOT / "sample_input.json").read_text(encoding="utf-8"))


def send_raw(*arguments):
    result = subprocess.run(
        [str(EXE), *arguments], capture_output=True, text=True, timeout=5
    )
    if result.returncode != 0:
        raise AssertionError(f"Non-zero exit: {result.returncode}: {result.stderr}")
    if result.stderr:
        raise AssertionError(f"Unexpected stderr: {result.stderr}")
    if len(result.stdout.splitlines()) != 1:
        raise AssertionError(f"Expected one JSON line: {result.stdout!r}")
    return json.loads(result.stdout)


def send(data):
    return send_raw(json.dumps(data).encode("utf-8").hex())


def make_input(soil=25, mode="auto", command="off", previous=False,
               water=0, elapsed=0, tick=1):
    data = copy.deepcopy(BASE)
    data["sensor"].update(soil_moisture=soil, tick_id=tick)
    data.update(mode=mode, manual_command=command, previous_pump_on=previous,
                previous_water_liters=water, elapsed_seconds=elapsed)
    return data


class ControllerTests(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        if not EXE.is_file():
            raise FileNotFoundError(f"Compile main.cpp first: {EXE}")

    def assert_decision(self, data, pump, reason, water=0, safety=False):
        result = send(data)
        self.assertEqual(set(result), {
            "ok", "tick_id", "mode", "pump_on", "water_liters",
            "reason", "safety_stop"
        })
        self.assertIs(result["ok"], True)
        self.assertIs(type(result["tick_id"]), int)
        self.assertIn(type(result["water_liters"]), (float, int))
        self.assertEqual(result["tick_id"], data["sensor"]["tick_id"])
        self.assertEqual(result["mode"], data["mode"])
        self.assertIs(result["pump_on"], pump)
        self.assertIs(result["safety_stop"], safety)
        self.assertEqual(result["reason"], reason)
        self.assertAlmostEqual(result["water_liters"], water, places=9)
        return result

    def assert_error(self, result, tick=None):
        self.assertEqual(set(result), {"ok", "tick_id", "error"})
        self.assertIs(result["ok"], False)
        self.assertEqual(result["tick_id"], tick)
        self.assertEqual(set(result["error"]), {"code", "message"})
        self.assertEqual(result["error"]["code"], "INVALID_INPUT")
        self.assertTrue(result["error"]["message"])

    def test_sample_input(self):
        self.assert_decision(BASE, True, "DRY_SOIL")

    def test_shared_fixtures(self):
        for name, data in [("output", BASE), ("error", make_input(101))]:
            expected = json.loads((ROOT / f"sample_{name}.json").read_text())
            self.assertEqual(send(data), expected)

    def test_invalid_suffix(self):
        raw = json.dumps(BASE).encode()
        for suffix in [b"\x00junk", b"{}", b"\xff"]:
            self.assert_error(send_raw((raw + suffix).hex()))

    def test_manual_stop_counts_previous_interval(self):
        self.assert_decision(make_input(50, "manual", "off", True, 1.2, 5, 2),
                             False, "MANUAL_OFF", 1.2 + 2 * 5 / 60)

    def test_t02_hot_humid_dry(self):
        data = make_input(25)
        data["sensor"].update(temperature=38, humidity=90, light_intensity=75)
        self.assert_decision(data, True, "DRY_SOIL")

    def test_t05_manual_on_then_off(self):
        first = self.assert_decision(make_input(50, "manual", "on"), True, "MANUAL_ON")
        second = make_input(50, "manual", "off", first["pump_on"],
                            first["water_liters"], 5, 2)
        self.assert_decision(second, False, "MANUAL_OFF", 2 * 5 / 60)

    def test_sensor_boundary_normal(self):
        for temp, humidity, soil, light in [(20, 40, 40, 30), (35, 85, 59.9, 80)]:
            for previous in [False, True]:
                with self.subTest(soil=soil, previous=previous):
                    data = make_input(soil=soil, previous=previous)
                    data["sensor"].update(temperature=temp, humidity=humidity,
                                          light_intensity=light)
                    self.assert_decision(data, previous, "HOLD_STATE")

    def test_all_automatic_boundaries(self):
        for soil in [0, 39.9, 40, 50, 59.9, 60, 100]:
            for previous in [False, True]:
                with self.subTest(soil=soil, previous=previous):
                    if soil >= 60:
                        pump, reason = False, "WET_CUTOFF"
                    elif soil < 40:
                        pump, reason = True, "DRY_SOIL"
                    else:
                        pump, reason = previous, "HOLD_STATE"
                    self.assert_decision(make_input(soil, previous=previous),
                                         pump, reason, safety=soil >= 60)

    def test_manual_commands(self):
        for command, pump, reason in [("on", True, "MANUAL_ON"),
                                      ("off", False, "MANUAL_OFF")]:
            for soil in [25, 50, 59.9]:
                with self.subTest(command=command, soil=soil):
                    self.assert_decision(make_input(soil, "manual", command),
                                         pump, reason)

    def test_wet_cutoff_overrides_manual(self):
        for soil in [60, 65, 100]:
            for command in ["on", "off"]:
                with self.subTest(soil=soil, command=command):
                    self.assert_decision(make_input(soil, "manual", command),
                                         False, "WET_CUTOFF", safety=True)

    def test_automatic_ignores_manual_command(self):
        self.assert_decision(make_input(50, command="on"),
                             False, "HOLD_STATE")

    def test_water_usage_previous_pump_off(self):
        self.assert_decision(make_input(25, water=1.2, elapsed=5, tick=2),
                             True, "DRY_SOIL", 1.2)

    def test_water_usage_previous_pump_on(self):
        self.assert_decision(make_input(50, previous=True, water=1.2,
                                         elapsed=5, tick=2),
                             True, "HOLD_STATE", 1.2 + 2 * 5 / 60)

    def test_wet_cutoff_counts_completed_interval(self):
        self.assert_decision(make_input(65, previous=True, water=1.2,
                                         elapsed=5, tick=2),
                             False, "WET_CUTOFF", 1.2 + 2 * 5 / 60, True)

    def test_zero_elapsed(self):
        self.assert_decision(make_input(50, previous=True, water=1.2),
                             True, "HOLD_STATE", 1.2)

    def test_nine_tick_automatic_trace(self):
        previous = False
        water = 0
        soil = 25
        for index, expected_soil, expected_pump, expected_water, reason in [
            (1, 25, True, 0.00, "DRY_SOIL"),
            (2, 30, True, 0.17, "DRY_SOIL"),
            (3, 35, True, 0.33, "DRY_SOIL"),
            (4, 40, True, 0.50, "HOLD_STATE"),
            (5, 45, True, 0.67, "HOLD_STATE"),
            (6, 50, True, 0.83, "HOLD_STATE"),
            (7, 55, True, 1.00, "HOLD_STATE"),
            (8, 60, False, 1.17, "WET_CUTOFF"),
            (9, 57, False, 1.17, "HOLD_STATE"),
        ]:
            with self.subTest(tick=index):
                if index > 1:
                    soil = min(100, max(0, soil + (5 if previous else -3)))
                self.assertEqual(soil, expected_soil)
                elapsed = 0 if index == 1 else 5
                data = make_input(soil, previous=previous, water=water,
                                  elapsed=elapsed, tick=index)
                correct_total = water + (2 * elapsed / 60 if previous else 0)
                result = self.assert_decision(data, expected_pump, reason,
                                              correct_total, soil >= 60)
                self.assertAlmostEqual(result["water_liters"], expected_water,
                                       places=2)
                previous, water = result["pump_on"], result["water_liters"]

    def test_missing_each_required_field(self):
        for key in BASE:
            with self.subTest(field=key):
                data = copy.deepcopy(BASE)
                del data[key]
                self.assert_error(send(data), None if key == "sensor" else 1)
        for key in BASE["sensor"]:
            with self.subTest(sensor_field=key):
                data = copy.deepcopy(BASE)
                del data["sensor"][key]
                self.assert_error(send(data), None if key == "tick_id" else 1)

    def test_wrong_sensor_type(self):
        for value in [None, [], "sensor", True, 1]:
            data = copy.deepcopy(BASE)
            data["sensor"] = value
            self.assert_error(send(data))

    def test_invalid_sensor_values(self):
        fields = {
            "temperature": [-10.1, 60.1, "30", True, None],
            "humidity": [-1, 101, "65", False, None],
            "soil_moisture": [-1, 101, "25", True, None],
            "light_intensity": [-1, 101, "75", False, None],
        }
        for key, invalid_values in fields.items():
            for value in invalid_values:
                with self.subTest(field=key, value=value):
                    data = copy.deepcopy(BASE)
                    data["sensor"][key] = value
                    self.assert_error(send(data), 1)

    def test_invalid_tick_ids(self):
        for value in [0, -1, 1.0, 1.5, True, "1", None]:
            with self.subTest(tick_id=value):
                data = copy.deepcopy(BASE)
                data["sensor"]["tick_id"] = value
                self.assert_error(send(data))

    def test_invalid_timestamp(self):
        for value in ["2026-02-29T14:00:00Z", "2026-04-31T00:00:00Z",
                      "2026-12-25T24:00:00Z", "2026-12-25T02:60:00Z",
                      "2026-12-25T02:00:60Z", "0000-01-01T00:00:00Z",
                      "2026-12-25T02:00:00+08:00", "2026-12-25",
                      "2026-12-25T02:00:00.1234567Z", 123, None]:
            with self.subTest(timestamp=value):
                data = copy.deepcopy(BASE)
                data["sensor"]["timestamp"] = value
                self.assert_error(send(data), 1)

    def test_valid_timestamps(self):
        for value in ["2024-02-29T23:59:59.123456Z",
                      "2026-12-25T02:00:00+00:00",
                      "0001-01-01T00:00:00Z"]:
            data = copy.deepcopy(BASE)
            data["sensor"]["timestamp"] = value
            self.assert_decision(data, True, "DRY_SOIL")

    def test_invalid_control_values(self):
        fields = {
            "mode": ["automatic", "AUTO", True, 1, None],
            "manual_command": ["start", True, None],
            "previous_pump_on": ["false", 0, 1, None],
            "previous_water_liters": [-1, "1", True, None],
            "elapsed_seconds": [1, 10, -5, 5.0, True, "5", None],
        }
        for key, invalid_values in fields.items():
            for value in invalid_values:
                with self.subTest(field=key, value=value):
                    data = copy.deepcopy(BASE)
                    data[key] = value
                    self.assert_error(send(data), 1)

    def test_invalid_hex(self):
        for hex_input in ["", "ab1", "gg", "7b 7d", "0" * 16386]:
            self.assert_error(send_raw(hex_input))

    def test_invalid_json(self):
        for bad in [b"{bad", b'{"x":NaN}', b'{"x":1e999}', b"[]",
                    b"null", b'{"x":"\xff"}', b"\xef\xbb\xbf{}"]:
            self.assert_error(send_raw(bad.hex()))

    def test_reject_uppercase_hex(self):
        data = json.dumps(BASE).encode("utf-8").hex().upper()
        self.assert_error(send_raw(data))

    def test_wrong_cli_argument_count(self):
        self.assert_error(send_raw())
        self.assert_error(send_raw("7b7d", "extra"))

    def test_stateless_calls(self):
        self.assert_decision(make_input(25), True, "DRY_SOIL")
        self.assert_decision(make_input(50), False, "HOLD_STATE")


if __name__ == "__main__":
    unittest.main(verbosity=2)
