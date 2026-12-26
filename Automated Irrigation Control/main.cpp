#include <iostream>
#include <string>
#include <stdexcept>
#include <cmath>
#include <regex>
#include <nlohmann/json.hpp>

using json = nlohmann::json;
using namespace std;

// Step 1: Store the validated controller input.
struct IrrigationInput {
    json tickId;
    double soilMoisture;
    string mode;
    string manualCommand;
    bool previousPumpOn;
    double previousWaterLiters;
    int elapsedSeconds;
};

// Step 2: Validate incoming JSON before using the readings.
class InputValidator {
private:
    static const json& field(const json& object, const char* name) {
        if (!object.is_object() || !object.contains(name)) {
            throw invalid_argument(string("Missing required field: ") + name);
        }
        return object.at(name);
    }

    static double number(const json& value, const string& name) {
        if (!value.is_number()) {
            throw invalid_argument(name + " must be a number");
        }
        double result = value.get<double>();
        if (!isfinite(result)) {
            throw invalid_argument(name + " must be finite");
        }
        return result;
    }

    static double range(const json& value, const string& name,
                        double minimum, double maximum) {
        double result = number(value, name);
        if (result < minimum || result > maximum) {
            throw invalid_argument(name + " is outside the accepted range");
        }
        return result;
    }

    static string stringValue(const json& value, const string& name) {
        if (!value.is_string()) {
            throw invalid_argument(name + " must be a string");
        }
        return value.get<string>();
    }

    // Validate UTC ISO-8601 format and real calendar dates.
    static void validateTimestamp(const json& value) {
        string timestamp = stringValue(value, "timestamp");
        static const regex pattern(
            R"([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|\+00:00))"
        );

        if (timestamp.size() > 32 || !regex_match(timestamp, pattern)) {
            throw invalid_argument("timestamp must be in UTC ISO-8601 format");
        }

        int year = stoi(timestamp.substr(0, 4));
        int month = stoi(timestamp.substr(5, 2));
        int day = stoi(timestamp.substr(8, 2));
        int hour = stoi(timestamp.substr(11, 2));
        int minute = stoi(timestamp.substr(14, 2));
        int second = stoi(timestamp.substr(17, 2));

        if (year < 1 || month < 1 || month > 12 ||
            hour > 23 || minute > 59 || second > 59) {
            throw invalid_argument("timestamp contains an invalid date or time");
        }

        int days[] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
        bool leapYear = year % 400 == 0 ||
                        (year % 4 == 0 && year % 100 != 0);

        if (leapYear) {
            days[1] = 29;
        }

        if (day < 1 || day > days[month - 1]) {
            throw invalid_argument("timestamp contains an invalid date or time");
        }
    }

public:
    static bool validTickId(const json& id) {
        if (id.is_number_unsigned()) {
            return id.get<json::number_unsigned_t>() > 0;
        }
        return id.is_number_integer() &&
               id.get<json::number_integer_t>() > 0;
    }

    // Recover a valid tick ID for an error response, if available.
    static json recoverTickId(const json& data) {
        if (data.is_object() && data.contains("sensor")) {
            const json& sensor = data.at("sensor");
            if (sensor.is_object() && sensor.contains("tick_id") &&
                validTickId(sensor.at("tick_id"))) {
                return sensor.at("tick_id");
            }
        }
        return nullptr;
    }

    static IrrigationInput validate(const json& data) {
        if (!data.is_object()) {
            throw invalid_argument("Input must be a JSON object");
        }

        const json& sensor = field(data, "sensor");

        if (!sensor.is_object()) {
            throw invalid_argument("sensor must be a JSON object");
        }

        IrrigationInput input{};
        input.tickId = field(sensor, "tick_id");

        if (!validTickId(input.tickId)) {
            throw invalid_argument("tick_id must be a positive integer");
        }

        validateTimestamp(field(sensor, "timestamp"));

        // Validate all readings, even though pump logic only uses soil moisture.
        range(field(sensor, "temperature"), "temperature", -10, 60);
        range(field(sensor, "humidity"), "humidity", 0, 100);
        input.soilMoisture = range(field(sensor, "soil_moisture"),
                                   "soil_moisture", 0, 100);
        range(field(sensor, "light_intensity"), "light_intensity", 0, 100);

        input.mode = stringValue(field(data, "mode"), "mode");
        if (input.mode != "auto" && input.mode != "manual") {
            throw invalid_argument("mode must be auto or manual");
        }

        input.manualCommand = stringValue(field(data, "manual_command"),
                                          "manual_command");
        if (input.manualCommand != "on" && input.manualCommand != "off") {
            throw invalid_argument("manual_command must be on or off");
        }

        const json& pump = field(data, "previous_pump_on");
        if (!pump.is_boolean()) {
            throw invalid_argument("previous_pump_on must be a boolean");
        }
        input.previousPumpOn = pump.get<bool>();

        input.previousWaterLiters =
            number(field(data, "previous_water_liters"), "previous_water_liters");

        if (input.previousWaterLiters < 0) {
            throw invalid_argument("previous_water_liters must not be negative");
        }

        const json& elapsed = field(data, "elapsed_seconds");
        if (!elapsed.is_number_integer() || (elapsed != 0 && elapsed != 5)) {
            throw invalid_argument("elapsed_seconds must be integer 0 or 5");
        }
        input.elapsedSeconds = elapsed.get<int>();

        return input;
    }
};

