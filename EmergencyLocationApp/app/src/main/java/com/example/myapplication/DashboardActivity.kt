package com.example.myapplication

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.firebase.firestore.FirebaseFirestore
import java.text.SimpleDateFormat
import java.util.*

class DashboardActivity : AppCompatActivity() {

    private lateinit var prefs: PrefsHelper
    private var listener: com.google.firebase.firestore.ListenerRegistration? = null
    private var gpsTest: GPSHelper? = null
    private val db = FirebaseFirestore.getInstance()

    private lateinit var tvName: TextView
    private lateinit var tvPhone: TextView
    private lateinit var tvDeviceId: TextView
    private lateinit var tvGpsStatus: TextView
    private lateinit var tvFirebaseStatus: TextView
    private lateinit var tvSharingStatus: TextView
    private lateinit var tvLastLoc: TextView
    private lateinit var tvLastTime: TextView
    private lateinit var tvDebugLog: TextView

    private val debugEvents = LinkedList<String>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_dashboard)

        prefs = PrefsHelper(this)

        tvName = findViewById(R.id.tvProfileName)
        tvPhone = findViewById(R.id.tvProfilePhone)
        tvDeviceId = findViewById(R.id.tvDeviceId)
        tvGpsStatus = findViewById(R.id.tvGpsStatus)
        tvFirebaseStatus = findViewById(R.id.tvFirebaseStatus)
        tvSharingStatus = findViewById(R.id.tvSharingStatus)
        tvLastLoc = findViewById(R.id.tvLastLoc)
        tvLastTime = findViewById(R.id.tvLastTime)
        tvDebugLog = findViewById(R.id.tvDebugLog)

        if (!prefs.hasSession()) {
            returnToRegistration()
            return
        }
        findViewById<MaterialButton>(R.id.btnLogout).setOnClickListener {
            androidx.appcompat.app.AlertDialog.Builder(this)
                .setTitle("Log out?")
                .setMessage("This stops sharing on this phone. Registering again creates a new anonymous profile.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Log out") { _, _ ->
                    listener?.remove()
                    gpsTest?.stopUpdates()
                    LocationService.status.value = ""
                    stopService(Intent(this, LocationService::class.java))
                    prefs.logout()
                    returnToRegistration()
                }.show()
        }
        setupStaticData()
        val toggle = findViewById<MaterialButton>(R.id.btnAuto)
        val local = com.google.firebase.FirebaseApp.getInstance().options.projectId == "demo-ers-no-otp"
        toggle.isEnabled = !local
        findViewById<MaterialButton>(R.id.btnTestCombined).isEnabled = !local
        LocationService.automatic.observe(this) { enabled ->
            toggle.text = if (enabled) "Stop automatic sharing" else "Enable automatic sharing"
            tvSharingStatus.text = if (enabled) "Automatic sharing: ON" else "Automatic sharing: OFF"
        }
        LocationService.status.observe(this) { if (it.isNotEmpty()) addDebugLog(it) }
        toggle.setOnClickListener {
            if (LocationService.automatic.value == true) {
                stopService(Intent(this, LocationService::class.java))
                addDebugLog("Automatic sharing stopped")
            } else {
                androidx.appcompat.app.AlertDialog.Builder(this)
                    .setTitle("Enable automatic location sharing?")
                    .setMessage("Each new ERS server request for this device can send one current location to the ERS Firebase project, even when this screen is closed. Caller numbers are not verified. Keep your registration number correct. Stop anytime here or in the notification.")
                    .setPositiveButton("Enable") { _, _ -> withPermission(LocationService.AUTO) }
                    .setNegativeButton("Cancel", null).show()
            }
        }

        findViewById<MaterialButton>(R.id.btnTestGpsOnly).setOnClickListener {
            withPermission("gps")
        }

        findViewById<MaterialButton>(R.id.btnTestFirestore).setOnClickListener {
            runFirestoreOnlyTest()
        }

        findViewById<MaterialButton>(R.id.btnTestCombined).setOnClickListener {
            withPermission(LocationService.SEND)
        }

        findViewById<MaterialButton>(R.id.btnRefresh).setOnClickListener {
            refreshStatus()
        }

        findViewById<MaterialButton>(R.id.btnCopyToken).setOnClickListener {
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val clip = ClipData.newPlainText("Device Token", prefs.getDeviceToken())
            clipboard.setPrimaryClip(clip)
            Toast.makeText(this, "Token Copied", Toast.LENGTH_SHORT).show()
        }

        listenToUserUpdates()
        addDebugLog("System Ready")
    }

    private fun returnToRegistration() {
        startActivity(Intent(this, RegistrationActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        })
        finish()
    }

    override fun onDestroy() {
        listener?.remove()
        gpsTest?.stopUpdates()
        super.onDestroy()
    }

    private fun addDebugLog(message: String) {
        val time = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
        val entry = "[$time] $message"
        debugEvents.addFirst(entry)
        if (debugEvents.size > 20) debugEvents.removeLast()

        val logText = debugEvents.joinToString("\n")
        runOnUiThread {
            tvDebugLog.text = logText
        }
    }

    private fun runGpsOnlyTest() {
        addDebugLog("TEST 2: GET GPS TEST")
        gpsTest?.stopUpdates()
        val gpsHelper = GPSHelper(this)
        gpsTest = gpsHelper

        gpsHelper.requestSingleAccurateLocation(
            onLocationReceived = { location ->
                addDebugLog("GPS SUCCESS: Lat=%.4f, Acc=%.1fm".format(location.latitude, location.accuracy))
                gpsHelper.stopUpdates()
            },
            onError = { error ->
                addDebugLog("GPS FAILED: $error")
            }
        )
    }

    private fun runFirestoreOnlyTest() {
        addLog("TEST 1: SEND FIRESTORE TEST")
        db.collection("users").document(prefs.getUserId()).collection("diagnostics")
            .add(mapOf("timestamp" to com.google.firebase.firestore.FieldValue.serverTimestamp()))
            .addOnSuccessListener { addLog("UPLOAD SUCCESS: Firestore test") }
            .addOnFailureListener { addLog("UPLOAD FAILED: ${it.message}") }
    }

    private var requestedAction: String? = null
    private val permission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        val action = requestedAction ?: return@registerForActivityResult
        requestedAction = null
        if (permitted(action)) runAction(action)
        else addDebugLog("Allow location access and, for automatic sharing, notifications.")
    }

    private fun permitted(action: String): Boolean {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED &&
            (action != LocationService.AUTO || getSystemService(android.app.NotificationManager::class.java).areNotificationsEnabled())
    }

    private fun withPermission(action: String) {
        if (permitted(action)) { runAction(action); return }
        requestedAction = action
        val list = mutableListOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)
        if (action == LocationService.AUTO && Build.VERSION.SDK_INT >= 33) list.add(Manifest.permission.POST_NOTIFICATIONS)
        permission.launch(list.toTypedArray())
    }

    private fun runAction(action: String) {
        if (!prefs.hasSession()) return
        if (action == "gps") { runGpsOnlyTest(); return }
        try {
            androidx.core.content.ContextCompat.startForegroundService(this,
                Intent(this, LocationService::class.java).setAction(action))
        } catch (_: RuntimeException) {
            addDebugLog("Unable to start sharing. Check permissions and retry.")
        }
    }

    private fun addLog(msg: String) = addDebugLog(msg)

    private fun setupStaticData() {
        tvName.text = "Name: ${prefs.getUserName()}"
        tvPhone.text = "Phone: ${prefs.getUserPhone()}"
        tvDeviceId.text = "Token: ${prefs.getDeviceToken()}"
    }

    private fun listenToUserUpdates() {
        val userId = prefs.getUserId()
        if (userId.isEmpty()) return

        listener?.remove()
        listener = db.collection("users").document(userId)
            .addSnapshotListener(com.google.firebase.firestore.MetadataChanges.INCLUDE) { snapshot, e ->
                if (e != null) {
                    tvFirebaseStatus.text = "Firebase: Error"
                    return@addSnapshotListener
                }

                if (snapshot != null && !snapshot.exists() && !snapshot.metadata.isFromCache) tvFirebaseStatus.text = "Profile missing. Log out and register again."
                if (snapshot != null && snapshot.exists()) {
                    tvFirebaseStatus.text = if (snapshot.metadata.isFromCache) "Firebase: Cached" else "Firebase: Connected"

                    val lastLoc = snapshot.get("last_location") as? Map<*, *>
                    if (lastLoc != null) {
                        val lat = (lastLoc["lat"] as? Number)?.toDouble() ?: 0.0
                        val lng = (lastLoc["lng"] as? Number)?.toDouble() ?: 0.0
                        val acc = (lastLoc["accuracy"] as? Number)?.toFloat() ?: 0.0f
                        val time = lastLoc["time"] as? com.google.firebase.Timestamp

                        tvLastLoc.text = "Lat: %.6f\nLng: %.6f\nAcc: %.1f m".format(lat, lng, acc)

                        time?.let {
                            val sdf = SimpleDateFormat("HH:mm:ss dd/MM", Locale.getDefault())
                            tvLastTime.text = "Time: ${sdf.format(it.toDate())}"
                        }
                    }
                }
            }
    }

    private fun refreshStatus() {
        addDebugLog("Refreshing status...")
        listenToUserUpdates()
    }
}
