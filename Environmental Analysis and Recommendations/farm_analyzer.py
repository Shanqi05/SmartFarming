import json
import sys
import math
import re
from datetime import datetime


class SensorReading:

    def __init__(self, tick_id, timestamp, temperature,
                 humidity, soil_moisture, light_intensity):

        self.tick_id = tick_id
        self.timestamp = timestamp
        self.temperature = temperature
        self.humidity = humidity
        self.soil_moisture = soil_moisture
        self.light_intensity = light_intensity

    @staticmethod
    def validate_number(value, field_name, minimum, maximum):

        # Reject strings, booleans and other non-numeric values
        if type(value) not in (int, float):
            raise ValueError(f"{field_name} must be a number")

        # Reject NaN and Infinity
        if isinstance(value, float) and not math.isfinite(value):
            raise ValueError(f"{field_name} must be finite")

        # Validate the accepted range
        if not minimum <= value <= maximum:
            raise ValueError(
                f"{field_name} must be in {minimum}..{maximum}"
            )

        return value

    @staticmethod
    def validate_timestamp(timestamp):

        if not isinstance(timestamp, str):
            raise ValueError("timestamp must be a string")

        # Require ISO-8601 format with UTC timezone
        pattern = (
            r"\d{4}-\d{2}-\d{2}T"
            r"\d{2}:\d{2}:\d{2}"
            r"(?:\.\d{1,6})?(?:Z|\+00:00)"
        )

        if not re.fullmatch(pattern, timestamp):
            raise ValueError("timestamp must be in UTC ISO-8601 format")

        # Remove timezone suffix before checking date and time
        date_time = (
            timestamp[:-1] if timestamp.endswith("Z")
            else timestamp[:-6]
        )

        try:
            if "." in date_time:
                datetime.strptime(
                    date_time, "%Y-%m-%dT%H:%M:%S.%f"
                )
            else:
                datetime.strptime(
                    date_time, "%Y-%m-%dT%H:%M:%S"
                )

        except ValueError:
            raise ValueError("timestamp contains an invalid date or time")

        return timestamp

    @classmethod
    def from_dict(cls, data):

        if not isinstance(data, dict):
            raise ValueError("Sensor data must be a JSON object")

        required_fields = [
            "tick_id",
            "timestamp",
            "temperature",
            "humidity",
            "soil_moisture",
            "light_intensity"
        ]

        # Check for missing fields
        for field in required_fields:
            if field not in data:
                raise ValueError(f"Missing required field: {field}")

        # Validate tick ID
        tick_id = data["tick_id"]

        if type(tick_id) is not int or tick_id < 1:
            raise ValueError("tick_id must be a positive integer")

        # Validate timestamp
        timestamp = cls.validate_timestamp(data["timestamp"])

        # Validate sensor measurements
        temperature = cls.validate_number(
            data["temperature"], "temperature", -10, 60
        )

        humidity = cls.validate_number(
            data["humidity"], "humidity", 0, 100
        )

        soil_moisture = cls.validate_number(
            data["soil_moisture"], "soil_moisture", 0, 100
        )

        light_intensity = cls.validate_number(
            data["light_intensity"], "light_intensity", 0, 100
        )

        # Create and return a validated SensorReading object
        return cls(
            tick_id,
            timestamp,
            temperature,
            humidity,
            soil_moisture,
            light_intensity
        )


class FarmAnalyzer:

    # Environmental rules based on the project specification
    RULES = {
        "temperature": {
            "minimum": 20,
            "maximum": 35,
            "high_inclusive": False,
            "low": ("Low temperature", "Protect from cold"),
            "high": ("High temperature", "Provide shading")
        },

        "humidity": {
            "minimum": 40,
            "maximum": 85,
            "high_inclusive": False,
            "low": ("Low humidity", "Monitor humidity"),
            "high": ("High humidity", "Improve ventilation")
        },

        "soil_moisture": {
            "minimum": 40,
            "maximum": 60,
            "high_inclusive": True,
            "low": ("Dry soil", "Irrigation required"),
            "high": ("Wet soil", "Stop irrigation / check drainage")
        },

        "light_intensity": {
            "minimum": 30,
            "maximum": 80,
            "high_inclusive": False,
            "low": ("Low light", "Increase light exposure"),
            "high": ("High light", "Reduce excessive light")
        }
    }

    @staticmethod
    def classify(value, rule):

        if value < rule["minimum"]:
            return "low"

        if rule["high_inclusive"]:
            if value >= rule["maximum"]:
                return "high"
        else:
            if value > rule["maximum"]:
                return "high"

        return "normal"

    def analyze(self, reading):

        conditions = {}
        warnings = []
        recommendations = []

        # Analyse all four environmental measurements
        for field, rule in self.RULES.items():

            # Retrieve the corresponding sensor measurement
            value = getattr(reading, field)

            # Classify the measurement
            condition = self.classify(value, rule)

            conditions[field] = condition

            # Generate warning and recommendation
            if condition != "normal":

                warning, recommendation = rule[condition]

                warnings.append(warning)
                recommendations.append(recommendation)

        # Determine overall environmental status
        status = "warning" if warnings else "normal"

        # Return analysis results
        return {
            "ok": True,
            "tick_id": reading.tick_id,
            "status": status,
            "conditions": conditions,
            "warnings": warnings,
            "recommendations": recommendations
        }

MAX_HEX_LENGTH = 16384


def error_response(code, message, tick_id=None):

    return {
        "ok": False,
        "tick_id": tick_id,
        "error": {
            "code": code,
            "message": message
        }
    }


def reject_invalid_constant(value):

    raise ValueError(f"Invalid JSON constant: {value}")


def decode_sensor_input(arguments):

    # Ensure exactly one command-line argument is provided
    if len(arguments) != 1:
        raise ValueError(
            "Exactly one hexadecimal argument is required"
        )

    hex_data = arguments[0]

    # Check maximum input length
    if len(hex_data) > MAX_HEX_LENGTH:
        raise ValueError("Hexadecimal input is too long")

    # Check hexadecimal format
    if not re.fullmatch(r"[0-9a-f]+", hex_data):
        raise ValueError("Invalid hexadecimal input")

    # Each byte requires two hexadecimal characters
    if len(hex_data) % 2 != 0:
        raise ValueError(
            "Hexadecimal input must have an even length"
        )

    # Decode hexadecimal into a UTF-8 JSON string
    json_string = bytes.fromhex(hex_data).decode("utf-8")

    # Convert JSON string into a Python object
    data = json.loads(
        json_string,
        parse_constant=reject_invalid_constant
    )

    return data


def main():

    tick_id = None

    try:
        # Read and decode command-line argument
        data = decode_sensor_input(sys.argv[1:])

        # Recover tick_id before validating the entire input
        if isinstance(data, dict):

            received_tick_id = data.get("tick_id")

            if type(received_tick_id) is int and received_tick_id >= 1:
                tick_id = received_tick_id

        # Validate sensor data
        reading = SensorReading.from_dict(data)

        # Analyse environmental conditions
        analyzer = FarmAnalyzer()
        result = analyzer.analyze(reading)

    except (ValueError, RecursionError) as error:

        # Handle invalid input
        result = error_response(
            "INVALID_INPUT",
            str(error),
            tick_id
        )

    except Exception as error:

        # Log unexpected errors to stderr
        print(f"Internal error: {error}", file=sys.stderr)

        result = error_response(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            tick_id
        )

    # Print exactly one JSON response to stdout
    print(json.dumps(result, allow_nan=False))

    return 0


if __name__ == "__main__":
    sys.exit(main())