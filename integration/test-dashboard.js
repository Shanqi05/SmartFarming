const WebSocket = require('../Irrigation Dashboard and Control Interface/node_modules/ws');
const assert = require('node:assert/strict');
const socket = new WebSocket('ws://127.0.0.1:1881/smart-farming/irrigation');
const timeout = setTimeout(() => { throw Error('Dashboard timeout'); }, 10000);
function send(action, value) {
    return new Promise(resolve => {
        socket.onmessage = e => {
            const status = JSON.parse(e.data);
            console.log(action, status.reason, status.soilMoisture, status.waterLitres);
            assert.ok(!status.error, status.error);
            resolve(status);
        };
        socket.send(JSON.stringify({action,value}));
    });
}
socket.onopen = async () => {
    const first = await send('status');
    assert.equal(first.recommendations.length,4);
    const soil = first.recommendations.find(n => n.key === 'soilMoisture');
    assert.equal(soil.warn,first.soilMoisture < 40 || first.soilMoisture >= 60);
    if (first.soilMoisture < 40) assert.equal(soil.message,'Irrigation required');
    console.log('Python:',soil.title,soil.message);
    const poll = await send('status');
    if (first.tick_id === poll.tick_id) assert.equal(first.waterLitres,poll.waterLitres);
    const manual = await send('mode','manual');
    assert.equal(manual.mode,'manual');
    assert.equal(manual.pump,false);
    const start = await send('pump',true);
    assert.equal(start.pump,start.soilMoisture < 60);
    assert.equal(start.flowRate,start.pump ? 2 : 0);
    const stop = await send('pump',false);
    assert.equal(stop.pump,false);
    assert.equal((await send('mode','automatic')).mode,'automatic');
    clearTimeout(timeout);
    socket.close();
    console.log('Dashboard integration passed');
};
