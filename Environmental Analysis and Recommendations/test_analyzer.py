import unittest
import json
import subprocess
import sys
from pathlib import Path

from farm_analyzer import SensorReading, FarmAnalyzer


class TestSensorReading(unittest.TestCase):

    def setUp(self):
        self.data = {
            "tick_id": 1,
            "timestamp": "2026-12-25T02:00:00.000Z",
            "temperature": 30,
            "humidity": 65,
            "soil_moisture": 25,
            "light_intensity": 75
        }

    def test_valid_reading(self):
        reading = SensorReading.from_dict(self.data)

        self.assertEqual(reading.tick_id, 1)
        self.assertEqual(reading.temperature, 30)
        self.assertEqual(reading.humidity, 65)
        self.assertEqual(reading.soil_moisture, 25)
        self.assertEqual(reading.light_intensity, 75)

    def test_missing_field(self):
        del self.data["temperature"]

        with self.assertRaises(ValueError):
            SensorReading.from_dict(self.data)

    def test_invalid_humidity(self):
        self.data["humidity"] = -1

        with self.assertRaises(ValueError):
            SensorReading.from_dict(self.data)

    def test_invalid_soil_moisture(self):
        self.data["soil_moisture"] = 101

        with self.assertRaises(ValueError):
            SensorReading.from_dict(self.data)

    def test_invalid_data_type(self):
        self.data["temperature"] = "30"

        with self.assertRaises(ValueError):
            SensorReading.from_dict(self.data)

    def test_boolean_value(self):
        self.data["temperature"] = True

        with self.assertRaises(ValueError):
            SensorReading.from_dict(self.data)

    def test_invalid_timestamp(self):
        self.data["timestamp"] = "invalid-date"

        with self.assertRaises(ValueError):
            SensorReading.from_dict(self.data)

    def test_invalid_tick_id(self):
        self.data["tick_id"] = 0

        with self.assertRaises(ValueError):
            SensorReading.from_dict(self.data)


class TestFarmAnalyzer(unittest.TestCase):

    def setUp(self):
        self.analyzer = FarmAnalyzer()

        self.data = {
            "tick_id": 1,
            "timestamp": "2026-12-25T02:00:00.000Z",
            "temperature": 30,
            "humidity": 65,
            "soil_moisture": 50,
            "light_intensity": 75
        }

    def analyze_data(self):
        reading = SensorReading.from_dict(self.data)
        return self.analyzer.analyze(reading)

    def test_normal_conditions(self):

        result = self.analyze_data()

        self.assertTrue(result["ok"])
        self.assertEqual(result["tick_id"], 1)
        self.assertEqual(result["status"], "normal")

        self.assertEqual(result["conditions"], {
            "temperature": "normal",
            "humidity": "normal",
            "soil_moisture": "normal",
            "light_intensity": "normal"
        })

        self.assertEqual(result["warnings"], [])
        self.assertEqual(result["recommendations"], [])

    def test_multiple_warnings(self):

        self.data["temperature"] = 38
        self.data["humidity"] = 90
        self.data["soil_moisture"] = 25

        result = self.analyze_data()

        self.assertEqual(result["status"], "warning")

        self.assertEqual(result["warnings"], [
            "High temperature",
            "High humidity",
            "Dry soil"
        ])

        self.assertEqual(result["recommendations"], [
            "Provide shading",
            "Improve ventilation",
            "Irrigation required"
        ])

    def test_all_abnormal_conditions(self):

        self.data["temperature"] = 19
        self.data["humidity"] = 39
        self.data["soil_moisture"] = 60
        self.data["light_intensity"] = 81

        result = self.analyze_data()

        self.assertEqual(result["status"], "warning")

        self.assertEqual(result["conditions"], {
            "temperature": "low",
            "humidity": "low",
            "soil_moisture": "high",
            "light_intensity": "high"
        })

        self.assertEqual(len(result["warnings"]), 4)
        self.assertEqual(len(result["recommendations"]), 4)

    def test_lower_boundaries(self):

        self.data["temperature"] = 20
        self.data["humidity"] = 40
        self.data["soil_moisture"] = 40
        self.data["light_intensity"] = 30

        result = self.analyze_data()

        self.assertEqual(result["status"], "normal")

    def test_upper_boundaries(self):

        self.data["temperature"] = 35
        self.data["humidity"] = 85
        self.data["soil_moisture"] = 59.9
        self.data["light_intensity"] = 80

        result = self.analyze_data()

        self.assertEqual(result["status"], "normal")

    def test_dry_soil_boundary(self):

        self.data["soil_moisture"] = 39.9

        result = self.analyze_data()

        self.assertEqual(
            result["conditions"]["soil_moisture"], "low"
        )

        self.assertIn(
            "Irrigation required", result["recommendations"]
        )

    def test_wet_soil_boundary(self):

        self.data["soil_moisture"] = 60

        result = self.analyze_data()

        self.assertEqual(
            result["conditions"]["soil_moisture"], "high"
        )

        self.assertIn(
            "Stop irrigation / check drainage",
            result["recommendations"]
        )

    def test_low_light(self):

        self.data["light_intensity"] = 20

        result = self.analyze_data()

        self.assertEqual(
            result["conditions"]["light_intensity"], "low"
        )

        self.assertIn(
            "Increase light exposure",
            result["recommendations"]
        )


