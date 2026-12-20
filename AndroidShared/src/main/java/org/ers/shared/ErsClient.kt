package org.ers.shared

import android.content.Context
import androidx.core.view.ViewCompat
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URI
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

data class ErsConfig(
    val project: String, val apiUrl: String, val firebaseAppId: String,
    val apiKey: String, val emulatorHost: String, val test: Boolean
) {
    fun validatedEndpoint(): URI {
        val endpoint = URI(apiUrl)
        require(endpoint.host != null && endpoint.userInfo == null && endpoint.path.isEmpty() &&
            endpoint.query == null && endpoint.fragment == null && firebaseAppId.isNotBlank() && apiKey.isNotBlank())
        if (test) {
            require(project == "demo-ers" && endpoint == URI("http://127.0.0.1:3000") &&
                emulatorHost == "127.0.0.1")
        } else {
            require(endpoint.scheme == "https" && emulatorHost.isEmpty() &&
                project.isNotBlank() && !project.startsWith("demo-"))
        }
        return endpoint
    }
}

class ApiFailure(val status: Int, val code: String) : Exception(code)

class ErsClient(context: Context, config: ErsConfig) {
    private val base = config.validatedEndpoint()
    private val loopback = config.test
    val auth: FirebaseAuth

    init {
        auth = synchronized(ErsClient::class.java) {
            val firebase = FirebaseApp.getApps(context).firstOrNull { it.name == "ers" }
            if (firebase != null) FirebaseAuth.getInstance(firebase)
            else {
                val options = FirebaseOptions.Builder()
                    .setProjectId(config.project).setApplicationId(config.firebaseAppId).setApiKey(config.apiKey).build()
                val instance = FirebaseAuth.getInstance(FirebaseApp.initializeApp(context, options, "ers"))
                if (config.test) instance.useEmulator(config.emulatorHost, 9099)
                instance
            }
        }
    }

    fun call(path: String, method: String = "GET", body: JSONObject? = null, expectedUid: String? = null): JSONObject {
        require(path.startsWith("/") && !path.startsWith("//"))
        val user = auth.currentUser ?: throw ApiFailure(401, "sign_in_required")
        if (expectedUid != null && user.uid != expectedUid) throw ApiFailure(403, "session_changed")
        val token = Tasks.await(user.getIdToken(false), 10, TimeUnit.SECONDS).token
            ?: throw ApiFailure(401, "sign_in_required")
        if (auth.currentUser?.uid != user.uid) throw ApiFailure(403, "session_changed")
        val url = base.resolve("/api/v1" + path).toURL()
        val connection = (if (loopback) url.openConnection(Proxy.NO_PROXY) else url.openConnection()) as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 8_000
            connection.readTimeout = 10_000
            connection.setRequestProperty("Authorization", "Bearer " + token)
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val payload = stream?.bufferedReader()?.use { JSONObject(it.readText()) } ?: JSONObject()
            if (status !in 200..299) throw ApiFailure(status, payload.optString("error", "service_unavailable"))
            return payload
        } finally { connection.disconnect() }
    }
}

abstract class ErsActivity : AppCompatActivity() {
    private val executor = Executors.newSingleThreadExecutor()
    protected lateinit var client: ErsClient
    protected lateinit var content: LinearLayout
    protected lateinit var status: TextView
    protected var busy = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    protected fun screen(title: String, description: String) {
        val scroll = ScrollView(this)
        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(20), dp(20), dp(24))
        }
        scroll.addView(content)
        setContentView(scroll)
        ViewCompat.setAccessibilityHeading(text(title, 27), true)
        text(description)
        status = text("").apply { accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }
    }

    protected fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    protected fun text(value: String, size: Int = 16): TextView {
        return TextView(this).apply {
            text = value
            textSize = size.toFloat()
            setPadding(0, dp(5), 0, dp(5))
            content.addView(this)
        }
    }

    protected fun field(label: String, inputKind: Int): EditText {
        val title = text(label)
        return EditText(this).apply {
            id = View.generateViewId()
            title.labelFor = id
            inputType = inputKind
            setSingleLine(true)
            content.addView(this)
        }
    }

    protected fun button(title: String, action: () -> Unit) = Button(this).apply {
        text = title
        minHeight = dp(48)
        setOnClickListener { if (!busy) action() }
        content.addView(this)
    }

    protected fun job(action: () -> JSONObject, onSuccess: (JSONObject) -> Unit, onError: (() -> Unit)? = null) {
        if (busy) return
        busy = true
        executor.execute {
            val result = runCatching(action)
            runOnUiThread {
                busy = false
                if (isDestroyed || isFinishing) return@runOnUiThread
                result.onSuccess(onSuccess).onFailure {
                    status.text = when ((it as? ApiFailure)?.code) {
                        "role_required" -> "This account is not authorized for this application."
                        "active_incident_exists" -> "You already have an open incident."
                        "request_unavailable", "stale_location" -> "The request or location is no longer current."
                        "rate_limited" -> "Too many requests. Try again in one minute."
                        else -> "Could not reach or complete the request. Check your connection and retry."
                    }
                    onError?.invoke()
                }
            }
        }
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }
}
