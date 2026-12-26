const path = require('node:path');
const {execFileSync} = require('node:child_process');
const member4 = path.resolve(__dirname, '..', 'Irrigation Dashboard and Control Interface');

function database(request) {
    return JSON.parse(execFileSync('python', [path.join(member4, 'history.py')], {
        input: JSON.stringify(request), encoding: 'utf8', timeout: 2500, windowsHide: true
    }));
}

module.exports = {
    uiHost: '127.0.0.1',
    uiPort: 1881,
    httpAdminRoot: "/red",
    httpStatic: path.join(member4, 'runtime', 'public'),
    functionGlobalContext: {database},
    flowFile: path.join(__dirname, "integration_flow.json")
};
