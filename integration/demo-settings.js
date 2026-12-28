const path = require('node:path');
const fs = require('node:fs');
const {randomBytes} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const member4 = path.resolve(__dirname, '..', 'Irrigation Dashboard and Control Interface');
const secretPath = path.join(member4, 'runtime', 'credential-secret');
const credentials = path.join(__dirname, 'integration_flow_cred.json');
fs.mkdirSync(path.dirname(secretPath), {recursive:true});
if (!fs.existsSync(secretPath) && !fs.existsSync(credentials)) {
    fs.writeFileSync(secretPath, randomBytes(32).toString('hex'), {flag:'wx', mode:0o600});
}

function database(request) {
    return JSON.parse(execFileSync('python', [path.join(member4, 'history.py')], {
        input: JSON.stringify(request), encoding: 'utf8', timeout: 2500, windowsHide: true
    }));
}

module.exports = {
    uiHost: '127.0.0.1',
    uiPort: 1881,
    logging: {
        console: {level: 'error'},
        dashboardLink: {
            level: 'info',
            handler: () => event => {
                if (event.level === 30) {
                    if (event.msg === 'Projects disabled : set editorTheme.projects.enabled=true to enable') return;
                    if (event.msg === 'Encrypted credentials not found' && !fs.existsSync(credentials)) return;
                    console.warn('[warn]', event.msg);
                } else if (event.msg === 'Started flows') {
                    const {uiHost, uiPort} = module.exports;
                    console.log('\nSmart Farming dashboard  http://' + uiHost + ':' + uiPort + '/');
                    console.log('Node-RED editor          http://' + uiHost + ':' + uiPort + '/red/');
                    console.log('Press Ctrl+C to stop.\n');
                }
            }
        }
    },
    credentialSecret: fs.existsSync(secretPath) ? fs.readFileSync(secretPath, 'utf8').trim() : undefined,
    httpAdminRoot: "/red",
    httpStatic: path.join(member4, 'runtime', 'public'),
    functionGlobalContext: {database},
    flowFile: path.join(__dirname, "integration_flow.json")
};
