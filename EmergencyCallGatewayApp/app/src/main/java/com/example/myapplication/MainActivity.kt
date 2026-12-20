package com.example.myapplication

import android.app.role.RoleManager
import android.content.Context
import android.os.Bundle
import android.text.InputType
import android.widget.Button
import org.json.JSONObject
import java.util.UUID
import androidx.activity.result.contract.ActivityResultContracts
import androidx.work.WorkInfo
import androidx.work.WorkManager
import org.ers.shared.ErsActivity
import org.ers.shared.ErsClient
import org.ers.shared.ErsConfig

internal fun config() = ErsConfig(BuildConfig.ERS_PROJECT, BuildConfig.ERS_API_URL,
    BuildConfig.ERS_FIREBASE_APP_ID, BuildConfig.ERS_FIREBASE_API_KEY, BuildConfig.ERS_AUTH_HOST,
    BuildConfig.ERS_TEST_BUILD)

internal fun preferences(context: Context) = context.getSharedPreferences("gateway", Context.MODE_PRIVATE)
internal fun queueTag(uid: String) = "gateway-delivery-$uid"

class MainActivity : ErsActivity() {
    private val cloud by lazy { CloudDesk(this) }
    private val roleManager by lazy { getSystemService(RoleManager::class.java) }
    private val roleDialog = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (it.resultCode == RESULT_OK && roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
            client.auth.currentUser?.uid?.let { uid -> preferences(this).edit().putString("operator", uid).apply() }
        }
        desk()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (BuildConfig.BUILD_TYPE == "cloud") {
            cloud.connect()
            return
        }
        try { client = ErsClient(this, config()) }
        catch (_: Exception) {
            screen("ERS Call Gateway", "This installation has no approved ERS configuration.")
            return
        }
        if (client.auth.currentUser == null) login() else authorize()
    }

    private fun login() {
        screen("ERS Call Gateway", "Sign in on a dedicated and authorized gateway phone.")
        val email = field("Work email", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val password = field("Password", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        button("Sign in") {
            busy = true
            client.auth.signInWithEmailAndPassword(email.text.toString().trim(), password.text.toString())
                .addOnCompleteListener(this) {
                    busy = false
                    password.text.clear()
                    if (it.isSuccessful) authorize()
                    else status.text = "Sign in failed. Check the account and password."
                }
        }
    }

    private fun authorize() {
        screen("ERS Call Gateway", "Checking gateway authorization…")
        job({ client.call("/me") }, {
            if (it.optString("role") == "gateway") desk()
            else {
                signOut()
                status.text = "This account is not authorized for the gateway."
            }
        }, {
            button("Retry") { authorize() }
            button("Sign out") { signOut() }
        })
    }

    private fun desk() {
        val uid = client.auth.currentUser?.uid ?: return login()
        setContentView(R.layout.activity_main)
        content = findViewById(R.id.gatewayRoot)
        status = findViewById(R.id.tvStatus)
        status.accessibilityLiveRegion = android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE
        val start = findViewById<Button>(R.id.btnStart)
        val stop = findViewById<Button>(R.id.btnStop)
        val worker = WorkManager.getInstance(this)
        val supported = roleManager.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)
        val ready = supported && roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
        val recording = ready && preferences(this).getString("operator", null) == uid
        status.text = if (recording) "Status: Running" else "Status: Stopped"
        start.isEnabled = supported && !recording
        stop.isEnabled = recording
        if (!supported) status.text = "Call screening is unavailable on this phone."
        start.setOnClickListener {
            if (!ready) {
                roleDialog.launch(roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING))
            } else {
                preferences(this).edit().putString("operator", uid).apply()
                desk()
            }
        }
        stop.setOnClickListener {
            preferences(this).edit().remove("operator").apply()
            worker.cancelAllWorkByTag(queueTag(uid))
            desk()
        }
        if (BuildConfig.ERS_TEST_BUILD) {
            var eventId = UUID.randomUUID().toString()
            button("Send test call event") {
                val event = JSONObject().put("eventId", eventId)
                    .put("occurredAt", System.currentTimeMillis()).put("phone", "+14155550192")
                job({ client.call("/gateway/calls", "POST", event, uid) }, { result ->
                    status.text = "Test incident received: " + result.getString("id").take(12)
                    eventId = UUID.randomUUID().toString()
                })
            }
        }
        button("Sign out") { signOut() }
    }

    private fun signOut() {
        val uid = client.auth.currentUser?.uid
        preferences(this).edit().remove("operator").apply()
        if (uid != null) WorkManager.getInstance(this).cancelAllWorkByTag(queueTag(uid))
        client.auth.signOut()
        login()
    }
}
