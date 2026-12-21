# ERS Relay

The supplied v7 cloud APK uses Firebase email/password authentication and Firestore directly. It requires Android 10 or newer and a device that supports the Android call screening role.

1. Open the app on an authorized dedicated Gateway phone. Sign in with your individual Gateway email and password.
2. An administrator must authorize the account as described in [Gateway approval](../firebase/README.md). Sign out before transferring a phone.
3. To test delivery on an authorized project, **Send test call event** writes a marked event. The listener records it without requesting Citizen GPS. Use the emulator tests for a completely local check.
4. Only start monitoring with explicit permission for that phone and line. Android controls the role and optional contact permission. Calls without a visible number cannot be matched. Stop monitoring when finished.

Build from this folder with `./gradlew :app:assembleCloud` or `.\gradlew.bat :app:assembleCloud` after configuring Firebase.
