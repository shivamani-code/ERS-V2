# ERS Care

Android user app, version code 6. Open EmergencyLocationApp in Android Studio. Use JDK 21 and Android SDK 36.1. Run the commands below from this directory on Windows.

## Cloud build

Place the Firebase Android client configuration for com.example.myapplication.classic in app/src/cloud/google-services.json. Keep this file local. No service account key is required in the Android app.

~~~powershell
.\gradlew.bat :app:assembleCloud
~~~

The cloud build is debug-signed and uses the package com.example.myapplication.classic.

Cloud registration uses anonymous Firebase Authentication and a Firestore profile. Phone numbers are self-reported. The user can manually share a position or enable automatic sharing for fresh requests through the foreground service. Automatic sharing requires a matching backend, Firestore access rules and device permissions. Use the dashboard or notification to stop it.

Building the app does not deploy Firestore rules, start the backend or install an APK. Keep signing files and ad hoc build outputs out of Git. Verified APKs are in the repository apks folder.

## Automatic sharing checks

The listener queues eligible requests during a fix and retries one failed GPS fix within the same active session. Requests from before opt-in are excluded. Check for the persistent sharing notification after updating or closing the app.

Run these offline tests from this directory with JDK 21. They use synthetic timestamps and no device location.

~~~powershell
javac -d build/test-queue app/src/main/java/com/example/myapplication/RequestQueue.java tests/RequestQueueTest.java
java -ea -cp build/test-queue com.example.myapplication.RequestQueueTest
~~~