class TestFarmAnalyzerCLI(unittest.TestCase):

    def setUp(self):

        self.script_path = (
            Path(__file__).resolve().parent
            / "farm_analyzer.py"
        )

        self.data = {
            "tick_id": 1,
            "timestamp": "2026-12-25T02:00:00.000Z",
            "temperature": 30,
            "humidity": 65,
            "soil_moisture": 50,
            "light_intensity": 75
        }

    # Convert Python data into hexadecimal JSON
    def encode_data(self, data):

        return json.dumps(data).encode("utf-8").hex()

    # Execute the Python CLI
    def run_cli(self, *arguments):

        process = subprocess.run(
            [sys.executable, str(self.script_path), *arguments],
            capture_output=True,
            text=True,
            timeout=5
        )

        # Handled requests must return exit code 0
        self.assertEqual(process.returncode, 0)

        # Expected requests must not produce stderr output
        self.assertEqual(process.stderr.strip(), "")

        # Stdout must contain exactly one JSON response
        lines = process.stdout.strip().splitlines()
        self.assertEqual(len(lines), 1)

        return json.loads(lines[0])

    # Check the standardized error response
    def assert_error(self, result, tick_id=None):

        self.assertEqual(
            set(result.keys()),
            {"ok", "tick_id", "error"}
        )

        self.assertIs(result["ok"], False)
        self.assertEqual(result["tick_id"], tick_id)

        self.assertEqual(
            set(result["error"].keys()),
            {"code", "message"}
        )

        self.assertEqual(
            result["error"]["code"], "INVALID_INPUT"
        )

        self.assertIsInstance(result["error"]["message"], str)
        self.assertTrue(result["error"]["message"])

    # Test 1: Normal environmental conditions
    def test_cli_normal(self):

        result = self.run_cli(
            self.encode_data(self.data)
        )

        self.assertIs(result["ok"], True)
        self.assertEqual(result["tick_id"], 1)
        self.assertEqual(result["status"], "normal")
        self.assertEqual(result["warnings"], [])
        self.assertEqual(result["recommendations"], [])

    # Test 2: Multiple abnormal conditions
    def test_cli_warning(self):

        self.data["tick_id"] = 7
        self.data["temperature"] = 38
        self.data["humidity"] = 90
        self.data["soil_moisture"] = 25

        result = self.run_cli(
            self.encode_data(self.data)
        )

        self.assertIs(result["ok"], True)
        self.assertEqual(result["tick_id"], 7)
        self.assertEqual(result["status"], "warning")

        self.assertEqual(result["warnings"], [
            "High temperature",
            "High humidity",
            "Dry soil"
        ])

        self.assertEqual(result["recommendations"], [
            "Provide shading",
            "Improve ventilation",
            "Irrigation required"
        ])

    # Test 3: Incorrect number of arguments
    def test_cli_invalid_argument_count(self):

        for arguments in [(), ("abcd", "1234")]:

            with self.subTest(arguments=arguments):
                result = self.run_cli(*arguments)
                self.assert_error(result)

    # Test 4: Invalid hexadecimal format
    def test_cli_invalid_hex(self):

        for value in ["xyz", "abc", "", "ABCD", "12 34"]:

            with self.subTest(value=value):
                result = self.run_cli(value)
                self.assert_error(result)

    # Test 5: Input exceeds maximum allowed length
    def test_cli_oversized_hex(self):

        oversized_input = "ab" * 8193

        result = self.run_cli(oversized_input)

        self.assert_error(result)

    # Test 6: Invalid UTF-8 encoding
    def test_cli_invalid_utf8(self):

        result = self.run_cli("ff")

        self.assert_error(result)

    # Test 7: Malformed JSON
    def test_cli_invalid_json(self):

        invalid_json = '{"tick_id": 1,'
        encoded = invalid_json.encode("utf-8").hex()

        result = self.run_cli(encoded)

        self.assert_error(result)

    # Test 8: JSON input is not an object
    def test_cli_non_object(self):

        for value in [[], None, 123, "sensor"]:

            with self.subTest(value=value):
                result = self.run_cli(
                    self.encode_data(value)
                )

                self.assert_error(result)

    # Test 9: Missing required sensor field
    def test_cli_missing_field(self):

        del self.data["temperature"]

        result = self.run_cli(
            self.encode_data(self.data)
        )

        self.assert_error(result, tick_id=1)

    # Test 10: Invalid measurements and timestamps
    def test_cli_invalid_sensor_values(self):

        invalid_cases = [
            ("temperature", "30"),
            ("temperature", True),
            ("temperature", -11),
            ("temperature", 61),
            ("humidity", -1),
            ("humidity", 101),
            ("soil_moisture", 101),
            ("light_intensity", -1),
            ("timestamp", "invalid-date"),
            ("timestamp", "2026-02-30T10:00:00Z"),
            ("timestamp", "2026-12-25T02:00:00"),
            ("timestamp", "2026-12-25T02:00:00+08:00")
        ]

        for field, value in invalid_cases:

            with self.subTest(field=field, value=value):

                invalid_data = self.data.copy()
                invalid_data[field] = value

                result = self.run_cli(
                    self.encode_data(invalid_data)
                )

                self.assert_error(result, tick_id=1)

    # Test 11: Invalid tick IDs
    def test_cli_invalid_tick_id(self):

        for value in [0, -1, True, "1", 1.0, None]:

            with self.subTest(value=value):

                invalid_data = self.data.copy()
                invalid_data["tick_id"] = value

                result = self.run_cli(
                    self.encode_data(invalid_data)
                )

                self.assert_error(result)

    # Test 12: NaN and Infinity
    def test_cli_nonfinite_values(self):

        for value in [
            float("nan"),
            float("inf"),
            float("-inf")
        ]:

            with self.subTest(value=value):

                invalid_data = self.data.copy()
                invalid_data["temperature"] = value

                result = self.run_cli(
                    self.encode_data(invalid_data)
                )

                self.assert_error(result)

    # Test 13: Accepted measurement ranges
    def test_cli_valid_range_limits(self):

        cases = [
            (-10, 0, 0, 0, "low"),
            (60, 100, 100, 100, "high")
        ]

        for temp, humidity, soil, light, expected in cases:

            with self.subTest(expected=expected):

                valid_data = self.data.copy()

                valid_data.update({
                    "temperature": temp,
                    "humidity": humidity,
                    "soil_moisture": soil,
                    "light_intensity": light,
                    "timestamp": "2026-12-25T02:00:00+00:00"
                })

                result = self.run_cli(
                    self.encode_data(valid_data)
                )

                self.assertIs(result["ok"], True)
                self.assertEqual(result["status"], "warning")

                self.assertEqual(result["conditions"], {
                    "temperature": expected,
                    "humidity": expected,
                    "soil_moisture": expected,
                    "light_intensity": expected
                })

if __name__ == "__main__":
    unittest.main()