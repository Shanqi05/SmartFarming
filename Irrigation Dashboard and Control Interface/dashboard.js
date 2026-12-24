'use strict';
const $ = (id) => document.getElementById(id);
const metrics = {
  temperature: { label: 'Temperature', unit: '°C', color: '#ed7947', max: 50 },
  humidity: { label: 'Humidity', unit: '%', color: '#4197e6', max: 100 },
  soilMoisture: { label: 'Soil moisture', unit: '%', color: '#209865', max: 100 },
  light: { label: 'Light intensity', unit: 'lux', color: '#efa91d', max: 1200 },
};
const timeText = (time) => new Date(time).toLocaleTimeString('en-GB');
const dateText = (time) =>
  new Date(time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const fixed = (n, decimals = 1) => (Number.isFinite(n) ? n.toFixed(decimals) : '—');
const escapeHTML = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
let toastTimer;
function notify(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3000);
}
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('farmflow.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem('farmflow.' + key, JSON.stringify(value));
  } catch {
    notify('Storage unavailable. Changes will last only in this tab.');
  }
}

let live = false,
  state = null,
  samples = [],
  notes = [],
  events = [],
  page = 0;
let started,
  interval,
  endpoint = read('endpoint', 'ws://127.0.0.1:1880/smart-farming/irrigation');
let farm = read('farm', 'Greenhouse 01');
let connected = false,
  pending = false,
  socket = null,
  timeout,
  awaitingReply = false,
  queuedCommand = null;
const pageSize = 6;
const historyKey = () => (live ? 'live.' + endpoint : 'demo');
const metric = () => $('metric').value;
function route() {
  const path = location.hash.slice(1);
  const view = ['irrigation', 'history'].includes(path) ? path : 'overview';
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.hash === '#' + view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $('title').textContent = {
    overview: 'Farm overview',
    irrigation: 'Irrigation',
    history: 'Irrigation history',
  }[view];
  $('monitoring').hidden = $('analysis').hidden = view !== 'overview';
  $('workspace').hidden = view === 'history';
  if (view === 'irrigation') $('metric').value = 'soilMoisture';
  $('events').querySelector('h2').lastChild.textContent =
    view === 'history' ? 'All events' : 'Irrigation history';
  page = 0;
  renderHistory();
  drawChart();
  window.scrollTo(0, 0);
}

