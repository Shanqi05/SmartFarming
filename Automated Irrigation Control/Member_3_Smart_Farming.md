# Member 3 — Automated Irrigation Control
**Technology:** C++17 (OOP)

Read PROJECT_SPECIFICATION.md first. You alone implement pump decision logic and water-use calculations, but Member 4 stores state between calls. This is a simulated controller; there is no physical pump.

## Inputs/outputs and dependencies
Input I (§5.4) with nested sensor S, mode, manual_command, previous_pump_on, previous_water_liters, elapsed_seconds; one hex argument. Output R (§5.5) or E (§5.7), exactly one JSON object. All field names and enumerations are fixed. C++17 compiler, nlohmann/json single-header library and licence; optional CMake. Record versions/build command, include vendored dependency for reproducibility. No hardware driver needed.

## Implementation steps
1. Create main.cpp, class IrrigationController (e.g. decide(const IrrigationInput&), estimateWater(...)); use struct/class IrrigationInput for validated inputs. Keep thresholds and assumed 2.0 litres/minute in named constants.
2. Validate one hex-only argument, even length and max size; decode each pair to a UTF-8 byte, parse with nlohmann/json. Validate nested S, timestamp, types, ranges, integer tick/elapsed, mode and command. Do not silently coerce strings or booleans. Validate date/time syntax/validity consistently with Python; share cases with Member 2.
3. Estimate total based on PREVIOUS pump state and completed simulation interval (0 at first, 5 thereafter), not on newly selected state. Use double; avoid rounding internal state.
4. Apply priority exactly as §5.5: wet cutoff >=60 in both modes, otherwise manual command, otherwise auto below 40 ON, otherwise hold previous. Output reason code and safety_stop. On valid input with wet cutoff, still count the preceding ON interval.
5. Use stdout for one response and stderr for logs; invalid input returns common E, not a partial pump result. C++ is stateless: do not write files to persist pump state. Member 4 handles force-off on error, history and controls.
6. Build executable and test with JSON fixtures encoded by Python as in §7. Example build from cpp directory: g++ -std=c++17 -Iinclude main.cpp -o irrigation_controller (Windows use .exe); adapt to compiler and document. If using CMake add target and include path. Share source and build steps, not only the binary.
7. Integrate with Member 4; verify exact type of booleans, numeric precision, reason codes and response matching.

## Test matrix
| Soil | Mode/command | Previous pump | Expected pump/reason |
|---|---|---|---|
| 39.9 | auto/off | false | ON / DRY_SOIL |
| 40 | auto/off | true | ON / HOLD_STATE |
| 40 | auto/off | false | OFF / HOLD_STATE |
| 59.9 | auto/off | true | ON / HOLD_STATE |
| 59.9 | auto/off | false | OFF / HOLD_STATE |
| 60 | auto/off | true | OFF / WET_CUTOFF |
| 50 | manual/on | false | ON / MANUAL_ON |
| 50 | manual/off | true | OFF / MANUAL_OFF |
| 65 | manual/on | false | OFF / WET_CUTOFF |

Water tests: previous total=1.2 and prev OFF -> 1.2 after 5 seconds; prev ON -> 1.366666... after 5 seconds. First tick elapsed=0 adds 0. Validate missing/invalid sensor and control fields, bad mode, negative litres, elapsed not 0/5 and malformed hex/JSON -> E. Test full automatic trace §6. Record T03–T08.

## What to send
- main.cpp, include/nlohmann/json.hpp + license, CMakeLists.txt or documented build script, CLI fixtures/test script, executable for agreed demo OS if feasible, README/build instructions and actual outputs.
- Member 4 receives I/R/E fixtures on Day 1 and demo machine location of executable on Day 2.
- Report/slides: C++ OOP, threshold/hysteresis design, estimated water formula and limitations, reasons for language selection and boundary tests.

Day 1: build/test independently. Day 2: connect with Member 4 and verify actual controller; help final demo and report.
