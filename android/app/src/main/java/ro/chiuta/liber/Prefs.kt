package ro.chiuta.liber

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject
import java.util.UUID

/**
 * Setări persistente (SharedPreferences): URL-ul serverului, id-ul anonim de dispozitiv,
 * ultima poziție cunoscută (pentru widget), starea detecției pasive și locul parcării.
 */
object Prefs {
    private const val FILE = "liber"
    private const val KEY_SERVER = "server_url"
    private const val KEY_DEVICE = "device_id"
    private const val KEY_LAST_LAT = "last_lat"
    private const val KEY_LAST_LON = "last_lon"
    private const val KEY_LAST_AT = "last_at"
    private const val KEY_DETECTION = "detection_enabled"
    private const val KEY_PARKED_LAT = "parked_lat"
    private const val KEY_PARKED_LON = "parked_lon"
    private const val KEY_PARKED_AT = "parked_at"
    private const val KEY_LEFT_AT = "left_at"

    private fun sp(ctx: Context): SharedPreferences =
        ctx.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    private fun SharedPreferences.Editor.putDouble(key: String, value: Double): SharedPreferences.Editor =
        putLong(key, value.toRawBits())

    private fun SharedPreferences.getDouble(key: String): Double? =
        if (contains(key)) Double.fromBits(getLong(key, 0L)) else null

    // ---- server ----

    /** URL-ul serverului fără slash final; implicit BuildConfig.DEFAULT_SERVER. */
    fun serverUrl(ctx: Context): String =
        sp(ctx).getString(KEY_SERVER, null)?.trim()?.trimEnd('/')?.takeIf { it.isNotEmpty() }
            ?: BuildConfig.DEFAULT_SERVER

    /** Un URL gol revine la valoarea implicită. */
    fun setServerUrl(ctx: Context, url: String?) {
        val clean = url?.trim()?.trimEnd('/').orEmpty()
        sp(ctx).edit().apply {
            if (clean.isEmpty()) remove(KEY_SERVER) else putString(KEY_SERVER, clean)
        }.apply()
    }

    // ---- dispozitiv ----

    /** Identificator anonim generat o singură dată; serverul îl păstrează doar ca hash. */
    fun deviceId(ctx: Context): String {
        val s = sp(ctx)
        s.getString(KEY_DEVICE, null)?.let { return it }
        val id = UUID.randomUUID().toString()
        s.edit().putString(KEY_DEVICE, id).apply()
        return id
    }

    // ---- ultima poziție (pentru widget) ----

    fun lastPosition(ctx: Context): DoubleArray? {
        val s = sp(ctx)
        val lat = s.getDouble(KEY_LAST_LAT) ?: return null
        val lon = s.getDouble(KEY_LAST_LON) ?: return null
        return doubleArrayOf(lat, lon)
    }

    fun setLastPosition(ctx: Context, lat: Double, lon: Double) {
        if (lat.isNaN() || lon.isNaN()) return
        sp(ctx).edit()
            .putDouble(KEY_LAST_LAT, lat)
            .putDouble(KEY_LAST_LON, lon)
            .putLong(KEY_LAST_AT, System.currentTimeMillis())
            .apply()
    }

    // ---- detecție pasivă ----

    fun detectionEnabled(ctx: Context): Boolean = sp(ctx).getBoolean(KEY_DETECTION, false)

    fun setDetectionEnabled(ctx: Context, on: Boolean) {
        sp(ctx).edit().putBoolean(KEY_DETECTION, on).apply()
    }

    // ---- locul parcării detectat nativ ----

    fun setParked(ctx: Context, lat: Double, lon: Double, atMillis: Long) {
        sp(ctx).edit()
            .putDouble(KEY_PARKED_LAT, lat)
            .putDouble(KEY_PARKED_LON, lon)
            .putLong(KEY_PARKED_AT, atMillis)
            .remove(KEY_LEFT_AT)
            .apply()
    }

    fun setParkedLeft(ctx: Context, atMillis: Long) {
        sp(ctx).edit().putLong(KEY_LEFT_AT, atMillis).apply()
    }

    /** JSON pentru aplicația web: {"lat","lon","at","leftAt"} sau "" dacă nu există. */
    fun parkedJson(ctx: Context): String {
        val s = sp(ctx)
        val lat = s.getDouble(KEY_PARKED_LAT) ?: return ""
        val lon = s.getDouble(KEY_PARKED_LON) ?: return ""
        val o = JSONObject()
            .put("lat", lat)
            .put("lon", lon)
            .put("at", s.getLong(KEY_PARKED_AT, 0L))
        if (s.contains(KEY_LEFT_AT)) o.put("leftAt", s.getLong(KEY_LEFT_AT, 0L))
        return o.toString()
    }
}
