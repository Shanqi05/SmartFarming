JSON samples are in `tests/`.

# Member 3 automated irrigation

## Run the shared dashboard

Double-click start-dashboard.cmd in the SmartFarming root. Wait for Started flows,
then open http://127.0.0.1:1881/ and leave the terminal open. Ctrl+C stops it.
The launcher serves the original single-farm layout in Node-RED mode on port 1881.
Opening index.html directly or via Live Server starts Member 4's browser simulation.
Use the launcher URL for the integrated version with percentage light readings.

Install Node.js with npm, Python 3.10+, CMake, Ninja and a C++17 compiler. The launcher installs Node-RED locally on first use.
Run node integration/test-dashboard.js from the project root while running
to test the WebSocket, Python advice and manual pump commands. The test
returns the simulated pump to automatic mode.

## Rebuild and test after editing main.cpp

From Automated Irrigation Control in PowerShell run

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1
$hex = python -c "from pathlib import Path; print(Path('tests/sample_input.json').read_bytes().hex())"
& "../Irrigation Dashboard and Control Interface/runtime/controller/irrigation_controller.exe" $hex
```

The script uses CLion's bundled tools or tools on PATH. The build directory
is generated locally. Keep the runtime DLL with the executable. The tests use the samples in tests/. The include folder
contains nlohmann/json 3.11.3 and its MIT licence.

## Control and integration

C++17 uses a typed IrrigationInput, InputValidator and IrrigationController.
The CLI accepts one hex-encoded JSON request and returns one JSON response.
At 60% soil moisture or above the pump stops in both modes. Otherwise manual
commands take priority. Automatic mode starts below 40% and holds the previous
state between thresholds to avoid rapid switching. A previously running pump
adds 2 litres/minute times elapsed seconds divided by 60 to the total.

The shared flow in integration/integration_flow.json sends each simulated reading to C++ and Python
with the same tick ID. SQLite preserves daily water usage across restarts.
Usage resets on a new local day. Every five seconds, soil moisture rises by
five points while watering or falls by three while idle. Commands do not
advance simulated time. No physical pump is connected.

## Member 3 acceptance evidence

| Case | Observed controller result |
|---|---|
| T01 | At 50% with previous OFF, automatic mode held OFF. |
| T02 | At 38 C, 90% humidity, 25% soil and 75% light, DRY_SOIL started the pump. |
| T03 | Both normal boundary readings retained the previous state. |
| T04 | 39.9 started, 40 and 59.9 held, 60 stopped for either previous state. |
| T05 | At 50%, manual ON then OFF counted 1/6 litre for the ON interval. |
| T06 | At 65%, manual ON returned WET_CUTOFF and safety_stop true. |
| T07 | The nine-tick CLI trace stopped at tick 8 and held OFF at tick 9 with 1.17 L displayed. |
| T08 | Invalid fields and malformed input returned INVALID_INPUT without a pump decision. |
