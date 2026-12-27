package ro.chiuta.liber

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface

/**
 * Punte JavaScript ↔ Android, expusă în aplicația web ca `window.LiberNative`.
 * Metodele sunt apelate de pe un fir de fundal al WebView-ului; tot ce atinge UI trece prin runOnUiThread.
 *
 * Din liber.html:
 *   if (window.LiberNative?.isNative()) { LiberNative.vibrate(40); LiberNative.openNavigation(lat, lon); … }
 */
class LiberNative(private val activity: MainActivity) {

    @JavascriptInterface
    fun isNative(): Boolean = true

    @JavascriptInterface
    fun getPlatform(): String = "android"

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun getDeviceId(): String = Prefs.deviceId(activity)

    @JavascriptInterface
    fun getServerUrl(): String = Prefs.serverUrl(activity)

    /** URL gol sau null → revine la serverul implicit. */
    @JavascriptInterface
    fun setServerUrl(url: String?) {
        Prefs.setServerUrl(activity, url)
    }

    @JavascriptInterface
    fun vibrate(ms: Int) {
        val duration = ms.toLong().coerceIn(10L, 2_000L)
        val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
        if (vibrator?.hasVibrator() == true) {
            vibrator.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE))
        }
    }

    @JavascriptInterface
    fun share(text: String?) {
        val t = text.orEmpty()
        if (t.isBlank()) return
        activity.runOnUiThread { activity.shareText(t) }
    }

    /** Deschide navigația (geo: → orice aplicație de hărți; altfel OpenStreetMap în browser). */
    @JavascriptInterface
    fun openNavigation(lat: Double, lon: Double) {
        if (lat.isNaN() || lon.isNaN()) return
        activity.runOnUiThread { activity.openNavigation(lat, lon) }
    }

    // ---- detecție pasivă (serviciu foreground nativ) ----

    @JavascriptInterface
    fun startDetection() {
        activity.runOnUiThread { activity.startDetection() }
    }

    @JavascriptInterface
    fun stopDetection() {
        activity.runOnUiThread { activity.stopDetection() }
    }

    @JavascriptInterface
    fun isDetectionRunning(): Boolean = Prefs.detectionEnabled(activity)

    /** Locul parcării detectat nativ, ca JSON {"lat","lon","at","leftAt"?} sau "" dacă nu există. */
    @JavascriptInterface
    fun getParkedPosition(): String = Prefs.parkedJson(activity)

    /**
     * Aplicația web poate trimite poziția curentă ca widgetul să aibă un punct de referință proaspăt.
     * Widgetul este reîmprospătat cel mult o dată la 5 minute, ca să nu încărcăm serverul.
     */
    @JavascriptInterface
    fun setLastPosition(lat: Double, lon: Double) {
        if (lat.isNaN() || lon.isNaN()) return
        Prefs.setLastPosition(activity, lat, lon)
        val now = System.currentTimeMillis()
        if (now - lastWidgetRefresh > WIDGET_REFRESH_MIN_MS) {
            lastWidgetRefresh = now
            LiberWidget.requestRefresh(activity)
        }
    }

    @Volatile
    private var lastWidgetRefresh = 0L

    private companion object {
        const val WIDGET_REFRESH_MIN_MS = 5 * 60_000L
    }
}
