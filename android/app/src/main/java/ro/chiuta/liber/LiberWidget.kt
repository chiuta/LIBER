package ro.chiuta.liber

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.location.Location
import android.os.SystemClock
import android.util.Log
import android.widget.RemoteViews
import java.util.Locale
import kotlin.math.cos

/**
 * Widget Home Screen: numărul de celule „verzi” (probabil libere) pe o rază de 500 m
 * în jurul ultimei poziții cunoscute. Se reîmprospătează la ~15 minute (AlarmManager inexact)
 * și, ca rezervă, la 30 de minute prin updatePeriodMillis. Atingerea deschide aplicația.
 */
class LiberWidget : AppWidgetProvider() {

    companion object {
        const val ACTION_REFRESH = "ro.chiuta.liber.action.WIDGET_REFRESH"
        private const val TAG = "LiberWidget"
        private const val RADIUS_M = 500f
        /** Scor live peste care o celulă e considerată „probabil liberă” (verde în aplicația web). */
        private const val FREE_THRESHOLD = 0.5
        private const val INTERVAL_MS = AlarmManager.INTERVAL_FIFTEEN_MINUTES
        private const val HTTP_TIMEOUT_MS = 4_000

        fun requestRefresh(ctx: Context) {
            ctx.sendBroadcast(Intent(ctx, LiberWidget::class.java).setAction(ACTION_REFRESH))
        }

        private fun refreshPending(ctx: Context): PendingIntent =
            PendingIntent.getBroadcast(
                ctx, 0,
                Intent(ctx, LiberWidget::class.java).setAction(ACTION_REFRESH),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
    }

    override fun onEnabled(context: Context) {
        schedule(context)
    }

    override fun onDisabled(context: Context) {
        context.getSystemService(AlarmManager::class.java)?.cancel(refreshPending(context))
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        schedule(context)
        refresh(context, appWidgetManager, appWidgetIds)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, LiberWidget::class.java))
            if (ids.isNotEmpty()) refresh(context, mgr, ids)
        }
    }

    private fun schedule(ctx: Context) {
        ctx.getSystemService(AlarmManager::class.java)?.setInexactRepeating(
            AlarmManager.ELAPSED_REALTIME,
            SystemClock.elapsedRealtime() + INTERVAL_MS,
            INTERVAL_MS,
            refreshPending(ctx)
        )
    }

    private fun refresh(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        val pending = goAsync()
        Thread {
            try {
                val views = RemoteViews(ctx.packageName, R.layout.widget_liber)
                val open = PendingIntent.getActivity(
                    ctx, 0, Intent(ctx, MainActivity::class.java),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                )
                views.setOnClickPendingIntent(R.id.widget_root, open)

                val pos = Prefs.lastPosition(ctx)
                if (pos == null) {
                    views.setTextViewText(R.id.widget_count, "—")
                    views.setTextViewText(R.id.widget_label, ctx.getString(R.string.widget_no_position))
                } else {
                    val n = countFreeNear(ctx, pos[0], pos[1])
                    if (n < 0) {
                        views.setTextViewText(R.id.widget_count, "!")
                        views.setTextViewText(R.id.widget_label, ctx.getString(R.string.widget_error))
                    } else {
                        views.setTextViewText(R.id.widget_count, n.toString())
                        views.setTextViewText(R.id.widget_label, ctx.getString(R.string.widget_free_near))
                    }
                }
                for (id in ids) mgr.updateAppWidget(id, views)
            } catch (e: Exception) {
                Log.w(TAG, "refresh: ${e.message}")
            } finally {
                pending.finish()
            }
        }.start()
    }

    /** Numărul de celule cu scor > FREE_THRESHOLD aflate la cel mult 500 m; -1 dacă serverul nu răspunde. */
    private fun countFreeNear(ctx: Context, lat: Double, lon: Double): Int {
        val dLat = RADIUS_M / 111_320.0
        val dLon = dLat / cos(Math.toRadians(lat)).coerceAtLeast(0.01)
        val bbox = String.format(Locale.US, "%.6f,%.6f,%.6f,%.6f", lat - dLat, lon - dLon, lat + dLat, lon + dLon)
        val json = Api.getJson(ctx, "/api/cells?bbox=$bbox", HTTP_TIMEOUT_MS) ?: return -1
        val cellDeg = json.optDouble("cellDeg", 0.0005)
        val cells = json.optJSONArray("cells") ?: return 0
        val dist = FloatArray(1)
        var count = 0
        for (i in 0 until cells.length()) {
            val c = cells.optJSONObject(i) ?: continue
            if (c.optDouble("score", 0.0) <= FREE_THRESHOLD) continue
            val parts = c.optString("id").split("_")
            if (parts.size != 2) continue
            val a = parts[0].toLongOrNull() ?: continue
            val b = parts[1].toLongOrNull() ?: continue
            val cLat = (a + 0.5) * cellDeg
            val cLon = (b + 0.5) * cellDeg
            Location.distanceBetween(lat, lon, cLat, cLon, dist)
            if (dist[0] <= RADIUS_M) count++
        }
        return count
    }
}
