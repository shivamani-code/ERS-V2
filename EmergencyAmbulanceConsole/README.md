# ERS Driver

## Connect to this laptop

1. Open **Open ERS Admin.cmd** in EmergencyLogMonitor_Web. The regular panel reads existing records from Firebase. Reviewing history never offers a pickup.
2. Install **ERS-Driver-v3.apk** on the intended Android device. It updates the old Driver Test package `org.ers.driver.test` if the signing key matches. Leave other ERS apps in place.
3. After authorizing USB debugging on that phone, run **Connect Driver Phone.cmd**. It checks the package and maps only the driver service on 4320. Repeat after disconnecting. An existing conflicting port mapping is left untouched.
4. In **Fleet** choose **Pair driver device**, enter an unused unit ID, then enter the 12-character code in ERS Driver within five minutes. The token stays in that app's WebView storage. Revoke the unit from Fleet if the device is lost.
5. The app starts location sharing only after you choose **Go online** or **Resume location sharing** and grant location access. Position updates require the screen to remain open. Use **Go offline** to end availability. Never rely on this local debug setup for emergency response.

## Build and verify

Install Node 24, JDK 21, Android SDK 36.1 and dependencies with `npm ci` in both ../EmergencyLogMonitor_Web and ../EmergencyBackend. Run `.\gradlew.bat :app:assembleDebug`, then `.\tests\Check-PackagedMaps.ps1`. The check compares the bundled interface, Leaflet and regional map data in the debug APK to the source. AAPT can decompress .json.gz entries into .json assets. The Android loader accepts both names. See [map data](../EmergencyLogMonitor_Web/MAPS.md) for coverage and licensing.

The local debug client uses the dispatch service at http://127.0.0.1:4320 via adb reverse. Only POST /pair and POST /driver need a connection to the laptop. The HTML, scripts, styles and street data are local assets.

## On a shift

Driver fixes are sent every 15 seconds while visible. Dispatch expires stale positions after 60 seconds. The client polls every four seconds. Once accepted, the pickup appears on a local Hyderabad street map. The dotted line indicates straight-line distance. Opening Google Maps hands the destination to the external maps app and may suspend foreground updates. Return to ERS Driver to update trip status. Completing a trip leaves the unit available until Go offline is selected.

## Verification

Run node tests/driver.cjs with Node 24 and the EmergencyBackend Playwright dependency and Chromium installed. This exercises the bundled interface against the real dispatch module on isolated ports 24319 and 24320 with in-memory storage and synthetic browser coordinates. It neither uses production dispatch nor requests device GPS. This is a debug client only. The release variant is disabled.
