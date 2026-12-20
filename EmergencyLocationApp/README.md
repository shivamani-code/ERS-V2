# ERS Citizen Classic

Android user app, version code 4. Open EmergencyLocationApp in Android Studio. Use JDK 21 and Android SDK 36.1. Run the commands below from this directory on Windows.

## Local registration

Build the classic variant with the included synthetic Firebase client configuration.

~~~powershell
.\gradlew.bat :app:assembleClassic
~~~

The local variant uses the demo-ers-no-otp project. Automatic sharing and location uploads are disabled in this variant. Its local GPS diagnostic still requires device permission.

To check registration rules without a phone, install the Firebase CLI, Node.js and Java. Run the following from the emulator directory.

~~~powershell
firebase emulators:exec --config firebase.no-otp.json --project demo-ers-no-otp --only auth,firestore "node test-no-otp.cjs"
~~~

For interactive registration testing, run the same command with emulators:start in place of emulators:exec and omit the final quoted script. On an authorized test device, forward ports 9299 (Auth) and 8281 (Firestore) to the same local ports with adb reverse. The rules under emulator are for local tests only.

## Cloud build

Place the Firebase Android client configuration for com.example.myapplication.classic in app/src/cloud/google-services.json. Keep this file local. No service account key is required in the Android app.

~~~powershell
.\gradlew.bat :app:assembleCloud
~~~

Both classic and cloud are debug-signed variants with the same Android package name. Use separate devices or profiles to keep their app data separate. The original debug and release variants use com.example.myapplication and require a separate local app/google-services.json for that package.

Cloud registration uses anonymous Firebase Authentication and a Firestore profile. Phone numbers are self-reported. The user can manually share a position or enable automatic sharing for fresh requests through the foreground service. Automatic sharing requires a matching backend, Firestore access rules and device permissions. Use the dashboard or notification to stop it.

Building the app does not deploy Firestore rules, start the backend or install an APK. Keep signing files and ad hoc build outputs out of Git. Verified APKs are in the repository apks folder.
