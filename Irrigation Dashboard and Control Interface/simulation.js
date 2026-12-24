'use strict';

// Browser-only demo for the interface. No simulation runs in Node-RED mode.
const Simulation = (() => {
  const clamp = (n) => Math.min(100, Math.max(0, n));
  const round = (n) => Math.round(n * 10) / 10;
  const sample = (time, t, soilMoisture) => ({
    time,
    soilMoisture: round(soilMoisture),
    temperature: round(27.8 + 1.6 * Math.sin(t / 55) + 0.6 * Math.cos(t / 16)),
    humidity: round(76 + 6 * Math.cos(t / 48) + 1.7 * Math.sin(t / 14)),
    light: Math.round(780 + 110 * Math.sin(t / 60) + 40 * Math.cos(t / 11)),
  });

  function preview(now) {
    const history = [];
    for (let t = -900; t <= 0; t += 3) {
      const soil = 46 - t / 70 + 1.75 * Math.sin(t / 27) + 0.8 * Math.sin(t / 8) + 0.3 * Math.sin(t / 3);
      history.push(sample(now + t * 1000, t, soil));
    }
    return history;
  }

  function exampleEvents(now) {
    const day = new Date(now).toDateString();
    return [
      [921, 'Target moisture reached', false, 60, 4.8],
      [969, 'Low moisture detected', true, 39, 0],
    ]
      .map(([ago, event, pump, soilMoisture, waterLitres]) => ({
        time: now - ago * 1000,
        event,
        pump,
        waterLitres,
        soilMoisture,
        mode: 'automatic',
      }))
      .filter((e) => new Date(e.time).toDateString() === day);
  }

  function update(state, now, action, value) {
    // Accelerate changes in soil moisture while keeping the flow in real L/min.
    const seconds = Math.max(0, (now - state.time) / 1000);
    const midnight = new Date(now).setHours(0, 0, 0, 0);
    const next = { ...state, time: now };
    if (state.time < midnight) next.waterLitres = 0;
    if (state.pump) {
      const runtime = Math.min(seconds, (60 - state.soilMoisture) / 0.5);
      const today = Math.max(0, runtime - Math.max(0, (midnight - state.time) / 1000));
      next.waterLitres += (today * 6) / 60;
      next.soilMoisture = Math.min(60, state.soilMoisture + runtime * 0.5);
    } else if (!action) {
      next.soilMoisture = clamp(state.soilMoisture - seconds * 0.08);
    }
    if (action === 'mode') next.mode = value;
    if (action === 'soil') next.soilMoisture = clamp(value);
    next.soilMoisture = round(next.soilMoisture);
    if (action === 'pump' && next.mode === 'manual') next.pump = value;
    if (next.soilMoisture >= 60) next.pump = false;
    else if (next.mode === 'automatic' && next.soilMoisture < 40) next.pump = true;
    next.flowRate = next.pump ? 6 : 0;
    return next;
  }

  function advice(s) {
    const note = (key, title, message, warn = false) => ({ key, title, message, warn });
    return [
      s.temperature > 30
        ? note('temperature', 'High temperature', 'Provide shade for the crops.', true)
        : s.temperature < 18
          ? note('temperature', 'Low temperature', 'Protect crops from the cold.', true)
          : note('temperature', 'Temperature suitable', 'Keep the current shading.'),
      s.humidity > 80
        ? note('humidity', 'High humidity', 'Improve ventilation.', true)
        : s.humidity < 45
          ? note('humidity', 'Low humidity', 'Increase air moisture.', true)
          : note('humidity', 'Humidity suitable', 'Maintain current airflow.'),
      s.soilMoisture < 40
        ? note('soilMoisture', 'Dry soil', 'Irrigation required.', true)
        : s.soilMoisture >= 60
          ? note('soilMoisture', 'Moist soil', 'Keep irrigation off.')
          : note('soilMoisture', 'Soil moisture suitable', 'Monitor moisture levels.'),
      s.light < 500
        ? note('light', 'Insufficient light', 'Increase light exposure.', true)
        : note('light', 'Light sufficient', 'Maintain light exposure.'),
    ];
  }
  return { preview, sample, exampleEvents, update, advice };
})();
