package ro.chiuta.liber

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.webkit.GeolocationPermissions
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import java.io.ByteArrayInputStream
import java.io.IOException
import java.util.Locale

/**
 * Învelișul nativ al aplicației LIBER: un WebView care încarcă assets/liber.html
 * (copiat automat la build din ../public/) sub originea sigură https://app.liber.local,
 * astfel încât geolocația, localStorage și service worker-ul să funcționeze ca pe web.
 */
class MainActivity : Activity() {

    companion object {
        const val APP_HOST = "app.liber.local"
        const val APP_URL = "https://$APP_HOST/liber.html"
        private const val REQ_GEO_WEB = 11
        private const val REQ_DETECTION = 12
        private const val FINE = Manifest.permission.ACCESS_FINE_LOCATION
        private const val COARSE = Manifest.permission.ACCESS_COARSE_LOCATION
    }

    private lateinit var web: WebView
    private var geoCallback: GeolocationPermissions.Callback? = null
    private var geoOrigin: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        web = findViewById(R.id.web)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            setGeolocationEnabled(true)
            mediaPlaybackRequiresUserGesture = false
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(true)
            allowFileAccess = false
            allowContentAccess = false
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = "$userAgentString LIBER-Android/${BuildConfig.VERSION_NAME}"
        }

        web.addJavascriptInterface(LiberNative(this), "LiberNative")

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? =
                interceptAsset(request)

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                if (uri.host == APP_HOST) return false
                openExternal(uri)
                return true
            }
        }

        // Service worker-ul din liber.html (dacă există) primește tot din assets.
        ServiceWorkerController.getInstance().setServiceWorkerClient(object : ServiceWorkerClient() {
            override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? =
                interceptAsset(request)
        })

        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                if (callback == null) return
                if (hasPermission(FINE)) {
                    callback.invoke(origin, true, false)
                    return
                }
                geoCallback = callback
                geoOrigin = origin
                explainThenRequest(R.string.perm_location_rationale, arrayOf(FINE, COARSE), REQ_GEO_WEB) {
                    geoCallback?.invoke(geoOrigin, false, false)
                    geoCallback = null
                    geoOrigin = null
                }
            }

            /** window.open / target=_blank → deschidem extern, fără a pierde pagina curentă. */
            override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                val msg = resultMsg ?: return false
                val transport = msg.obj as? WebView.WebViewTransport ?: return false
                val temp = WebView(this@MainActivity)
                temp.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                        request?.url?.let { openExternal(it) }
                        return true
                    }
                }
                transport.webView = temp
                msg.sendToTarget()
                return true
            }
        }

        if (savedInstanceState == null) web.loadUrl(APP_URL) else web.restoreState(savedInstanceState)
        rememberLastKnownPosition()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    @Deprecated("Deprecated in Java")
    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (web.canGoBack()) {
            web.goBack()
        } else {
            super.onBackPressed()
        }
    }

    // ---------------------------------------------------------------- assets → https://app.liber.local

    private fun interceptAsset(request: WebResourceRequest?): WebResourceResponse? {
        val uri = request?.url ?: return null
        if (uri.host != APP_HOST) return null
        val path = uri.path.orEmpty().trimStart('/').ifEmpty { "liber.html" }
        val mime = mimeFor(path)
        val isText = mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("javascript") || mime.endsWith("xml")
        val headers = mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Cache-Control" to "no-cache"
        )
        return try {
            val stream = assets.open(path)
            WebResourceResponse(mime, if (isText) "utf-8" else null, 200, "OK", headers, stream)
        } catch (e: IOException) {
            WebResourceResponse(
                "text/plain", "utf-8", 404, "Not Found", headers,
                ByteArrayInputStream("404: $path".toByteArray(Charsets.UTF_8))
            )
        }
    }

    private fun mimeFor(path: String): String = when (path.substringAfterLast('.', "").lowercase(Locale.ROOT)) {
        "html", "htm" -> "text/html"
        "js", "mjs" -> "text/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "webmanifest" -> "application/manifest+json"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "svg" -> "image/svg+xml"
        "ico" -> "image/x-icon"
        "woff2" -> "font/woff2"
        "woff" -> "font/woff"
        "txt", "md" -> "text/plain"
        "xml" -> "application/xml"
        else -> "application/octet-stream"
    }

    // ---------------------------------------------------------------- intenții externe

    fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, R.string.toast_no_app, Toast.LENGTH_SHORT).show()
        }
    }

    fun shareText(text: String) {
        val send = Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT, text)
        try {
            startActivity(Intent.createChooser(send, getString(R.string.share_title)))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, R.string.toast_no_app, Toast.LENGTH_SHORT).show()
        }
    }

    fun openNavigation(lat: Double, lon: Double) {
        val la = String.format(Locale.US, "%.6f", lat)
        val lo = String.format(Locale.US, "%.6f", lon)
        val geo = Uri.parse("geo:$la,$lo?q=$la,$lo(LIBER)")
        try {
            startActivity(Intent(Intent.ACTION_VIEW, geo))
        } catch (e: ActivityNotFoundException) {
            openExternal(Uri.parse("https://www.openstreetmap.org/?mlat=$la&mlon=$lo#map=18/$la/$lo"))
        }
    }

    // ---------------------------------------------------------------- permisiuni

    private fun hasPermission(permission: String): Boolean =
        checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun explainThenRequest(messageRes: Int, permissions: Array<String>, requestCode: Int, onCancel: () -> Unit = {}) {
        AlertDialog.Builder(this)
            .setTitle(R.string.app_name)
            .setMessage(messageRes)
            .setPositiveButton(android.R.string.ok) { _, _ -> requestPermissions(permissions, requestCode) }
            .setNegativeButton(android.R.string.cancel) { _, _ -> onCancel() }
            .setOnCancelListener { onCancel() }
            .show()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val fine = hasPermission(FINE)
        when (requestCode) {
            REQ_GEO_WEB -> {
                geoCallback?.invoke(geoOrigin, fine, fine)
                geoCallback = null
                geoOrigin = null
                if (fine) rememberLastKnownPosition()
            }
            REQ_DETECTION -> {
                if (fine) launchDetection()
                else Toast.makeText(this, R.string.toast_location_required, Toast.LENGTH_LONG).show()
            }
        }
    }

    // ---------------------------------------------------------------- detecție pasivă

    fun startDetection() {
        val missing = ArrayList<String>()
        if (!hasPermission(FINE)) {
            missing += FINE
            missing += COARSE
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasPermission(Manifest.permission.POST_NOTIFICATIONS)) {
            missing += Manifest.permission.POST_NOTIFICATIONS
        }
        if (missing.isEmpty()) {
            launchDetection()
            return
        }
        explainThenRequest(R.string.perm_detection_rationale, missing.toTypedArray(), REQ_DETECTION)
    }

    private fun launchDetection() {
        DetectionService.start(this)
        Toast.makeText(this, R.string.toast_detection_started, Toast.LENGTH_SHORT).show()
    }

    fun stopDetection() {
        DetectionService.stop(this)
        Toast.makeText(this, R.string.toast_detection_stopped, Toast.LENGTH_SHORT).show()
    }

    // ---------------------------------------------------------------- widget

    /** Fără a porni GPS-ul: ultima poziție cunoscută de sistem, ca widgetul să aibă un punct de referință. */
    @SuppressLint("MissingPermission") // verificat prin hasPermission(FINE) mai jos
    private fun rememberLastKnownPosition() {
        if (!hasPermission(FINE)) return
        val lm = getSystemService(LocationManager::class.java) ?: return
        val best = lm.getProviders(false)
            .mapNotNull { provider -> runCatching { lm.getLastKnownLocation(provider) }.getOrNull() }
            .maxByOrNull { it.time } ?: return
        Prefs.setLastPosition(this, best.latitude, best.longitude)
        LiberWidget.requestRefresh(this)
    }
}
