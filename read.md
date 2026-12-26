1. Double-click **start-dashboard.cmd** in the project folder.
2. Wait for **Started flows** and keep the terminal open.
3. Open [http://127.0.0.1:1881/](http://127.0.0.1:1881/) for the dashboard or [Node-RED](http://127.0.0.1:1881/red/) for the flow. In Node-RED, click the bug icon in the right sidebar to see readings every five seconds.
4. When finished, press **Ctrl+C** in the terminal to stop the dashboard.

How to see live sensor readings
1. Open the Node-RED editor.
2. Click the bug icon (Debug) in the right sidebar.
3. Wait five seconds.
4. Expand the messages to inspect the generated data.



combine
1. Double-click start-dashboard.cmd.
2. Wait until Started flows appears.
3. Open your browser and go to http://127.0.0.1:1881/red/.
4. Click the bug icon (Debug) on the right sidebar to see live sensor readings.
You can open both interfaces in separate browser tabs:
- Dashboard: http://127.0.0.1:1881/
- Node-RED editor: http://127.0.0.1:1881/red/