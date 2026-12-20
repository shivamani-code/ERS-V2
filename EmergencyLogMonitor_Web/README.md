# ERS Operations

## View the existing Firebase project

Run **Open ERS Admin.cmd** in this folder. Use the same launcher to reopen a locked panel. The Windows user must have the existing ERS cloud sign-in. For a new checkout install Node 24 and run `npm ci` here and in `../EmergencyBackend`. The admin and driver ports are 4319 and 4320 on loopback. The browser launch URL grants admin access. Keep it private.

## Admin navigation

| Section | What to look for |
| --- | --- |
| Overview | Emergency backend shows the last observed app event, Firebase connectivity and call intake. Ambulance backend shows fleet counts, dispatch status and a priority unit. The map and queue show current work. |
| Dispatch | Review fresh pickups, offers, assignments and dispatch history. |
| Fleet | Pair driver devices, check availability and last contact, locate active units and manage access. |
| Records | Calls, Locations, Citizens and the searchable Activity timeline. Marked test calls stay in history. Nearby location pins are grouped. Select Locate to inspect a single upload. |
| System | Services shows the last activity for each app and backend. Performance contains dispatch metrics and server checks. Database lists document counts and limits. |

**Trace call** and **Trace trip** open the matching case under **Records → Activity**. **Clear filter** restores the complete event list. The Gateway and Citizen apps supply events, so their most recent activity cannot establish that a phone is currently reachable. A **Connected** driver has checked in within 15 seconds. A paired phone can remain offline until its driver starts a shift. **Locate unit** appears only with a current position. The operator cannot start the phone's GPS from this dashboard.
- These launchers read existing Firebase records. The separate call processor on port 4318 stays off unless started independently. It can trigger real location requests. Never start it to view history. The process check is only an indication of availability.
- For a paired phone use **ERS-Driver-v3.apk** and **Connect Driver Phone.cmd**. Only the driver port is forwarded. Pair from **Fleet** after confirming the unit. Keep the phone connected to the laptop. Use isolated practice for training.

## Start a complete practice run

On this Windows machine, open **Start ERS Practice.cmd** to start the isolated SQLite backend and open the admin panel with practice data. Keep the laptop awake.

1. Select **Pair driver device**, enter AMB-01 or another unused unit ID, and confirm. Choose **Open driver in browser** in the code dialog and press **Connect unit**. Each browser profile pairs with one unit. For a second unit use another browser profile or the Practice APK. Codes expire in five minutes.
2. Pick a station and select **Use practice position** in the driver app. Keep the driver and admin views visible. Practice locations are fictional.
3. Return to Overview. Select **Register citizen** at a test pickup, then **Simulate call** and **Share test location**. Select **Offer to nearest** and confirm. If you deny or miss the two-minute location window, start another call.
4. In the driver app accept within 45 seconds, check the pickup, mark arrival, and confirm completion. Declining or timing out passes the offer to another eligible unit. Use Retry after checking the queue. The app remains available after completion until you choose Go offline.
5. Select **System → Performance** to see service checks, response counts and recent driver connections. In **Records → Activity**, filter by the RUN identifier. For active cases the Trace button opens the filtered view.

Practice stores data separately in %LOCALAPPDATA%\ERS-demo-runtime\operations-practice. It uses port 16319 for admin and 16320 for the driver. Pairings and active work persist across restarts. The driver must resume sharing after relaunch. Pending offers expire when the unit goes offline. Closed jobs and practice scenarios age out after one day. Recent history retains up to 300 dispatch and 500 practice events. The admin launchers are local and private. Do not share their launch URLs. No cloud project, SMS, calls or actual GPS are involved in practice. The optional maps links can contact third-party providers when selected.

For a phone, build and install **app-practice.apk** using the Driver README and open **Connect Practice Phone.cmd** after the phone authorizes debugging. Only the driver port is connected. Repeat after reconnecting. The regular Driver app uses a different service and pairing database.

Run npm test here and node tests/driver.cjs from EmergencyAmbulanceConsole. Practice tests use temporary storage, synthetic cases, fresh ports and simulated positions.

## Sources and limits

- Firestore subscriptions use project `emergency-response-11a1c`. They read up to 250 timestamped incoming calls, 500 timestamped requests and 500 timestamped legacy locations. They also include up to 500 profiles, 500 private uploads, 100 Gateway devices and 100 connection tests, ordered by document path. The latter sets may omit recent records at the limit. Counts apply to the loaded window. References are shortened hashes. The admin panel performs no Firestore writes.
- An incoming pickup requires a recent listener check, healthy feed, complete matching profile, completed non-test request, and matching private upload or last_location. The call, request and position must be in order within two minutes of receipt. Historical pins cannot trigger work. Caller identity and coordinates are self-reported. Verify them independently before dispatch.
- Local admin access is tied to the Windows account and browser tab. Lock each tab individually when leaving the console. Protect the admin key, browser session and files under %LOCALAPPDATA%\ERS-demo-runtime.
- Fleet and dispatch use SQLite under %LOCALAPPDATA%\ERS-demo-runtime\operations. This is a single-process, single-operator design. Use a protected Windows account and disk. Active coordinates are stored locally. Closing a job removes pickup coordinates from the current state. Terminal jobs age out after 24 hours from creation. The latest 300 dispatch events are retained.
- The map uses Leaflet and a bundled [Hyderabad street snapshot](MAPS.md). Enabling optional online street detail shares the visible map area and IP with the tile provider. Lines indicate direct distance. No road route or traffic estimate is calculated.

## Exercise without live data

1. Run .\Open-Admin.ps1 -Simulation for in-memory ports 14319 and 14320. It does not load Firestore. Start a fresh simulation process to discard previous test state.
2. Use Fleet → Pair driver device and enter a unique unit ID. Codes expire in five minutes. Open http://127.0.0.1:14320/ or use the driver debug APK with the test USB mapping documented in ../EmergencyAmbulanceConsole/README.md. Use a simulated position for testing. Devices send location on going online. Keep the driver app in front.
3. Choose Dispatch → Create test pickup. This creates an offer at a fixed Hyderabad point. Test pickup creation is disabled on the regular service.
4. Accept, mark arrived and complete. Check Dispatch and Records → Activity. For automated tests with synthetic coordinates run npm test using the sibling backend's Playwright installation and Chromium.

## Operator flow

Regular admin and driver ports are 4319 and 4320 on loopback. Do not expose or forward admin access. Pair authorized drivers only. Review a fresh pickup, then choose Offer to nearest. One available driver at a time receives a 45-second offer ranked by straight-line distance. Declines and timeouts skip that driver until manual retry. Coordinates become visible on acceptance. GPS older than 60 seconds is dropped. An accepted trip remains assigned through loss of signal. Contact the driver directly before cancelling. Review waiting requests after five minutes. Retry is available for ten minutes from job creation. Contact responders directly if connectivity fails.

This pilot has no mobile push delivery, road ETA, separate operator accounts, high availability or verified caller identity. Do not rely on it for emergency service.
