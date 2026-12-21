# ERS Operations

## Hosted pilot

Open [ERS Admin](https://ers-v2.vercel.app/) for the hosted panel. The Render dispatch service stores pilot fleet and trip state in Firestore. The free service can sleep and miss calls. Use fictional data for supervised testing. See the [hosting guide](../hosting/README.md).

## View the existing Firebase project locally

Run **Open ERS Admin.cmd** in this folder. Use the same launcher to reopen a locked panel. The Windows user must have the existing ERS cloud sign-in. For a new checkout install Node 24 and run `npm ci` here and in `../EmergencyBackend`. The admin and driver ports are 4319 and 4320 on loopback. The browser launch URL grants admin access. Keep it private.

## Admin navigation

| Section | What to look for |
| --- | --- |
| Overview | Emergency backend shows the last observed app event, Firebase connectivity and call intake. Ambulance backend shows fleet counts, dispatch status and a priority unit. The map and queue show current work. |
| Dispatch | Review fresh pickups, offers, assignments and dispatch history. |
| Fleet | Pair driver devices, check availability and last contact, locate active units and manage access. |
| Citizen Data | Registered lists profiles, contact details and saved sharing settings. Request Log separates location results from ambulance status. View log filters by citizen. Trace opens the case timeline. |
| Records | Calls, Locations and the searchable Activity timeline. Marked test calls stay in history. Nearby location pins are grouped. Select Locate to inspect a single upload. |
| System | Services shows the last activity for each app and backend. Performance contains dispatch metrics and server checks. Database lists document counts and limits. |

**Trace call** and **Trace trip** open the matching case under **Records → Activity**. **Clear filter** restores the complete event list. The Gateway and Citizen apps supply events, so their most recent activity cannot establish that a phone is currently reachable. A **Connected** driver has checked in within 15 seconds. A paired phone can remain offline until its driver starts a shift. **Locate unit** appears only with a current position. The operator cannot start the phone's GPS from this dashboard.
- These launchers read existing Firebase records. The separate call processor on port 4318 stays off unless started independently. It can trigger real location requests. Never start it to view history. The process check is only an indication of availability.
- Drive v5 uses [hosted Fleet](https://ers-v2.vercel.app/) over HTTPS. Local USB scripts apply only to previous builds.

## Sources and limits

- Firestore subscriptions use project `emergency-response-11a1c`. They read up to 250 timestamped incoming calls, 500 timestamped requests and 500 timestamped legacy locations. They include all profiles and up to 500 private uploads, 100 Gateway devices and 100 connection tests, ordered by document path. The latter sets may omit recent records at the limit. Counts apply to the loaded window. References are shortened hashes. Citizen Data is read-only. Names and phone numbers are included only for authenticated admin requests that ask for citizen details. Dispatch history depends on retained jobs and events.
- An incoming pickup requires a recent listener check, healthy feed, complete matching profile, completed non-test request, and matching private upload or last_location. The call, request and position must be in order within two minutes of receipt. Historical pins cannot trigger work. Caller identity and coordinates are self-reported. Verify them independently before dispatch.
- Local admin access is tied to the Windows account and browser tab. Lock each tab individually when leaving the console. Protect the admin key, browser session and files under %LOCALAPPDATA%\ERS-demo-runtime.
- The local launcher uses SQLite under %LOCALAPPDATA%\ERS-demo-runtime\operations. This is a single-process, single-operator design. Use a protected Windows account and disk. Active coordinates are stored locally. Closing a job removes pickup coordinates from the current state. Terminal jobs age out after 24 hours from creation. The latest 300 dispatch events are retained.
- The map uses Leaflet and a bundled [Hyderabad street snapshot](MAPS.md). Enabling optional online street detail shares the visible map area and IP with the tile provider. Lines indicate direct distance. No road route or traffic estimate is calculated.

## Isolated checks

Run the browser and dispatch tests from the [repository guide](../README.md). Test scenarios use temporary storage and simulated locations.

## Operator flow

Regular admin and driver ports are 4319 and 4320 on loopback. Do not expose or forward admin access. Pair authorized drivers only. Review a fresh pickup, then choose Offer to nearest. One available driver at a time receives a 45-second offer ranked by straight-line distance. Declines and timeouts skip that driver until manual retry. Coordinates become visible on acceptance. GPS older than 60 seconds is dropped. An accepted trip remains assigned through loss of signal. Contact the driver directly before cancelling. Review waiting requests after five minutes. Retry is available for ten minutes from job creation. Contact responders directly if connectivity fails.

This pilot has no mobile push delivery, road ETA, separate operator accounts, high availability or verified caller identity. Do not rely on it for emergency service.