// Sensor cards use a 270 degree arc with a marker at the measured value.
for (const [key, m] of Object.entries(metrics)) {
  $('metric').add(new Option(m.label, key));
  $('sensors').insertAdjacentHTML(
    'beforeend',
    `
    <article class="card sensor" id="sensor-${key}">
      <div><div class="sensorName">${m.label}</div><div class="value"></div><span class="pill"></span></div>
      <div class="gauge" style="--color:${m.color}" aria-hidden="true">
        <svg viewBox="0 0 90 90" fill="none" stroke-linecap="round" stroke-width="8">
          <path d="M19.54 70.46 A36 36 0 1 1 70.46 70.46" stroke="currentColor" opacity=".14"/>
          <path class="arc" d="M19.54 70.46 A36 36 0 1 1 70.46 70.46" stroke="currentColor" pathLength="100"/>
          <circle r="4.5" fill="currentColor" stroke="white" stroke-width="2"/>
        </svg>
        <span data-icon="${key}">${icon(key)}</span>
      </div>
    </article>`
  );
}
$('metric').value = 'soilMoisture';
function pill(el, name, type = '') {
  el.className = 'pill ' + type;
  el.innerHTML = '<i></i>' + escapeHTML(name);
}
function renderReadings() {
  $('farmName').textContent = farm;
  $('date').textContent = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  $('updated').textContent = state ? 'Updated ' + timeText(state.time) : 'Waiting for readings';
  for (const [key, m] of Object.entries(metrics)) {
    const card = $('sensor-' + key),
      value = state?.[key],
      available = Number.isFinite(value);
    const part = available ? Math.min(1, Math.max(0, value / m.max)) : 0;
    const angle = ((135 + 270 * part) * Math.PI) / 180;
    const marker = card.querySelector('circle');
    marker.setAttribute('cx', 45 + 36 * Math.cos(angle));
    marker.setAttribute('cy', 45 + 36 * Math.sin(angle));
    marker.style.display = available ? '' : 'none';
    card.querySelector('.arc').setAttribute('stroke-dasharray', 100 * part + ' 100');
    card.querySelector('.value').innerHTML =
      fixed(value, key === 'light' ? 0 : 1) + ' <small>' + m.unit + '</small>';
    const advice = notes.find((n) => n.key === key);
    let label = 'No data',
      type = 'off';
    if (available && advice) {
      label = advice.warn ? 'Warning' : 'Suitable';
      if (!live && advice.warn)
        label = {
          humidity: value > 80 ? 'High' : 'Low',
          temperature: value > 30 ? 'High' : 'Low',
          light: 'Low',
          soilMoisture: 'Dry',
        }[key];
      type = advice.warn ? 'warn' : '';
    } else if (available) label = 'Measured';
    pill(card.querySelector('.pill'), label, type);
  }
  const warnings = notes.filter((n) => n.warn).length;
  pill(
    $('condition'),
    !notes.length
      ? 'Awaiting analysis'
      : warnings
        ? warnings + ' warning' + (warnings > 1 ? 's' : '')
        : 'Suitable',
    !notes.length ? 'off' : warnings ? 'warn' : ''
  );
  $('advice').innerHTML = notes.length
    ? notes
        .map(
          (n) => `
    <div class="note ${n.warn ? 'warn' : ''}"><span data-icon="${n.key}">${icon(n.key)}</span>
    <div><b>${escapeHTML(n.title)}</b>${escapeHTML(n.message)}</div></div>`
        )
        .join('')
    : '<div class="note">Waiting for crop recommendations from Python.</div>';
}

function renderControl() {
  const ready = !!state && (!live || connected);
  const manual = state?.mode === 'manual';
  const locked = !ready || pending;
  const wet = state?.soilMoisture >= 60;
  pill(
    $('pumpState'),
    ready ? (state.pump ? 'Pump ON' : 'Pump OFF') : 'Unavailable',
    ready && state.pump ? '' : 'off'
  );
  $('auto').setAttribute('aria-pressed', ready && !manual);
  $('manual').setAttribute('aria-pressed', ready && manual);
  $('auto').disabled = $('manual').disabled = locked;
  $('start').disabled = locked || !manual || state.pump || wet;
  $('stop').disabled = locked || !manual || !state.pump;
  $('hint').textContent = !ready
    ? 'Waiting for a confirmed pump status.'
    : pending
      ? 'Waiting for the controller to confirm.'
      : !manual
        ? 'Starts below 40% soil moisture and stops at 60%.'
        : wet
          ? 'Pump locked to avoid overwatering at 60% or above.'
          : 'Manual control is active. The pump stops at 60%.';
  $('water').innerHTML = fixed(ready ? state.waterLitres : null, 2) + ' <small>L</small>';
  $('flow').innerHTML = fixed(ready ? state.flowRate : null) + ' <small>L/min</small>';
}
function logEvent(event) {
  const { time, mode, pump, soilMoisture, waterLitres } = state;
  events.unshift({ event, time, mode, pump, soilMoisture, waterLitres });
  save(historyKey(), events);
  page = 0;
  renderHistory();
}
function accept(next, advice, action) {
  const prev = state;
  state = next;
  notes = advice;
  if (samples.at(-1)?.time === next.time) samples.pop();
  samples.push(next);
  samples = samples.filter((s) => s.time >= next.time - 900000);
  if (prev && prev.mode !== next.mode) logEvent('Switched to ' + next.mode);
  if (prev && next.pump !== prev.pump) {
    if (next.pump) logEvent(next.mode === 'automatic' ? 'Automatic pump start' : 'Manual pump start');
    else
      logEvent(
        next.soilMoisture >= 60
          ? 'Target moisture reached'
          : next.mode === 'automatic'
            ? 'Automatic pump stop'
            : 'Manual pump stop'
      );
  } else if (action === 'soil') logEvent('Simulated moisture changed');
  renderReadings();
  renderControl();
  drawChart();
}
function demoTick(action, value) {
  const now = Date.now();
  const next = Simulation.update(state, now, action, value);
  const reading = Simulation.sample(now, (now - started) / 1000, next.soilMoisture);
  Object.assign(next, {
    humidity: reading.humidity,
    temperature: reading.temperature,
    light: reading.light,
  });
  accept(next, Simulation.advice(next), action);
  save('demoSnapshot', next);
}
function beginDemo() {
  started = Date.now();
  const known = read('demoSnapshot', null);
  events = read('demo', Simulation.exampleEvents(started));
  const today = known && dateText(known.time) === dateText(started);
  samples = Simulation.preview(started);
  state = {
    ...samples.at(-1),
    mode: 'automatic',
    pump: false,
    flowRate: 0,
    waterLitres: today ? known.waterLitres : (Simulation.exampleEvents(started)[0]?.waterLitres ?? 0),
  };
  if (today) {
    state = { ...known, time: started };
    samples = read('demoSamples', []).filter((sample) => sample.time > started - 900000);
  }
  save('demo', events);
  demoTick();
  interval = setInterval(() => demoTick(), 3000);
}
window.addEventListener('pagehide', () => {
  if (!live) save('demoSamples', samples);
});

