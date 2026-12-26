# Member 3 automated irrigation

## Run the shared dashboard

Double-click start-dashboard.cmd in the SmartFarming root. Wait for Started flows,
then open http://127.0.0.1:1881/ and leave the terminal open. Ctrl+C stops it.
The launcher serves the original single-farm layout in Node-RED mode on port 1881.
Opening index.html directly or via Live Server starts Member 4's browser simulation.
Use the launcher URL for the integrated version with percentage light readings.

The launcher needs node-red.cmd, Node.js and Python 3.10+ on PATH. It builds
the C++ executable if missing. The tested Windows setup used Node.js 24.11.1,
Node-RED 5.0.12, Python 3.14, CLion MinGW GCC 15.2, CMake 4.4.2 and Ninja 1.13.2.
Run node integration/test-dashboard.js from the project root while running
to test the WebSocket, Python advice and manual pump commands. The test
returns the simulated pump to automatic mode.

## Rebuild and test after editing main.cpp

From Automated Irrigation Control in PowerShell run

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1
$hex = python -c "from pathlib import Path; print(Path('tests/sample_input.json').read_bytes().hex())"
.\build\irrigation_controller.exe $hex
```

The script uses CLion's bundled tools or tools on PATH. The build directory
is generated locally. Keep the runtime DLL with the executable. Tests, sample
requests, responses and recorded results are in tests. The include folder
contains nlohmann/json 3.11.3 and its MIT licence.

## Control and integration

C++17 uses a typed IrrigationInput, InputValidator and IrrigationController.
The CLI accepts one hex-encoded JSON request and returns one JSON response.
At 60% soil moisture or above the pump stops in both modes. Otherwise manual
commands take priority. Automatic mode starts below 40% and holds the previous
state between thresholds to avoid rapid switching. A previously running pump
adds 2 litres/minute times elapsed seconds divided by 60 to the total.

The shared integration folder holds the Node-RED flow and dashboard setup.
The launcher runs from the C++ directory, serves a local copy of Member 4's
dashboard and uses integration_flow.json in place of the HTTP bridge.
Each reading goes to C++ and Member 2's Python analyzer with the same tick ID.
Node-RED retains the pump state and water total, resetting totals on restart
or a new local day. Commands use zero elapsed seconds. The five-second tick
counts the last confirmed pump state for the full interval.

Until Member 1 supplies the sensor flow, the simulated plot starts at 25% soil
moisture, 30 degrees C, 65% humidity and 75% light. Soil rises by 5 points
while watering and falls by 3 otherwise. No physical pump is connected.

## Member 3 acceptance evidence

The controller accepts one lowercase hex argument. See tests/test_results.txt
for the Windows CLI run. The table covers the C++ portion of each scenario.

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

For the group demo, rerun the shared scenarios with Member 1's actual flow.
Check feedback, fault handling and clearing of manual commands with Member 4.
The local demo uses simulated readings and applies dashboard commands immediately.
The final flow should apply commands on the next accepted sensor tick.
