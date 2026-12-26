const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dir = 'Irrigation Dashboard and Control Interface';
const member4 = path.join(root, dir);
const runtime = path.join(member4, 'runtime');
const out = path.join(runtime, 'public');

// Only publish the dashboard files. Keep the database and flow exports private.
fs.mkdirSync(path.join(out, dir), {recursive:true});
for (const file of ['styles.css','icons.js','simulation.js','landscape.svg','dashboard.js']) {
    fs.copyFileSync(path.join(member4, file), path.join(out, dir, file));
}
fs.copyFileSync(path.join(root, 'index.html'), path.join(out, 'index.html'));
fs.mkdirSync(path.join(runtime, 'demo'), {recursive:true});
fs.copyFileSync(path.join(__dirname, 'integration_flow.json'), path.join(runtime, 'demo', 'flows.json'));
