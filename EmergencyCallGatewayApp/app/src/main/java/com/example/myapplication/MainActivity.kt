package com.example.myapplication

import android.content.Context
import android.os.Bundle
import android.view.WindowManager
import androidx.appcompat.app.AppCompatActivity

internal fun preferences(context: Context) = context.getSharedPreferences("gateway", Context.MODE_PRIVATE)
internal fun queueTag(uid: String) = "gateway-delivery-$uid"

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        CloudDesk(this).connect()
    }
}
