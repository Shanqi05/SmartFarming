# Member 2 — Environmental Analysis and Recommendations
**Technology:** Python (OOP)

Read PROJECT_SPECIFICATION.md first. You own rule-based environmental analysis, NOT irrigation decisions. No external dataset or ML is needed.

## Inputs and outputs
Input: entire sensor object S (§5.1), hex-encoded as one CLI argument. Output: A (§5.3) or E (§5.7) on stdout. Keep names, types and case identical. Evaluate all four conditions, including low and high cases, not just the first warning. Use thresholds and recommended text from §5.2. For warning text, choose short descriptions such as Low temperature, High humidity, Dry soil, Wet soil, Low light, High light; keep them in metric order. status=normal only if all normal; otherwise warning. All values are simulated, not crop-specific advice.

## Dependencies
Python 3.10+; json, sys, datetime, math, unittest (standard library). No pandas, numpy or extra package required.

## Implementation steps
1. Create farm_analyzer.py and test_analyzer.py. Keep rule map in one location in Python.
2. Create SensorReading class with fields tick_id, timestamp, temperature, humidity, soil_moisture and light_intensity. Method from_dict validates required fields/types, UTC timestamp, finite numeric values and ranges. Explicitly reject bool for numeric fields.
3. Create FarmAnalyzer class with analyze(reading) and helper classification methods. Return a dictionary of exact A fields; use lists of matching warning/recommendation text. Demonstrate encapsulation: SensorReading holds validated data; FarmAnalyzer holds processing behaviour. A simple rule-based class is enough.
4. CLI main: accept exactly one hex argument; validate even length, valid chars and cap; bytes.fromhex(...).decode("utf-8"); json.loads; validate and analyze; json.dumps response with no NaN. Print one JSON object only, including handled errors. Log debug messages to stderr. Return E with valid tick_id when recoverable, null otherwise; never return fake normal status.
5. Use unittest and sample payloads; test CLI invocation via subprocess argument list, not shell interpolation.
6. Share executable command and sample A/E replies with Member 1, then test from their real Node-RED Exec node. Verify errors are surfaced and late response cannot overwrite newer sensor readings.

## Test matrix
| Sensor values temp/humidity/soil/light | Expected |
|---|---|
| 30/65/50/75 | normal, four normal, empty lists |
| 38/90/25/75 | warning with 3 warning/recommendation pairs |
| 19/39/60/81 | four abnormal conditions |
| 20/40/40/30 | all normal |
| 35/85/59.9/80 | all normal |
| missing temperature, invalid timestamp, humidity=-1, soil=101, bool instead of number, invalid hex/JSON | E; no crash |

Also verify input at exact soil 60 is high and 39.9 low; tick IDs match requests; normal status never contains warnings. Record T01–T03, T08–T09.

## What to send
- farm_analyzer.py, test_analyzer.py, sample sensor input and output JSON, CLI run instructions and actual test results.
- Share A and E fixture examples with Member 1 on Day 1; no waiting for dashboard.
- Report/slides: Python OOP classes, rule logic and limitations, validation, language selection, actual output/tests.

Day 1: implement/test CLI independently. Day 2: integrate with Member 1, run full dashboard tests, prepare report evidence.