// The controller owns live state. Never display an optimistic pump change.
function request(action = 'status', value) {
  if (!live) return demoTick(action, value);
  if (socket?.readyState !== WebSocket.OPEN || pending) return;
  // Finish an in-flight status poll before issuing a command. This prevents
  // a late poll response from overwriting the new mode or pump state.
  if (awaitingReply) {
    if (action !== 'status') {
      queuedCommand = { action, value };
      pending = true;
      renderControl();
    }
    return;
  }
  awaitingReply = true;
  if (action !== 'status') {
    pending = true;
    renderControl();
  }
  socket.send(JSON.stringify({ action, value }));
  clearTimeout(timeout);
  timeout = setTimeout(() => {
    fail('No reply from the controller.');
    socket.close();
  }, 5500);
}
$('auto').onclick = () => request('mode', 'automatic');
$('manual').onclick = () => request('mode', 'manual');
$('start').onclick = () => request('pump', true);
$('stop').onclick = () => request('pump', false);
function fail(message) {
  clearTimeout(timeout);
  queuedCommand = null;
  awaitingReply = pending = connected = false;
  $('source').classList.add('error');
  $('notice').hidden = false;
  $('notice').textContent =
    message +
    ' Controls are disabled. Check Node-RED and the C++ service or select Simulation in settings.';
  state = null;
  notes = [];
  renderReadings();
  renderControl();
}
function receive(event) {
  clearTimeout(timeout);
  awaitingReply = pending = false;
  let data;
  try {
    data = JSON.parse(event.data);
  } catch {
    return fail('Invalid Node-RED response.');
  }
  if (data?.error) return fail(String(data.error));
  if (
    !data ||
    !['automatic', 'manual'].includes(data.mode) ||
    typeof data.pump !== 'boolean' ||
    ![data.soilMoisture, data.waterLitres, data.flowRate].every((n) => Number.isFinite(n) && n >= 0) ||
    data.soilMoisture > 100
  )
    return fail('Incomplete controller status.');
  const { mode, pump, soilMoisture, waterLitres, flowRate } = data;
  const next = { time: Date.now(), mode, pump, soilMoisture, waterLitres, flowRate };
  for (const k of ['temperature', 'humidity', 'light']) if (Number.isFinite(data[k])) next[k] = data[k];
  const advice = Array.isArray(data.recommendations)
    ? data.recommendations.filter(
        (n) =>
          n &&
          Object.hasOwn(metrics, n.key) &&
          typeof n.message === 'string' &&
          typeof n.title === 'string' &&
          typeof n.warn === 'boolean'
      )
    : [];
  connected = true;
  $('source').classList.remove('error');
  $('notice').hidden = true;
  accept(next, advice);
  if (queuedCommand) {
    const { action, value } = queuedCommand;
    queuedCommand = null;
    if (action === 'pump' && (mode !== 'manual' || (value && soilMoisture >= 60))) {
      notify('The current mode or soil moisture prevents that command.');
    } else request(action, value);
  }
}
function openSocket() {
  const ws = (socket = new WebSocket(endpoint));
  ws.onopen = () => {
    if (socket === ws) request();
  };
  ws.onmessage = (event) => {
    if (socket === ws) receive(event);
  };
  ws.onclose = () => {
    if (socket === ws) fail('Node-RED disconnected. Retrying automatically.');
  };
}
function beginLive() {
  events = read(historyKey(), []);
  $('notice').hidden = false;
  $('notice').textContent = 'Connecting to Node-RED…';
  renderReadings();
  renderControl();
  openSocket();
  interval = setInterval(() => {
    if (socket.readyState === WebSocket.CLOSED) openSocket();
    else if (!pending && socket.readyState === WebSocket.OPEN) request();
  }, 3000);
}
function switchSource(useLive) {
  if (!live && samples.length) save('demoSamples', samples);
  clearInterval(interval);
  clearTimeout(timeout);
  socket?.close();
  socket = state = null;
  queuedCommand = null;
  awaitingReply = pending = connected = false;
  notes = [];
  samples = [];
  live = useLive;
  $('sourceText').textContent = live ? 'Node-RED' : 'Simulation';
  $('source').classList.remove('error');
  $('notice').hidden = true;
  if (live) beginLive();
  else beginDemo();
  page = 0;
  renderHistory();
  drawChart();
}

