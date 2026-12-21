package com.example.myapplication

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.lifecycle.MutableLiveData
import com.google.android.gms.location.*
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.firebase.firestore.*

class LocationService : Service() {
    companion object {
        val automatic = MutableLiveData(false)
        val status = MutableLiveData<String>()
        const val AUTO = "ers.AUTO"
        const val SEND = "ers.SEND"
        private const val STOP = "ers.STOP"
        private const val CHANNEL = "ers_sharing"
    }

    private val db by lazy { FirebaseFirestore.getInstance() }
    private val prefs by lazy { PrefsHelper(this) }
    private var listener: ListenerRegistration? = null
    private var cancel: CancellationTokenSource? = null
    private lateinit var requests: RequestQueue
    @Volatile private var closing = false
    private var busy = false
    private val scheduler = android.os.Handler(android.os.Looper.getMainLooper())

    private fun notification(message: String): Notification {
        val stop = PendingIntent.getService(this, 1, Intent(this, LocationService::class.java).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("ERS Care • Location sharing")
            .setContentText(message).setOngoing(true)
            .addAction(android.R.drawable.ic_delete, "Stop sharing", stop).build()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action
        if (action == STOP || closing || !prefs.hasSession() ||
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            close()
            return START_NOT_STICKY
        }
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "ERS location sharing", NotificationManager.IMPORTANCE_DEFAULT))
        }
        try {
            startForeground(1, notification("Preparing location sharing"))
        } catch (_: SecurityException) {
            status.value = "Location permission required"
            close()
            return START_NOT_STICKY
        }
        when (action) {
            AUTO -> if (listener == null) {
                requests = RequestQueue(System.currentTimeMillis())
                automatic.value = true
                status.value = "Connecting to ERS requests"
                listen()
            }
            SEND -> acquire(null)
            else -> close()
        }
        return START_NOT_STICKY
    }

    private fun listen() {
        listener = db.collection("app_triggers")
            .whereEqualTo("device_token", prefs.getUserId())
            .whereEqualTo("action", "SEND_LOCATION")
            .whereEqualTo("status", "pending")
            .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                if (closing) return@addSnapshotListener
                if (error != null || snapshot == null || !prefs.hasSession()) {
                    status.value = "Automatic sharing stopped: request listener unavailable"
                    close()
                    return@addSnapshotListener
                }
                if (snapshot.metadata.isFromCache || snapshot.metadata.hasPendingWrites()) {
                    if (snapshot.metadata.isFromCache) requests.replace(emptyMap())
                    status.value = "Waiting for a server connection"
                    return@addSnapshotListener
                }
                requests.replace(snapshot.documents.associate { doc ->
                    doc.id to (doc.getTimestamp("timestamp")?.toDate()?.time ?: 0L)
                })
                if (!busy) {
                    waiting()
                    drain()
                }
            }
    }

    private fun drain() {
        if (closing || busy || listener == null || !prefs.hasSession()) return
        requests.take(System.currentTimeMillis())?.let { acquire(it) }
    }

    private fun waiting() {
        startForeground(1, notification("Automatic sharing on • Waiting for ERS requests"))
        status.value = "Listening for ERS requests"
    }

    @SuppressLint("MissingPermission")
    private fun acquire(trigger: String?) {
        if (busy || closing) return
        busy = true
        val uid = prefs.getUserId()
        val source = CancellationTokenSource()
        cancel = source
        status.value = "Getting current location"
        startForeground(1, notification(if (trigger == null) "Sending one location" else "Responding to an ERS request"))
        val request = CurrentLocationRequest.Builder().setPriority(Priority.PRIORITY_HIGH_ACCURACY)
            .setMaxUpdateAgeMillis(0).setDurationMillis(25000).build()
        try {
            LocationServices.getFusedLocationProviderClient(this).getCurrentLocation(request, source.token)
                .addOnCompleteListener { task ->
                    if (closing) return@addOnCompleteListener
                    val fix = if (task.isSuccessful) task.result else null
                    if (fix == null || !fix.hasAccuracy() || SystemClock.elapsedRealtimeNanos() - fix.elapsedRealtimeNanos > 30000000000L) {
                        if (trigger != null && requests.retryGps(trigger, System.currentTimeMillis())) {
                            scheduler.postDelayed({ drain() }, 3100L)
                        }
                        finishRequest("GPS unavailable. Turn on location and retry.")
                        return@addOnCompleteListener
                    }
                    if (!prefs.hasSession() || prefs.getUserId() != uid) { close(); return@addOnCompleteListener }
                    status.value = "Saving private location"
                    FirestoreHelper.uploadLocation(uid, fix.latitude, fix.longitude, fix.accuracy, trigger,
                        { !closing && prefs.hasSession() && prefs.getUserId() == uid },
                        { finishRequest("Location saved to private Firebase storage") },
                        { finishRequest("Location upload failed: " + ((it as? FirebaseFirestoreException)?.code ?: "request cancelled")) })
                }
        } catch (_: SecurityException) {
            finishRequest("Location permission required")
        }
    }

    private fun finishRequest(message: String) {
        if (closing) return
        busy = false
        if (listener == null) close() else waiting()
        status.value = message
        drain()
    }

    private fun close() {
        closing = true
        scheduler.removeCallbacksAndMessages(null)
        listener?.remove()
        listener = null
        cancel?.cancel()
        automatic.value = false
        stopSelf()
    }

    override fun onDestroy() {
        close()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
