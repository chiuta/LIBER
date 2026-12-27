package ro.chiuta.liber

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Client minimal pentru serverul LIBER (HttpURLConnection + org.json, fără biblioteci).
 * Toate metodele blochează — se apelează doar de pe fire de fundal.
 */
object Api {
    private const val TAG = "LiberApi"
    private const val DEFAULT_TIMEOUT_MS = 10_000

    /**
     * POST /api/report — { lat, lon, type, device, auto }.
     * `type`: free | taken | leaving | confirm | deny. Întoarce true dacă serverul a acceptat (HTTP 200).
     */
    fun report(ctx: Context, lat: Double, lon: Double, type: String, auto: Boolean): Boolean {
        val body = JSONObject()
            .put("lat", lat)
            .put("lon", lon)
            .put("type", type)
            .put("device", Prefs.deviceId(ctx))
            .put("auto", auto)
            .toString()
        return try {
            val conn = open(ctx, "/api/report", DEFAULT_TIMEOUT_MS)
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            drain(conn)
            conn.disconnect()
            Log.d(TAG, "report $type auto=$auto → HTTP $code")
            code == 200
        } catch (e: Exception) {
            Log.w(TAG, "report $type a eșuat: ${e.message}")
            false
        }
    }

    /** GET pe server; întoarce obiectul JSON sau null la eroare/timeout. */
    fun getJson(ctx: Context, pathAndQuery: String, timeoutMs: Int = DEFAULT_TIMEOUT_MS): JSONObject? {
        return try {
            val conn = open(ctx, pathAndQuery, timeoutMs)
            conn.requestMethod = "GET"
            conn.setRequestProperty("Accept", "application/json")
            val code = conn.responseCode
            val text = if (code in 200..299) {
                conn.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
            } else {
                drain(conn)
                null
            }
            conn.disconnect()
            text?.let { JSONObject(it) }
        } catch (e: Exception) {
            Log.w(TAG, "GET $pathAndQuery a eșuat: ${e.message}")
            null
        }
    }

    private fun open(ctx: Context, path: String, timeoutMs: Int): HttpURLConnection {
        val conn = URL(Prefs.serverUrl(ctx) + path).openConnection() as HttpURLConnection
        conn.connectTimeout = timeoutMs
        conn.readTimeout = timeoutMs
        conn.useCaches = false
        conn.setRequestProperty("User-Agent", "LIBER-Android/" + BuildConfig.VERSION_NAME)
        return conn
    }

    /** Consumă corpul răspunsului ca să poată fi refolosită conexiunea. */
    private fun drain(conn: HttpURLConnection) {
        try {
            (if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream)?.use { it.readBytes() }
        } catch (e: Exception) {
            // ignorat: doar curățăm conexiunea
        }
    }
}
