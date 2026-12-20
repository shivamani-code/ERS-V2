# Firebase setup

The cloud builds use project `emergency-response-11a1c`, the default Firestore database and Firebase Anonymous Authentication. The source includes [the rules](firestore.rules) and [index definitions](firestore.indexes.json). The project used default single-field indexing and no custom composite indexes when checked. Anonymous sign-in is required by both clients. Verify the provider in the Firebase console before a cloud test.

## Android client files

The packaged APKs already contain their Android client settings. For a rebuild download the matching Android **google-services.json** files from Firebase project settings to private locations outside the checkout. Select the clients by package name, including the suffixes.

| Package | Ignored output relative to the repository |
| --- | --- |
| `com.example.myapplication.classic` | EmergencyLocationApp/app/src/cloud/google-services.json |
| `com.example.myapplication2.startupcheck` | EmergencyCallGatewayApp/app/src/cloud/res/values/firebase.xml |

Run from the repository root. Replace the example paths with your downloads. The helper validates both clients and refuses to replace existing files.

```powershell
.\firebase\Configure-Android.ps1 -CitizenJson C:\private\citizen.json -GatewayJson C:\private\gateway.json
```

Keep server credentials off phones. The Android client files identify the Firebase apps. Access is controlled by Authentication, Firestore rules and server permissions. Review Android API key restrictions and certificate fingerprints when changing signing keys.

## Backend credentials

Set `GOOGLE_APPLICATION_CREDENTIALS` in the process environment to a protected Application Default Credentials file outside the checkout. Both Windows services also look for the existing ERS profile under `%LOCALAPPDATA%\ERS-demo-runtime\cloud\auth\application_default_credentials.json`. Start them from a shell that inherits the intended settings. Do not set an emulator host for cloud operation.

Use an authorized identity with access appropriate to each service. Operations reads records. The listener also creates requests and updates call outcomes. The Admin SDK uses IAM, independently of the mobile client rules. No credentials, identities or Firestore document exports are bundled.

## Gateway approval

The Gateway signs in anonymously and displays a device ID while awaiting approval. An authorized administrator must verify the device and its exact UID independently before setting the boolean `enabled` to true in `gateway_devices/{uid}`. To revoke access set it to false. Never approve an unknown device. A new installation may produce a new UID.

## Firestore records

| Path | Purpose |
| --- | --- |
| `users/{uid}` | Citizen profile, self-reported phone and last location |
| `users/{uid}/diagnostics/{id}` | Owner registration checks |
| `users/{uid}/private_locations/{id}` | Consented location upload with optional trigger ID |
| `gateway_devices/{uid}` | Administrator-managed approval |
| `incoming_calls/{uid}_{eventId}` | Fresh Gateway event and server processing outcome |
| `app_triggers/{id}` | Scoped pending request and completion |
| `locations`, `connection_tests` | Legacy history read by operations |

Dispatch stores pairing and trip state in local SQLite. A marked Gateway test event cannot initiate a pickup. The admin panel limits loaded history. See [operations](../EmergencyLogMonitor_Web/README.md) for retention, limits and practice mode.

## Emulator checks

Install Node.js 24, the Firebase CLI and JDK 21. Install the backend dependencies first. From the repository root run each suite separately using the indicated demo project.

```powershell
Push-Location firebase
firebase emulators:exec --config firebase.json --project demo-ers-private --only auth,firestore "node test-gateway.cjs"
firebase emulators:exec --config firebase.listener.json --project demo-ers-private --only firestore "node ../EmergencyBackend/server.test.js"
Pop-Location
Push-Location EmergencyLocationApp\emulator
firebase emulators:exec --config firebase.no-otp.json --project demo-ers-no-otp --only auth,firestore "node test-no-otp.cjs"
Pop-Location
```

Both Firestore configurations in this folder load the same rules on different emulator ports. The Citizen-only emulator has separate local rules. No default cloud deployment target is configured. Review any future deployment against the current project before changing rules or indexes.
