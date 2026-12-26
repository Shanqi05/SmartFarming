const net = require('node:net');
const probe = net.createServer();
probe.once('error', async error => {
    if (error.code === 'EADDRINUSE') {
        try {
            const page = await fetch('http://127.0.0.1:1881/', {
                signal: AbortSignal.timeout(2000), redirect: 'error'
            });
            if (page.ok && (await page.text()).includes('Irrigation Dashboard and Control Interface/dashboard.js')) {
                process.exitCode = 1;
                return;
            }
        } catch {}
    }
    console.error('Cannot start the dashboard on port 1881. Check for another program using it.', error.code);
    process.exitCode = 2;
});
probe.listen(1881, '127.0.0.1', () => probe.close());
