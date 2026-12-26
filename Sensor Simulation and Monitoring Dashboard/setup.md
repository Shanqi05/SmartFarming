# Member 1: Sensor Simulation and Farm Monitoring (Setup)

## 1. Environment
| Item | Version / value |
|---|---|
| OS | Windows (x64) |
| Node.js | v24.24.0 |
| Node-RED | v5.0.12 |
| Dashboard | @flowfuse/node-red-dashboard 1.41.0 |
| Python | 3.10 or above (installed version: Python 3.14.0) |
| Editor | http://127.0.0.1:1880 |
| Dashboard page | http://127.0.0.1:1880/dashboard/farm-monitoring |

## 2. Installation
1. Start Node-RED from Command Prompt: `node-red`
2. Menu > Manage palette > Install > `@flowfuse/node-red-dashboard`
3. Menu > Import > `monitoring_flow.json` > Deploy
4. Open the `Run Python` (exec) node and change the path to `farm_analyzer.py` on this computer:
   `python "C:\path\to\Environmental Analysis and Recommendations\farm_analyzer.py"`
   - Append: `msg.payload`
   - Output: when the command is complete (exec mode)
   - Timeout: 2 seconds

## 3. How it works
- A new sensor record is generated every 5 seconds.
- The next record is not generated until pump feedback arrives. After 3 seconds without feedback the pump is set OFF.
- Soil moisture rises by 5 when the pump is ON and falls by 3 when it is OFF.
- Each record is sent to Python as hex-encoded JSON. The reply is shown in the Analysis group.
- State is cleared in the `Sensor Simulator` On Start tab, because this computer stores context on disk.

## 4. Controls (inject nodes in the editor)
`Preset Normal`, `Preset Dry`, `Preset Hot`, `Preset Wet` apply to the next record. `Reset` restarts from tick 1 and clears the charts.

## 5. Integration links
| Link | Direction | Content |
|---|---|---|
| `SENSOR_TO_IRRIGATION` | out to Member 4 | sensor record |
| `TICK_TIMEOUT` | out to Member 4 | `tick_id`, `fault` |
| `PUMP_FEEDBACK` | in from Member 4 | `tick_id`, `pump_on`, `ok`, `water_liters` |

**Current status:** `delay 1s` and `Mock Feedback` stand in for Members 3 and 4. Remove both after integration. Water shows 0.00 L while the mock is used.

## 6. Test evidence (standalone)
| Test | Expected | Result | Screenshot |
|---|---|---|---|
| Restart (T12) | tick 1, soil 25, pump ON, water 0 | Pass (mock feedback) | Dashboard.png |
| Trace (T07, pump and soil only) | 25 to 55 ON, 60 OFF, then 57 | pass | Trace.png |
| Preset Normal | Overall NORMAL | pass| Preset_normal.png |
| Preset Dry | Dry soil, Irrigation required | pass | Preset_dry.png |
| Preset Hot | High temperature, High humidity | pass | Preset_hot.png |
| Preset Wet | Wet soil, pump OFF | pass | Preset_wet.png |
| Invalid input (T08) | Analysis unavailable | pass | Invalid_input.png |
| No feedback (T09) | Pump OFF (FAULT) | pass | Fault_pump.png |
| Python file missing (T09) | Analysis unavailable | pass | Fault_python.png |
| Late feedback | No change | pass | Late_feedback.png |

T11 (both pages together) is pending integration with Member 4.
