# Member 1 — Sensor Simulation and Farm Monitoring
**Technology:** Node-RED + JavaScript (flow-based programming)

Read PROJECT_SPECIFICATION.md first. Do not redefine its data fields, thresholds, transport or error policy. You own the single source of sensor data and monitoring UI; you do not implement pump rules.

## Required features and data
- One simulated plot and four measurement gauges, timestamp, overall condition, four individual statuses, warnings and recommendations.
- Line charts (one per metric or a readable combination) showing the last 60 points. Show last update and simulation/test preset indicator.
- Inject every 5 seconds. Use JS Function nodes; generate the exact sensor record S (§5.1) in msg.payload; send matching S to both Member 2 and Member 4.
- Maintain tick_id (initial 0), temperature (30), humidity (65), soil_moisture (25), light_intensity (75), last confirmed pump_on (false), pending_tick (null/ID), selected preset (none or preset name), and bounded chart data. Store in your flow context; no persistence required.
- Use the feedback object F (§5.6) to advance soil state on next tick. Normal/Dry/Hot-Humid/Wet test presets in §6 allow deterministic demo.
- Display Python A (§5.3); show warnings and recommendations as readable text. Errors E (§5.7) must show Analysis unavailable. Show stale values as stale.

## Build steps
1. Install Node-RED and @flowfuse/node-red-dashboard; agree Node.js and dashboard versions with Member 4. Create one dashboard root and page Farm Monitoring. Provide base configuration to Member 4.
2. Set up Inject and Function for first reading and next ticks. Do not start new tick while pending_tick exists. Use 5 simulated seconds per tick, no catch-up.
3. Compute subsequent moisture = clamp(previous moisture + (last confirmed pump_on ? 5 : -3), 0, 100). Other readings change slowly per §6. Preset overrides next record once. Never randomize soil independently. Assign increasing tick_id and UTC timestamp.
4. Use two branches with object S: route to local chart/gauge widgets and Python adapter; Link Out SENSOR_TO_IRRIGATION for Member 4. Clone before modifying the payload for transport.
5. Implement Python adapter: hex-encode request, run fixed Python Exec command as described in §7, parse response and ensure payload tick matches latest requested tick. Use mocks until Member 2 provides the actual file.
6. Link In PUMP_FEEDBACK: accept only pending tick_id, update confirmed pump state and clear pending gate. A matching ok:false means OFF. A 3-second watchdog releases gate, forces OFF, marks fault and signals Member 4 to invalidate same pending tick. Ignore delayed or duplicate messages.
7. Coordinate both link nodes with Member 4; no feedback loop that triggers immediate new readings. Test integrated monitoring against Python output.

## Independent test
Use S from §5.1 (25% moisture) and mock F with tick_id=1,pump_on=true,ok=true,water_liters=0. Verify next record is 30%. Test OFF feedback produces decrease by 3 next tick. Test all 4 presets, chart length <=60, identical sensor records on both outputs, and matching Python warning display. With fake late feedback verify no stale state overwrite. Record T01, T07–T09, T11–T12.

## What to send
- monitoring_flow.json (Node-RED export), screenshots of monitoring and warnings, setup.md including dashboard/version/path details, test evidence.
- Share S sample and dashboard base/config with Member 4 immediately; share Exec setup with Member 2.
- Jointly create combined_flow.json with Member 4.
- Report/slides: JS flow-based paradigm, data generation, feedback model, chart/dashboard, error handling and tests.

Day 1: simulate and build monitoring using mocks. Day 2 morning: integrate Member 2, then Member 4. Afternoon: final tests and report evidence.
