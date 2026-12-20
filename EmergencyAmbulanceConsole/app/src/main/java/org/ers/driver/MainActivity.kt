package org.ers.driver

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.*
import android.widget.Toast

class MainActivity : Activity() {
    private val origin = "http://127.0.0.1:" + BuildConfig.DISPATCH_PORT
    private lateinit var web: WebView
    private var pending: GeolocationPermissions.Callback? = null
    private val tileName = Regex("1[23]-[0-9]{4}-[0-9]{4}[.]json")

    private fun openTile(name: String): java.io.InputStream {
        // AAPT expands .json.gz assets to .json. Some packaging tools keep the gzip file.
        val path = "hyderabad/$name"
        return try {
            assets.open(path)
        } catch (_: java.io.FileNotFoundException) {
            java.util.zip.GZIPInputStream(assets.open("$path.gz"))
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        web = WebView(this)
        setContentView(web)
        web.setOnApplyWindowInsetsListener { view, insets ->
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                val pad = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(pad.left,pad.top,pad.right,pad.bottom)
            }
            insets
        }
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setGeolocationEnabled(BuildConfig.DISPATCH_PORT != 16320)
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? {
                val url = req.url.toString()
                if (url.startsWith("$origin/streets/")) {
                    val name=url.removePrefix("$origin/streets/")
                    if (name.matches(tileName)) {
                        try {
                            return WebResourceResponse("application/json","UTF-8",openTile(name))
                        } catch (_: java.io.IOException) {
                            return WebResourceResponse("text/plain","UTF-8",404,"No coverage",emptyMap(),null)
                        }
                    }
                }
                val file = when (url) {
                    "$origin/leaflet.css" -> "leaflet.css"
                    "$origin/leaflet.js" -> "leaflet.js"
                    "$origin/streetmap.js" -> "streetmap.js"
                    "$origin/" -> "index.html"
                    "$origin/driver.css" -> "driver.css"
                    "$origin/driver.js" -> "driver.js"
                    "$origin/pair","$origin/driver" -> if (req.method == "POST" && !req.isForMainFrame) return null else null
                    else -> null
                }
                if (file == null) return WebResourceResponse("text/plain","UTF-8",403,"Blocked",emptyMap(),null)
                val mime = when(file) { "index.html" -> "text/html"; "driver.css","leaflet.css" -> "text/css"; else -> "application/javascript" }
                return WebResourceResponse(mime,"UTF-8",assets.open(file))
            }
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val uri=req.url
                if(req.isForMainFrame && req.hasGesture() && uri.scheme=="https" && uri.host=="www.google.com" && uri.path=="/maps/dir/") {
                    try { startActivity(Intent(Intent.ACTION_VIEW,uri)) }
                    catch (_: android.content.ActivityNotFoundException) { Toast.makeText(this@MainActivity,"No maps app available",Toast.LENGTH_LONG).show() }
                }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(site:String, cb:GeolocationPermissions.Callback) {
                if(BuildConfig.DISPATCH_PORT == 16320 || site.trimEnd('/')!=origin || pending!=null) { cb.invoke(site,false,false);return }
                if(hasLocation()) { cb.invoke(site,true,false);return }
                pending=cb
                requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION),42)
            }
        }
        web.loadUrl("$origin/")
    }
    private fun hasLocation() = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED ||
        checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED
    override fun onRequestPermissionsResult(requestCode:Int, permissions:Array<out String>, results:IntArray){
        super.onRequestPermissionsResult(requestCode,permissions,results)
        if(requestCode==42){pending?.invoke(origin,hasLocation(),false);pending=null}
    }
    override fun onPause(){web.onPause();super.onPause()}
    override fun onResume(){super.onResume();web.onResume()}
    override fun onDestroy(){web.destroy();super.onDestroy()}
}
