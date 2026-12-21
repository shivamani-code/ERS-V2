package com.example.myapplication

import android.Manifest
import android.app.role.RoleManager
import android.content.Context
import android.content.pm.PackageManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.work.ListenableWorker.Result
import androidx.work.WorkManager
import com.google.android.gms.tasks.Tasks
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.*

import java.util.concurrent.TimeUnit

class CloudDesk(private val a: MainActivity) : DefaultLifecycleObserver {
    private val role = a.getSystemService(RoleManager::class.java)
    private val prefs = preferences(a)
    private val auth = FirebaseAuth.getInstance()
    private val db = FirebaseFirestore.getInstance()
    private var allowed = false
    private var registration: ListenerRegistration? = null
    private val state get() = a.findViewById<TextView>(R.id.tvStatus)
    private val root get() = a.findViewById<LinearLayout>(R.id.gatewayRoot)
    private val start get() = a.findViewById<Button>(R.id.btnStart)
    private val stop get() = a.findViewById<Button>(R.id.btnStop)
    private val roleResult = a.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (it.resultCode == android.app.Activity.RESULT_OK && held()) activate()
        else report(a, "Call screening role not granted")
        render()
    }
    private val contacts = a.registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        report(a, if (it) "Saved callers included" else "Saved callers excluded")
        render()
    }
    private val changes = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == "delivery" && allowed && !a.isDestroyed) render()
    }
    private fun held() = role.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) && role.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
    private fun hasContacts() = a.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED
    private fun label(value: String) {
        val row = a.layoutInflater.inflate(R.layout.relay_detail, root, false) as TextView
        row.text = value
        root.visibility = android.view.View.VISIBLE
        root.addView(row)
    }
    private fun button(title: String, click: () -> Unit) {
        val action = a.layoutInflater.inflate(R.layout.relay_action, root, false) as Button
        action.text = title
        action.setOnClickListener { click() }
        root.visibility = android.view.View.VISIBLE
        root.addView(action)
    }
    private fun reset(message:String) {
        a.setContentView(R.layout.activity_main)
        state.text = message
        root.visibility = android.view.View.GONE
        start.isEnabled = false
        stop.isEnabled = false
    }
    fun connect() {
        reset("Connecting to ERS Firebase…")
        a.lifecycle.addObserver(this)
        prefs.registerOnSharedPreferenceChangeListener(changes)
        login()
    }
    private fun signOut() {
        allowed = false
        registration?.remove()
        registration = null
        deactivate()
        prefs.edit().remove("delivery").apply()
        auth.signOut()
        login()
    }

    private fun login() {
        val user = auth.currentUser
        if (user != null && !user.isAnonymous) {
            reset("Checking gateway access…")
            checkGateway(user.uid)
            return
        }
        if (user != null) {
            deactivate()
            auth.signOut()
        }
        reset("Sign in to ERS Relay")
        root.removeAllViews()
        root.visibility = android.view.View.VISIBLE
        fun field(title: String, type: Int) = android.widget.EditText(a).apply {
            hint = title
            inputType = android.text.InputType.TYPE_CLASS_TEXT or type
            isSingleLine = true
            isSaveEnabled = false
            setTextColor(android.graphics.Color.parseColor("#12233A"))
            setHintTextColor(android.graphics.Color.parseColor("#536586"))
            root.addView(this)
        }
        val email = field("Work email", android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val password = field("Password", android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD)
        password.transformationMethod = android.text.method.PasswordTransformationMethod.getInstance()
        val submit = a.layoutInflater.inflate(R.layout.relay_action, root, false) as Button
        root.addView(submit)
        submit.text = "Sign in"
        submit.setOnClickListener {
            val address = email.text.toString().trim()
            val secret = password.text.toString()
            if (address.isEmpty() || secret.isEmpty()) {
                state.text = "Enter your email and password"
                return@setOnClickListener
            }
            submit.isEnabled = false
            state.text = "Signing in…"
            password.text.clear()
            auth.signInWithEmailAndPassword(address, secret).addOnCompleteListener(a) { result ->
                if (a.isFinishing || a.isDestroyed) return@addOnCompleteListener
                submit.isEnabled = true
                if (result.isSuccessful) login()
                else state.text = when (result.exception) {
                    is com.google.firebase.FirebaseNetworkException -> "Offline. Check your connection."
                    is com.google.firebase.FirebaseTooManyRequestsException -> "Too many attempts. Try again later."
                    else -> "Sign-in failed. Check your email and password."
                }
            }
        }
    }

    private fun checkGateway(uid:String) {
        registration?.remove()
        registration = db.collection("gateway_devices").document(uid)
            .addSnapshotListener(MetadataChanges.INCLUDE) { doc, err ->
                if (a.isDestroyed || a.isFinishing || auth.uid != uid) return@addSnapshotListener
                if (err != null) {
                    allowed = false
                    deactivate()
                    reset("Gateway authorization unavailable")
                    button("Retry") { login() }
                    button("Sign out") { signOut() }
                    return@addSnapshotListener
                }
                if (doc == null || doc.metadata.isFromCache) return@addSnapshotListener
                allowed = doc.getBoolean("enabled") == true
                if (!allowed) {
                    deactivate()
                    reset("This account has no Gateway access")
                    button("Sign out") { signOut() }
                } else render()
            }
    }
    private fun activate() {
        if (!allowed || !held()) return
        val uid = auth.uid ?: return
        prefs.edit().putString(operatorKey(),uid).putString("delivery","Waiting for a new incoming call").apply()
        render()
    }
    private fun deactivate() {
        prefs.getString(operatorKey(),null)?.let { WorkManager.getInstance(a).cancelAllWorkByTag(queueTag(it)) }
        prefs.edit().remove(operatorKey()).apply()
    }
    override fun onResume(owner:LifecycleOwner) {
        if (allowed) render()
    }
    override fun onDestroy(owner:LifecycleOwner) {
        registration?.remove()
        prefs.unregisterOnSharedPreferenceChangeListener(changes)
    }
    private fun render() {
        if (!allowed) return
        val uid = auth.uid ?: return
        if (!held()) deactivate()
        val running = prefs.getString(operatorKey(),null) == uid
        reset(when {
            running -> "Monitoring is on"
            !role.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) -> "Call screening unavailable"
            else -> "Monitoring is off"
        })
        start.visibility = if (running) android.view.View.GONE else android.view.View.VISIBLE
        stop.visibility = if (running) android.view.View.VISIBLE else android.view.View.GONE
        if (running) state.setTextColor(android.graphics.Color.parseColor("#00735C"))
        start.isEnabled = !running && role.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)
        if (!start.isEnabled) start.visibility = android.view.View.GONE
        stop.isEnabled = running
        start.setOnClickListener {
            AlertDialog.Builder(a).setTitle("Start monitoring this gateway?")
                .setMessage("Use only on a dedicated ERS line. Incoming caller numbers and times will be sent to ERS Firebase. A matching account with automatic sharing on can send its location.")
                .setNegativeButton("Cancel", null).setPositiveButton("Start") { _,_ ->
                    if (held()) activate() else roleResult.launch(role.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING))
                }.show()
        }
        stop.setOnClickListener { deactivate(); report(a,"Monitoring stopped"); render() }
        label("Signed in • " + auth.currentUser?.email.orEmpty())
        if (!hasContacts()) {
            label("Android excludes calls from saved contacts. Optional access lets Android screen these calls. ERS does not read your address book.")
            button("Include saved callers") { contacts.launch(Manifest.permission.READ_CONTACTS) }
        } else label("Screening includes saved callers")
        label(prefs.getString("delivery", "No calls submitted yet").orEmpty())
        button("Sign out") { signOut() }
        button("Send test call event") {
            report(a,"Test queued for delivery…")
            enqueueGatewayEvent(a,uid,System.currentTimeMillis(),"+14155550192",true)
        }
    }

    companion object {
        fun report(context:Context, value:String) {
            preferences(context).edit().putString("delivery",value).apply()
        }
        private fun write(uid:String,id:String,at:Long,caller:String,test:Boolean):com.google.android.gms.tasks.Task<Boolean> {
            val db=FirebaseFirestore.getInstance()
            val ref=db.collection("incoming_calls").document(uid+"_"+id)
            return db.runTransaction { tx ->
                check(FirebaseAuth.getInstance().uid == uid)
                if (!tx.get(ref).exists()) tx.set(ref,mapOf("gateway_uid" to uid,"event_id" to id,
                    "occurred_at" to com.google.firebase.Timestamp(java.util.Date(at)),
                    "caller_number" to caller,"test" to test,"timestamp" to FieldValue.serverTimestamp()))
                true
            }
        }
        fun deliver(ctx:Context,uid:String,id:String,at:Long,caller:String,attempt:Int,test:Boolean):Result {
            if (FirebaseAuth.getInstance().uid != uid || System.currentTimeMillis()-at > 90000) {
                report(ctx,"Call expired or session changed"); return Result.failure()
            }
            return try {
                Tasks.await(write(uid,id,at,caller,test),15,TimeUnit.SECONDS)
                report(ctx,if(test) "Test saved in Firebase • "+id.take(8) else if(caller.isBlank()) "Saved • Caller ID unavailable" else "Call saved in Firebase • "+id.take(8))
                Result.success()
            } catch (e:Exception) {
                val code=(e.cause as? FirebaseFirestoreException)?.code
                val retry = attempt<3 && code!=FirebaseFirestoreException.Code.PERMISSION_DENIED
                report(ctx,if(retry) "Upload delayed • Retrying" else "Upload failed • "+(code?.name ?: "Check network"))
                if(retry)Result.retry() else Result.failure()
            }
        }
    }
}
