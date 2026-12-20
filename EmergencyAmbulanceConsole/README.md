# ERS Drive

## Connect over Wi-Fi or mobile data

1. Install ERS-Drive-v5.apk over v4. No USB cable or debugging is needed.
2. Open [ERS Admin](https://ers-v2.vercel.app/) and confirm service health.
3. In **Fleet** choose **Pair driver device**, enter an unused unit ID, then enter the 12-character code in ERS Drive within five minutes. The token stays in that app's WebView storage. Revoke the unit from Fleet if the device is lost.
4. The app starts location sharing only after you choose **Go online** or **Resume location sharing** and grant location access. Position updates require the screen to remain open. Use **Go offline** to end availability. Never rely on this test deployment for emergency response.

## Build and verify

Install Node 24, JDK 21, Android SDK 36.1 and dependencies with `npm ci` in both ../EmergencyLogMonitor_Web and ../EmergencyBackend. Run `.\gradlew.bat :app:assembleDebug`, then `.\tests\Check-PackagedMaps.ps1`. The check compares the bundled interface, Leaflet and regional map data in the debug APK to the source. AAPT can decompress .json.gz entries into .json assets. The Android loader accepts both names. See [map data](../EmergencyLogMonitor_Web/MAPS.md) for coverage and licensing.

Drive v5 keeps the interface and streets on the device. It contacts https://ers-v2-dispatch.onrender.com over HTTPS for pairing and driver actions.

## On a shift

Driver fixes are sent every 15 seconds while visible. Dispatch expires stale positions after 60 seconds. The client polls every four seconds. Once accepted, the pickup appears on a local Hyderabad street map. The dotted line indicates straight-line distance. Opening Google Maps hands the destination to the external maps app and may suspend foreground updates. Return to ERS Drive to update trip status. Completing a trip leaves the unit available until Go offline is selected.

## Verification

Run node tests/driver.cjs with Node 24 and the EmergencyBackend Playwright dependency and Chromium installed. This exercises the bundled interface against the real dispatch module on isolated ports 24319 and 24320 with in-memory storage and synthetic browser coordinates. It neither uses production dispatch nor requests device GPS. This is a debug client only. The release variant is disabled.