// Local SVG chart works from a file URL, with no external libraries.
let range = 300,
  pointer = null;
function drawChart() {
  const graph = $('graph'),
    key = metric(),
    m = metrics[key];
  const W = graph.clientWidth,
    H = graph.clientHeight;
  $('series').innerHTML = '<i style="background:' + m.color + '"></i>' + m.label + ' (' + m.unit + ')';
  if (!W || !H) return;
  const end = samples.at(-1)?.time || Date.now(),
    start = end - range * 1000;
  const data = samples.filter((s) => s.time >= start && Number.isFinite(s[key]));
  const tip = $('tooltip');
  tip.hidden = true;
  if (!data.length || !state) {
    graph.innerHTML = '<text x="50%" y="50%" text-anchor="middle">Waiting for readings</text>';
    return;
  }
  const values = data.map((s) => s[key]),
    min = Math.min(...values),
    max = Math.max(...values);
  const step =
    [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find((n) => n * 3 >= max - min) ||
    Math.ceil((max - min) / 3);
  const low = Math.round((max + min) / 2 / step) * step - 2 * step;
  const bottom = Math.max(key === 'temperature' ? -100 : 0, max > low + step * 4 ? low + step : low);
  const left = key === 'light' ? 42 : 30,
    right = W - 12,
    base = H - 27;
  const x = (s) => left + ((s.time - start) / (end - start)) * (right - left);
  const y = (s) => base - ((s[key] - bottom) / (step * 4)) * (base - 14);
  let svg = `<defs><linearGradient id="fill" x2="0" y2="1">
    <stop stop-color="${m.color}" stop-opacity=".2"/><stop offset="1" stop-color="${m.color}" stop-opacity=".012"/></linearGradient></defs>`;
  for (let i = 0; i <= 4; i++) {
    const py = base - ((base - 14) * i) / 4;
    svg += `<path d="M${left} ${py}H${right}" stroke="#dfe7e3" stroke-dasharray="4 4"/>
      <text x="${left - 10}" y="${py + 4}" text-anchor="end">${bottom + i * step}</text>`;
  }
  const ticks = W < 325 ? 2 : W < 440 ? 3 : 5;
  for (let i = 0; i <= ticks; i++) {
    const px = left + ((right - left) * i) / ticks;
    const label = timeText(start + ((end - start) * i) / ticks);
    svg += `<text x="${px}" y="${H - 3}" text-anchor="${i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}">${range === 60 ? label : label.slice(0, 5)}</text>`;
  }
  const line = data.map((s, i) => (i ? 'L' : 'M') + x(s) + ' ' + y(s)).join(' ');
  const last = data.at(-1);
  svg += `<path d="${line} V${base} H${x(data[0])}Z" fill="url(#fill)"/>
    <path d="${line}" fill="none" stroke="${m.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(last)}" cy="${y(last)}" r="5" fill="${m.color}" stroke="white" stroke-width="2"/>`;
  if (pointer !== null) {
    const s = data.reduce((a, b) => (Math.abs(x(a) - pointer) < Math.abs(x(b) - pointer) ? a : b));
    svg += `<path d="M${x(s)} 12V${base}" stroke="#799186" stroke-dasharray="3 3"/>
      <circle cx="${x(s)}" cy="${y(s)}" r="5" fill="${m.color}" stroke="#fff" stroke-width="2"/>`;
    tip.style.left = Math.max(53, Math.min(W - 53, x(s))) + 'px';
    tip.style.top = (y(s) > 58 ? y(s) - 55 : y(s) + 10) + 'px';
    tip.innerHTML = timeText(s.time) + '<br>' + fixed(s[key], key === 'light' ? 0 : 1) + ' ' + m.unit;
    tip.hidden = false;
  }
  graph.innerHTML = svg;
}
$('metric').onchange = drawChart;
document.querySelectorAll('[data-range]').forEach(
  (btn) =>
    (btn.onclick = () => {
      range = Number(btn.dataset.range);
      document
        .querySelectorAll('[data-range]')
        .forEach((b) => b.setAttribute('aria-pressed', b === btn));
      drawChart();
    })
);
$('plot').onpointermove = (event) => {
  pointer = event.clientX - $('plot').getBoundingClientRect().left;
  drawChart();
};
$('plot').onpointerleave = $('plot').onblur = () => {
  pointer = null;
  drawChart();
};
$('plot').onkeydown = (event) => {
  const width = $('plot').clientWidth;
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  pointer = Math.max(
    0,
    Math.min(width, (pointer ?? width - 12) + ((event.key === 'ArrowLeft' ? -1 : 1) * width * 3) / range)
  );
  drawChart();
};
new ResizeObserver(drawChart).observe($('plot'));

// History is kept per data source. Export uses every page.
function cells(e) {
  return [
    e.event,
    dateText(e.time),
    timeText(e.time),
    e.mode === 'manual' ? 'Manual' : 'Automatic',
    e.pump ? 'ON' : 'OFF',
    fixed(e.soilMoisture),
    fixed(e.waterLitres, 2),
  ];
}
function renderHistory() {
  const pages = Math.max(1, Math.ceil(events.length / pageSize));
  page = Math.max(0, Math.min(pages - 1, page));
  $('rows').replaceChildren();
  for (const e of events.slice(page * pageSize, (page + 1) * pageSize)) {
    const tr = $('rows').insertRow();
    cells(e).forEach((value, i) => {
      const cell = tr.insertCell();
      cell.dataset.label = [
        'Event',
        'Date',
        'Time',
        'Mode',
        'Pump status',
        'Soil moisture',
        'Water today',
      ][i];
      if (i === 4) {
        const label = document.createElement('span');
        cell.append(label);
        pill(label, value, e.pump ? '' : 'off');
      } else cell.textContent = value + (i === 5 ? '%' : i === 6 ? ' L' : '');
    });
    const btn = document.createElement('button');
    btn.title = 'Delete event';
    btn.setAttribute('aria-label', 'Delete ' + e.event + ' at ' + timeText(e.time));
    btn.innerHTML = '<span data-icon="trash">' + icon('trash') + '</span>';
    btn.onclick = () => confirmRemoval(e);
    tr.insertCell().append(btn);
  }
  if (!events.length)
    $('rows').innerHTML = '<tr><td class="empty" colspan="8">No irrigation events yet.</td></tr>';
  $('count').textContent = 'Total events: ' + events.length;
  $('page').textContent = page + 1 + ' of ' + pages;
  $('prev').disabled = page === 0;
  $('next').disabled = page + 1 === pages;
  $('export').disabled = $('clear').disabled = !events.length;
}
$('prev').onclick = () => {
  page--;
  renderHistory();
};
$('next').onclick = () => {
  page++;
  renderHistory();
};
function confirmRemoval(item) {
  const dialog = $('confirm');
  $('confirmTitle').textContent = item ? 'Delete this event?' : 'Clear all irrigation history?';
  $('confirmBody').textContent =
    (item
      ? item.event + ' at ' + timeText(item.time) + ' will be deleted.'
      : 'All events for this data source will be deleted.') +
    ' This cannot be undone. Water usage will stay unchanged.';
  $('confirmDelete').textContent = item ? 'Delete' : 'Clear all';
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue !== 'delete') return;
    events = item ? events.filter((e) => e !== item) : [];
    save(historyKey(), events);
    renderHistory();
    notify(item ? 'Event deleted' : 'History cleared');
  };
  dialog.showModal();
}
$('clear').onclick = () => confirmRemoval(null);
$('export').onclick = () => {
  const csv = [
    ['Event', 'Date', 'Time', 'Mode', 'Pump status', 'Soil moisture (%)', 'Estimated water today (L)'],
    ...events.map(cells),
  ]
    .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download =
    'irrigation-' +
    (live ? 'live' : 'simulation') +
    '-' +
    dateText(Date.now()).replaceAll(' ', '-') +
    '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
};
function showFields() {
  const useLive = $('provider').value === 'live';
  $('demoOptions').hidden = $('soilInput').disabled = useLive;
  $('liveOptions').hidden = $('endpoint').disabled = !useLive;
  $('formError').textContent = '';
}
$('settings').onclick = $('source').onclick = () => {
  $('nameInput').value = farm;
  $('endpoint').value = endpoint;
  $('provider').value = live ? 'live' : 'demo';
  $('soilInput').value = '';
  showFields();
  $('options').showModal();
};
$('provider').onchange = showFields;
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => $('options').close()));
$('optionsForm').onsubmit = (event) => {
  event.preventDefault();
  const useLive = $('provider').value === 'live';
  const url = $('endpoint').value.trim();
  if (useLive) {
    try {
      const parsed = new URL(url);
      if (
        !['ws:', 'wss:'].includes(parsed.protocol) ||
        parsed.hash ||
        parsed.username ||
        parsed.password
      )
        throw Error();
    } catch {
      $('formError').textContent = 'Enter a valid ws:// or wss:// URL.';
      return;
    }
  }
  farm = $('nameInput').value.trim();
  save('farm', farm);
  if (useLive) {
    endpoint = url;
    save('endpoint', endpoint);
  }
  if (useLive || live !== useLive) switchSource(useLive);
  if (!live && $('soilInput').value !== '') demoTick('soil', Number($('soilInput').value));
  renderReadings();
  $('options').close();
};
window.addEventListener('hashchange', route);
switchSource(false);
route();
