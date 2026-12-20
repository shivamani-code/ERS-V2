# ERS V2

Emergency Response System for a supervised pilot. The three Android clients work with a Firebase call listener, an ambulance dispatch service and one admin panel. Start with **Practice** to try a complete trip using fictional records.

## Android downloads

| Signed debug APK | Android | Package | Role |
| --- | --- | --- | --- |
| [Citizen Classic v4](https://github.com/shivamani-code/ERS-V2/raw/refs/heads/main/apks/ERS-Citizen-Classic-v4-Cloud.apk) | 7+ | `com.example.myapplication.classic` | Register, share manually or opt in to automatic location requests |
| [Gateway v5](https://github.com/shivamani-code/ERS-V2/raw/refs/heads/main/apks/ERS-Gateway-v5-Cloud.apk) | 10+ | `com.example.myapplication2.startupcheck` | Send incoming call events from an approved phone |
| [Driver v3](https://github.com/shivamani-code/ERS-V2/raw/refs/heads/main/apks/ERS-Driver-v3.apk) | 8+ | `org.ers.driver.test` | Pair, go online, review offers, navigate, arrive and complete |

[APK folder](apks/) · [SHA-256 checksums](apks/SHA256SUMS.txt)

These are the saved development builds. Citizen and Gateway point to an existing Firebase project. Driver uses the local dispatch service through an authorized USB connection. Android requires the same signing certificate for in-place updates. Keep existing app data and resolve any certificate mismatch before updating.

## Try a trip locally

Use Windows and Node.js 24 with npm. Run these commands in PowerShell at the repository root.

```powershell
npm.cmd ci --prefix EmergencyBackend
npm.cmd ci --prefix EmergencyLogMonitor_Web
& '.\EmergencyLogMonitor_Web\Start ERS Practice.cmd'
```

1. In **Fleet**, pair a fictional unit such as AMB-01. Open the browser driver and connect it with the temporary code.
2. Select a practice station, then **Use practice position**. Keep both views open.
3. In **Overview**, register a practice citizen, simulate a call and share the test location.
4. Offer the pickup to the nearest unit. Accept in the driver view, mark arrival and complete the trip. Inspect **Records → Activity**.

Practice uses separate local storage and ports 16319 and 16320. It requires no Firebase login, real call, phone or GPS. The supplied Driver APK connects to the regular service. For practice on a phone, build the separate practice variant described in the [Driver guide](EmergencyAmbulanceConsole/).

## How the parts connect

```mermaid
flowchart LR
    C[Citizen] -->|Profile and consented fix| F[(Firestore)]
    G[Approved Gateway] -->|Incoming event| F
    F -->|Fresh call| E[Emergency backend]
    E -->|Matched request| F
    F -->|Pending request| C
    F -->|Linked records| D[Dispatch backend]
    E -->|Listener health| D
    D <-->|Review and offer| A[Admin panel]
    D <-->|Pairing, availability and trips| R[Driver]
    D <--> S[(Local SQLite)]
```

| Directory | Contents |
| --- | --- |
| [EmergencyLocationApp](EmergencyLocationApp/) | Citizen Android source, cloud and local registration variants |
| [EmergencyCallGatewayApp](EmergencyCallGatewayApp/) · [AndroidShared](AndroidShared/) | Gateway Android source and its shared Kotlin dependency |
| [EmergencyAmbulanceConsole](EmergencyAmbulanceConsole/) | Native Android host, driver UI and tests |
| [EmergencyBackend](EmergencyBackend/) | Firestore listener and status endpoint on 4318 |
| [EmergencyLogMonitor_Web](EmergencyLogMonitor_Web/) | Dispatch service, driver API on 4320 and integrated admin panel on 4319 |
| [firebase](firebase/) | Firestore rules, index declarations, Android configuration helper and isolated tests |

Keep these directories together. The Driver build bundles Leaflet and [252 Hyderabad street tiles](EmergencyLogMonitor_Web/MAPS.md) from the operations directory. Dispatch reads Firestore through the sibling backend's Firebase Admin installation. The panel combines Overview, Dispatch, Fleet, Records and System.

## Connect the regular system

1. Install both sets of npm packages as above. Complete [Firebase setup](firebase/README.md) with authorized credentials. Keep the browser launch URL and local account private.
2. Run **Open ERS Admin.cmd** in EmergencyLogMonitor_Web to start the operations service and view history. **System** shows service health. Opening the panel alone leaves the emergency listener off.
3. Install Driver, authorize USB debugging on the intended device and run **Connect Driver Phone.cmd**. Pair through **Fleet**. The driver chooses when to go online. Keep the app visible and the USB connection active.
4. Register Citizen and approve the intended Gateway as described in their guides. Location sharing and call monitoring require separate opt-in.
5. Only when authorized to process new calls, run `npm.cmd --prefix EmergencyBackend run start:cloud`. This can write real location requests. Wait for `listener_ready` and check the admin panel. Stop the listener with Ctrl+C.

Fresh, uniquely matched calls can request a location. Dispatch requires a fresh, completed, linked upload. The operator confirms an offer. Driver ranking uses straight-line distance. A driver receives pickup coordinates after accepting.

**Operational limits** — Phone numbers are self-reported without OTP. This pilot uses one local operator and foreground driver updates. It has no background push guarantee, road ETA or high availability. Do not rely on it for emergency response.

## Rebuild and verify

Use JDK 21, Android SDK 36.1, Android build tools and the included Gradle wrappers. Configure both Android cloud clients first. For browser tests install the pinned Chromium build. Run the following from the repository root after installing dependencies.

```powershell
.\EmergencyBackend\node_modules\.bin\playwright.cmd install chromium
npm.cmd --prefix EmergencyLogMonitor_Web test
node .\EmergencyAmbulanceConsole\tests\driver.cjs
.\EmergencyLocationApp\gradlew.bat -p EmergencyLocationApp :app:assembleCloud :app:assembleClassic
.\EmergencyCallGatewayApp\gradlew.bat -p EmergencyCallGatewayApp :app:assembleCloud
.\EmergencyAmbulanceConsole\gradlew.bat -p EmergencyAmbulanceConsole :app:assembleDebug :app:assemblePractice
.\EmergencyAmbulanceConsole\tests\Check-PackagedMaps.ps1
.\apks\Verify.ps1
```

The [Firebase guide](firebase/README.md) covers the emulator suites. Local debug signing and build metadata can change APK hashes. Verify the distributed files against the included checksums.

Private signing keys, service credentials, admin URLs, pairing state, user records, coordinates and runtime databases are excluded. The two Firebase APKs carry Android client configuration. The source tree includes a synthetic client for local tests.
