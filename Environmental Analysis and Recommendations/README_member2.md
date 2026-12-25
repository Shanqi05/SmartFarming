# Environmental Analysis and Recommendations

## CPT316 Assignment 2 — Smart Farming Monitoring and Automated Irrigation System

**Member:** Member 2  
**Programming language:** Python  
**Programming paradigm:** Object-Oriented Programming (OOP)

## 1. Module Overview

This module analyses simulated environmental sensor readings
received from Node-RED. It evaluates temperature, humidity,
soil moisture and light intensity to determine whether the
environmental conditions are suitable for crops.

The module generates warnings and recommendations based on
predefined environmental rules.

It communicates with Node-RED through a command-line interface
using hexadecimal-encoded JSON input and JSON output.

The module provides environmental recommendations only.
Water pump control is handled separately by the C++ module.

## 2. Requirements

- Python 3.10 or above
- No external Python packages required

Python standard libraries used:

- json
- sys
- math
- re
- datetime
- unittest
- subprocess
- pathlib

## 3. File Structure

| File | Description |
|---|---|
| farm_analyzer.py | Sensor validation, analysis and CLI implementation |
| test_analyzer.py | Automated unit and CLI tests |
| sample_input.json | Sample sensor reading |
| sample_output.json | Sample successful analysis response |
| sample_error.json | Sample unsuccessful response |
| README.md | Module documentation |
| test_results.txt | Recorded automated test results |

## 4. Object-Oriented Design

### SensorReading Class

Responsible for storing and validating incoming sensor readings.

Main methods:

- `__init__()` — Initializes sensor attributes.
- `from_dict()` — Validates input and creates a SensorReading object.
- `validate_number()` — Validates numerical values and ranges.
- `validate_timestamp()` — Validates UTC ISO-8601 timestamps.

### FarmAnalyzer Class

Responsible for analysing validated sensor readings and
generating environmental recommendations.

Main methods:

- `classify()` — Classifies measurements as low, normal or high.
- `analyze()` — Generates conditions, warnings and recommendations.

Environmental rules are stored in a centralized RULES dictionary.

## 5. Environmental Thresholds

| Parameter | Low | Normal | High |
|---|---|---|---|
| Temperature (°C) | Below 20 | 20–35 | Above 35 |
| Humidity (%) | Below 40 | 40–85 | Above 85 |
| Soil moisture (%) | Below 40 | 40 to below 60 | 60 and above |
| Light intensity (%) | Below 30 | 30–80 | Above 80 |

All thresholds are based on PROJECT_SPECIFICATION.md Revision 2.

## 6. Input Format

The module accepts one hexadecimal-encoded UTF-8 JSON argument.

Example sensor input:

```json
{
    "tick_id": 1,
    "timestamp": "2026-12-25T02:00:00.000Z",
    "temperature": 30,
    "humidity": 65,
    "soil_moisture": 25,
    "light_intensity": 75
}
```

## 7. Running the Module

Open a terminal in the Environmental Analysis and Recommendations
directory.

Check the Python version:

```powershell
python --version
```

Convert the sample JSON file into hexadecimal:

```powershell
$hex = python -c "from pathlib import Path; print(Path('sample_input.json').read_text(encoding='utf-8-sig').encode('utf-8').hex())"
```

Execute the module:

```powershell
python farm_analyzer.py $hex
```

The module prints exactly one JSON response to stdout.

## 8. Output Format

Example successful response:

```json
{
    "ok": true,
    "tick_id": 1,
    "status": "warning",
    "conditions": {
        "temperature": "normal",
        "humidity": "normal",
        "soil_moisture": "low",
        "light_intensity": "normal"
    },
    "warnings": ["Dry soil"],
    "recommendations": ["Irrigation required"]
}
```

Example error response:

```json
{
    "ok": false,
    "tick_id": 1,
    "error": {
        "code": "INVALID_INPUT",
        "message": "humidity must be in 0..100"
    }
}
```

The module preserves the tick ID when a valid ID can be recovered.

## 9. Node-RED Integration

Node-RED converts the sensor JSON object into a hexadecimal
string before passing it to an Exec node.

Example JavaScript Function node:

```javascript
msg.tick_id = msg.payload.tick_id;

msg.payload = Buffer.from(
    JSON.stringify(msg.payload),
    "utf8"
).toString("hex");

return msg;
```

Configure the Exec node to execute the Python script using the
correct interpreter and absolute script path.

Append msg.payload as the command-line argument.

Use normal Exec mode rather than streaming mode.

The Node-RED adapter should:

- Validate hexadecimal format and length.
- Check the process exit code.
- Parse stdout as JSON.
- Match the returned tick ID with the original request.
- Display warnings and recommendations.
- Display "Analysis unavailable" when a fault occurs.
- Reject outdated responses.

## 10. Automated Testing

Execute:

```powershell
python -m unittest test_analyzer -v
```

Test results:

| Category | Test Methods | Result |
|---|---:|---|
| SensorReading | 8 | Passed |
| FarmAnalyzer | 8 | Passed |
| CLI communication | 13 | Passed |
| Total | 29 | Passed |

The automated tests cover normal conditions, multiple warnings,
threshold boundaries, invalid input, invalid timestamps,
malformed JSON and hexadecimal communication.

Full Node-RED integration testing is performed separately.

## 11. Limitations

- Sensor readings are simulated.
- Environmental thresholds are demonstration assumptions.
- Recommendations are not crop-specific agricultural advice.
- The module does not use machine learning.
- The module does not directly control irrigation.
- Sensor readings and analysis results are not stored permanently.