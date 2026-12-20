# ERS Driver

## Connect to this laptop

1. Open **Open ERS Admin.cmd** in EmergencyLogMonitor_Web. The regular panel reads existing records from Firebase. Reviewing history never offers a pickup.
2. Install **ERS-Driver-v3.apk** on the intended Android device. It updates the old Driver Test package `org.ers.driver.test` if the signing key matches. Leave other ERS apps in place.
3. After authorizing USB debugging on that phone, run **Connect Driver Phone.cmd**. It checks the package and maps only the driver service on 4320. Repeat after disconnecting. An existing conflicting port mapping is left untouched.
4. In **Fleet** choose **Pair driver device**, enter an unused unit ID, then enter the 12-character code in ERS Driver within five minutes. The token stays in that app's WebView storage. Revoke the unit from Fleet if the device is lost.
5. The app starts location sharing only after you choose **Go online** or **Resume location sharing** and grant location access. Position updates require the screen to remain open. Use **Go offline** to end availability. Never rely on this local debug setup for emergency response.

Build and use **app-practice.apk** for a fictional test with no device GPS. It pairs with the separate practice panel only.

## Recommended full test

Start ERS Practice.cmd in EmergencyLogMonitor_Web. Use the browser driver at http://127.0.0.1:16320 or build the separate Android client with .\gradlew.bat :app:assemblePractice. ERS Driver Practice has package org.ers.driver.practice and does not request location permissions. On an authorized phone use Connect Practice Phone.cmd after installation. It maps tcp:16320 to the same laptop port. Follow the complete practice run in the operations README. No other local service is needed.

## Build and verify

Install Node 24, JDK 21, Android SDK 36.1 and dependencies with `npm ci` in both ../EmergencyLogMonitor_Web and ../EmergencyBackend. Run `.\gradlew.bat :app:assemblePractice :app:assembleDebug`, then `.\tests\Check-PackagedMaps.ps1`. The check compares the bundled interface, Leaflet and regional map data in each APK to the source. AAPT can decompress .json.gz entries into .json assets. The Android loader accepts both names. See [map data](../EmergencyLogMonitor_Web/MAPS.md) for coverage and licensing.

The local debug client uses the dispatch service at http://127.0.0.1:4320 via adb reverse. Only POST /pair and POST /driver need a connection to the laptop. The HTML, scripts, styles and street data are local assets.

## Run the test client

1. Use the dispatch admin service from EmergencyLogMonitor_Web. The local operations service provides the driver API on 4320. Its separate --test mode provides the driver API on 14320.
2. Build with JDK 21, Android SDK 36.1 and .\gradlew.bat :app:assembleDebug. Install app/build/outputs/apk/debug/app-debug.apk on the intended Android 8+ test device.
3. For the isolated test service run node simulation-adapter.cjs from EmergencyAmbulanceConsole and keep it running. Use adb -s SERIAL reverse tcp:4320 tcp:14321. The adapter validates the APK origin and forwards only driver and pairing requests to the simulation on 14320. Direct forwarding to 14320 fails the server host check. Use tcp:4320 on both ends only for the normal local service. Recreate the mapping after disconnecting.
4. Pair a unit from the corresponding admin panel. Disconnecting locally only removes the saved credential.
5. Driver fixes are sent every 15 seconds while visible. Dispatch expires stale positions after 60 seconds. The client polls every four seconds. Once accepted, the pickup appears on a local Hyderabad street map. The dotted line indicates straight-line distance. Opening Google Maps hands the destination to the external maps app and may suspend foreground updates. Return to ERS Driver to update trip status. Completing a trip leaves the unit available until Go offline is selected.

## Verification

Run node tests/driver.cjs with Node 24 and the EmergencyBackend Playwright dependency and Chromium installed. This exercises the bundled interface against the real dispatch module on isolated ports 24319 and 24320 with in-memory storage and synthetic browser coordinates. It neither uses production dispatch nor requests device GPS. This is a debug client only. The release variant is disabled.
