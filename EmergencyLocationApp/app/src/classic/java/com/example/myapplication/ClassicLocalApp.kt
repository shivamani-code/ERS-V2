package com.example.myapplication

import android.app.Application
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore

class ClassicLocalApp : Application() {
    override fun onCreate() {
        super.onCreate()
        check(FirebaseApp.getInstance().options.projectId == "demo-ers-no-otp")
        FirebaseAuth.getInstance().useEmulator("127.0.0.1", 9299)
        FirebaseFirestore.getInstance().useEmulator("127.0.0.1", 8281)
    }
}
