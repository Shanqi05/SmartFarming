const fs = require('node:fs');

const dir = 'Irrigation Dashboard and Control Interface';
const out = 'build/public';
fs.mkdirSync(out + '/' + dir, {recursive:true});
for (const f of ['styles.css','icons.js','simulation.js','landscape.svg']) {
    fs.copyFileSync('../'+dir+'/'+f, out+'/'+dir+'/'+f);
}
// Only the launcher's generated copy defaults to the local Node-RED flow.
const script = fs.readFileSync('../'+dir+'/dashboard.js','utf8')
    .replace("read('endpoint', 'ws://127.0.0.1:1880/smart-farming/irrigation')",
             "'ws://127.0.0.1:1881/smart-farming/irrigation'")
    .replace('switchSource(false);','switchSource(true);')
    .replace('live = useLive;', `live = useLive;
  metrics.light.unit = live ? '%' : 'lux';
  metrics.light.max = live ? 100 : 1200;`);
fs.writeFileSync(out+'/'+dir+'/dashboard.js', script);
const page = fs.readFileSync('../index.html','utf8')
    .replace(/Import and deploy[\s\S]*?separately\./,
        'Keep the dashboard launcher running to receive farm readings and control the pump.');
fs.writeFileSync(out+'/index.html',page);
fs.mkdirSync('build/demo',{recursive:true});
fs.copyFileSync('../integration/integration_flow.json','build/demo/flows.json');
