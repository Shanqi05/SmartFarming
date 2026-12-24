'use strict';
const paths = {
  sprout: 'M12 21v-5C12 8 20 10 21 3c-6 0-10 1-10 8M12 18C11 10 4 15 3 8c6-1 9 3 9 7m0-1 5-7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  drops: 'M12 2S5 10 5 14a7 7 0 1 0 14 0c0-4-7-12-7-12zM9 14q0 3 3 3',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  x: 'm6 6 12 12M6 18 18 6',
  gear: 'M10 2h4l.7 2.4 2.1 1.2 2.4-.6 2 3.5-1.8 1.8v3.4l1.8 1.8-2 3.5-2.4-.6-2.1 1.2L14 22h-4l-.7-2.4-2.1-1.2-2.4.6-2-3.5 1.8-1.8v-3.4L2.8 8.5l2-3.5 2.4.6 2.1-1.2zm5.5 10a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  greenhouse: 'M3 21V10l9-8 9 8v11ZM12 21v-4c-5 0-5-3-5-4 4 0 5 2 5 4 0-5 1-6 5-6 0 4-1 5-5 5',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM7 3v4m10-4v4M3 10h18',
  refresh: 'M20 10a8 8 0 0 0-14-3L3 10m0-5v5h5m-4 4a8 8 0 0 0 14 3l3-3m0 5v-5h-5',
  chart: 'M3 3v17h18M6 14l5-5 4 3 6-7',
  cycle: 'M3 12a9 9 0 0 1 16-5l2 3m0-6v6h-6m6 2a9 9 0 0 1-16 5l-2-3m0 6v-6h6',
  hand: 'M7 14V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 7-8 9-12 4l-4-6c-1-2 1-3 2-2Z',
  power: 'M12 2v10M6 5a9 9 0 1 0 12 0',
  stop: 'M5 5h14v14H5z',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-9-1v5m0-9v.1',
  leaf: 'M5 19C-3 6 14 7 21 3c1 16-10 19-16 16zM3 22l12-12',
  download: 'M12 2v13m-5-5 5 5 5-5M4 15v5h16v-5',
  trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  temperature:
    'M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0ZM12 10v8m1 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0M18 6h2m-2 4h1',
  soilMoisture:
    'M12 17V9c-5 0-8-1-9-6 6 0 9 2 9 6zm0 4c0-6 5-9 9-9 0 5-4 9-9 9ZM2 19q4-2 10 0t10 0M3 22q5-2 9 0t9 0',
  light:
    'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
};
paths.humidity = paths.drops;
function icon(key) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85" aria-hidden="true"><path d="' +
    paths[key] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