// Step 3: Implement the irrigation logic using OOP.
class IrrigationController {
private:
    static constexpr double DRY_THRESHOLD = 40.0;
    static constexpr double WET_THRESHOLD = 60.0;
    static constexpr double FLOW_RATE = 2.0; // litres per minute

public:
    double calculateWater(const IrrigationInput& input) const {
        double water = input.previousWaterLiters;
        if (input.previousPumpOn) {
            water += FLOW_RATE * input.elapsedSeconds / 60.0;
        }
        return water;
    }

    json decide(const IrrigationInput& input) const {
        // Account for the completed interval before selecting the next state.
        double water = calculateWater(input);
        bool pumpOn = false;
        bool safetyStop = false;
        string reason;

        // Rule 1: Safety cutoff has the highest priority.
        if (input.soilMoisture >= WET_THRESHOLD) {
            pumpOn = false;
            safetyStop = true;
            reason = "WET_CUTOFF";
        }
        // Rule 2: Below cutoff, obey the user's manual command.
        else if (input.mode == "manual") {
            pumpOn = input.manualCommand == "on";
            reason = pumpOn ? "MANUAL_ON" : "MANUAL_OFF";
        }
        // Rule 3: In automatic mode, dry soil starts the pump.
        else if (input.soilMoisture < DRY_THRESHOLD) {
            pumpOn = true;
            reason = "DRY_SOIL";
        }
        // Rule 4: In the normal band, retain the previous pump state.
        else {
            pumpOn = input.previousPumpOn;
            reason = "HOLD_STATE";
        }

        // Return the response to Member 4.
        return {
            {"ok", true},
            {"tick_id", input.tickId},
            {"mode", input.mode},
            {"pump_on", pumpOn},
            {"water_liters", water},
            {"reason", reason},
            {"safety_stop", safetyStop}
        };
    }
};

// Step 4: Decode the hex-encoded UTF-8 JSON sent by Node-RED.
int hexDigit(char ch) {
    if (ch >= '0' && ch <= '9') return ch - '0';
    if (ch >= 'a' && ch <= 'f') return ch - 'a' + 10;
    throw invalid_argument("Input contains invalid hexadecimal characters");
}

string decodeHex(const string& hex) {
    if (hex.empty() || hex.size() > 16384 || hex.size() % 2 != 0) {
        throw invalid_argument("Hex input must have an even length of 2..16384");
    }

    string decoded;
    decoded.reserve(hex.size() / 2);

    for (size_t i = 0; i < hex.size(); i += 2) {
        unsigned char byte = static_cast<unsigned char>(
            hexDigit(hex[i]) * 16 + hexDigit(hex[i + 1])
        );
        // The parser treats a raw NUL as end-of-input, hiding trailing data.
        if (byte == 0) {
            throw invalid_argument("Raw NUL is invalid in JSON");
        }
        decoded.push_back(static_cast<char>(byte));
    }

    // Keep formatting compatible with Member 2's UTF-8 JSON handling.
    if (decoded.compare(0, 3, "\xEF\xBB\xBF") == 0) {
        throw invalid_argument("JSON must not start with a UTF-8 BOM");
    }
    return decoded;
}

json errorResponse(const json& tickId, const string& code,
                   const string& message) {
    return {
        {"ok", false},
        {"tick_id", tickId},
        {"error", {{"code", code}, {"message", message}}}
    };
}

// Step 5: Read one command and print exactly one JSON response.
int main(int argc, char* argv[]) {
    json tickId = nullptr;
    json response;

    try {
        if (argc != 2) {
            throw invalid_argument("Expected one hex-encoded JSON argument");
        }

        json data = json::parse(decodeHex(argv[1]));
        tickId = InputValidator::recoverTickId(data);
        IrrigationInput input = InputValidator::validate(data);

        IrrigationController controller;
        response = controller.decide(input);
    }
    catch (const invalid_argument& e) {
        response = errorResponse(tickId, "INVALID_INPUT", e.what());
    }
    catch (const json::exception&) {
        response = errorResponse(tickId, "INVALID_INPUT",
                                 "Malformed or unsupported JSON input");
    }
    catch (const exception&) {
        response = errorResponse(tickId, "INTERNAL_ERROR",
                                 "Unexpected irrigation controller error");
    }

    cout << response.dump() << '\n';
    return 0;
}
