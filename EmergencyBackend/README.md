# Emergency call listener

Use Node.js 24 and run `npm ci` here. This service uses Firebase Admin. Keep Google Application Default Credentials outside the repository. See [Firebase setup](../firebase/README.md).

## Cloud operation

Only an authorized operator should run `npm run start:cloud`. This starts real call processing and the read-only status endpoint at `http://127.0.0.1:4318/status`. Wait for `listener_ready`. Keep the terminal open. Stop with Ctrl+C. The admin panel can review history without starting this service. Running `node server.js` alone skips the status endpoint.

The service observes new `incoming_calls` documents after startup. Old events are ignored. A fresh event marked as a test returns `test_received` without requesting a location. For a regular event the listener normalizes the caller number, defaults ten domestic digits to India and requires a unique valid Citizen profile. Numbers are self-reported. Duplicate or ambiguous matches do not trigger a broadcast.

A transaction creates a pending `SEND_LOCATION` request in `app_triggers` using a stable ID based on the call document path. A consenting Citizen with automatic sharing active can complete the request. The dispatch service checks the matching upload and request before presenting the pickup. See [operations](../EmergencyLogMonitor_Web/README.md).

## Test locally

Run the listener emulator command in [the Firebase guide](../firebase/README.md). The test checks the emulator address before initializing the database. Use the isolated dispatch tests for synthetic trips.
