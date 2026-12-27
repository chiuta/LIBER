package ro.chiuta.liber

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Detecție pasivă a parcării (opt-in), ca serviciu foreground de tip „location”.
 * Folosește doar LocationManager din platformă (GPS) — fără Google Play Services, trade-free.
 *
 * Euristica (aceeași ca în liber.html):
 *   • mers > 3 m/s cel puțin 60 s                      → „în mers”
 *   • apoi < 0,5 m/s cel puțin 90 s                    → notificare „Ai parcat aici?” (Da / Nu);
 *                                                        fără răspuns, la 30 s → POST /api/report { type: taken, auto: true }
 *   • apoi pornire > 3 m/s cel puțin 30 s              → POST /api/report { type: leaving, auto: true } pentru locul parcat
 *   • semnal GPS pierdut > 3 min în timpul mersului    → întrebare (garaj / parcare subterană), FĂRĂ raportare automată
 *
 * Serverul primește doar coordonatele rotunjite la celulă și un hash al id-ului de dispozitiv.
 */
class DetectionService : Service(), LocationListener {

    companion object {
        const val ACTION_START = "ro.chiuta.liber.action.DETECTION_START"
        const val ACTION_STOP = "ro.chiuta.liber.action.DETECTION_STOP"
        const val ACTION_YES = "ro.chiuta.liber.action.PARKED_YES"
        const val ACTION_NO = "ro.chiuta.liber.action.PARKED_NO"

        private const val TAG = "LiberDetect"
        private const val CH_STATUS = "liber_detection"
        private const val CH_EVENTS = "liber_events"
        private const val ID_STATUS = 1
        private const val ID_QUESTION = 2

        // Praguri — identice cu cele din aplicația web.
        private const val FAST_MPS = 3.0f
        private const val SLOW_MPS = 0.5f
        private const val DRIVE_MS = 60_000L        // mers continuu înainte de a considera că suntem „în mers”
        private const val STOP_MS = 90_000L         // oprire continuă înainte de a întreba
        private const val LEAVE_MS = 30_000L        // mers continuu după parcare = am plecat
        private const val CONFIRM_MS = 30_000L      // fără răspuns → „ocupat” automat
        private const val LOST_QUESTION_MS = 120_000L // întrebarea „semnal pierdut” rămâne afișată
        private const val RESUME_MS = 10_000L       // mers în timpul întrebării = nu am parcat
        private const val STOP_TOLERANCE_MS = 5_000L // opriri scurte (semafor) nu resetează „în mers”
        private const val SIGNAL_LOST_MS = 180_000L
        private const val MAX_ACCURACY_M = 60f
        private const val POS_SAVE_EVERY_MS = 60_000L

        private const val FAST_INTERVAL_MS = 4_000L
        private const val FAST_DISTANCE_M = 0f
        private const val LOW_INTERVAL_MS = 15_000L
        private const val LOW_DISTANCE_M = 15f

        fun start(ctx: Context) {
            ctx.startForegroundService(Intent(ctx, DetectionService::class.java).setAction(ACTION_START))
        }

        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, DetectionService::class.java))
        }
    }

    private enum class Phase { IDLE, DRIVING, CANDIDATE, PARKED }

    private lateinit var nm: NotificationManager
    private lateinit var lm: LocationManager
    private val handler = Handler(Looper.getMainLooper())
    private val net: ExecutorService = Executors.newSingleThreadExecutor()

    private var phase = Phase.IDLE
    private var fastSince = 0L          // elapsedRealtime când viteza a trecut (și a rămas) peste FAST_MPS
    private var slowSince = 0L          // elapsedRealtime când viteza a coborât (și a rămas) sub SLOW_MPS
    private var lastLoc: Location? = null
    private var lastPosSavedAt = 0L
    private var candidate: Location? = null
    private var candidateSignalLost = false
    private var parkedLat = Double.NaN
    private var parkedLon = Double.NaN
    private var listening = false
    private var lowPower = false
    private var started = false

    private val autoConfirm = Runnable { if (phase == Phase.CANDIDATE && !candidateSignalLost) confirmParked(auto = true) }
    private val questionExpired = Runnable { if (phase == Phase.CANDIDATE && candidateSignalLost) rejectParked() }
    private val signalLost = Runnable { onSignalLost() }

    // ------------------------------------------------------------------ ciclu de viață

    override fun onBind(intent: Intent): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        nm = getSystemService(NotificationManager::class.java)
        lm = getSystemService(LocationManager::class.java)
        createChannels()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> startDetection()
            ACTION_STOP -> stopSelf()
            ACTION_YES -> if (phase == Phase.CANDIDATE) confirmParked(auto = false) else if (!started) stopSelf()
            ACTION_NO -> if (phase == Phase.CANDIDATE) rejectParked() else if (!started) stopSelf()
            else -> if (!started) stopSelf() // repornit de sistem fără intent: nu continuăm pe ascuns
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        if (listening) runCatching { lm.removeUpdates(this) }
        listening = false
        nm.cancel(ID_QUESTION)
        stopForeground(STOP_FOREGROUND_REMOVE)
        Prefs.setDetectionEnabled(this, false)
        net.shutdown()
        super.onDestroy()
    }

    @SuppressLint("MissingPermission") // verificat explicit mai jos
    private fun startDetection() {
        if (started) return
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "fără permisiune de locație — serviciul se oprește")
            stopSelf()
            return
        }
        try {
            val n = buildStatusNotification()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(ID_STATUS, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
            } else {
                startForeground(ID_STATUS, n)
            }
        } catch (e: Exception) {
            Log.e(TAG, "startForeground a eșuat", e)
            stopSelf()
            return
        }
        started = true
        Prefs.setDetectionEnabled(this, true)
        phase = Phase.IDLE
        fastSince = 0L
        slowSince = 0L
        requestUpdates(low = false)
        updateStatus()
    }

    // ------------------------------------------------------------------ locație

    @SuppressLint("MissingPermission") // permisiunea e verificată în startDetection()
    private fun requestUpdates(low: Boolean) {
        try {
            if (listening) lm.removeUpdates(this)
            listening = false
            if (!lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                Log.w(TAG, "GPS dezactivat")
                return
            }
            val interval = if (low) LOW_INTERVAL_MS else FAST_INTERVAL_MS
            val distance = if (low) LOW_DISTANCE_M else FAST_DISTANCE_M
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, interval, distance, this, Looper.getMainLooper())
            listening = true
            lowPower = low
            rearmSignalLost()
        } catch (e: SecurityException) {
            Log.e(TAG, "permisiune pierdută", e)
            stopSelf()
        }
    }

    override fun onLocationChanged(location: Location) {
        if (location.hasAccuracy() && location.accuracy > MAX_ACCURACY_M) return
        val now = SystemClock.elapsedRealtime()
        val speed = speedOf(location)
        lastLoc = location
        if (now - lastPosSavedAt > POS_SAVE_EVERY_MS) {
            lastPosSavedAt = now
            Prefs.setLastPosition(this, location.latitude, location.longitude)
        }
        if (speed >= 0f) classify(speed, now)
        step(location, now)
        rearmSignalLost()
    }

    override fun onProviderEnabled(provider: String) {
        if (provider == LocationManager.GPS_PROVIDER && started) {
            requestUpdates(lowPower)
            updateStatus()
        }
    }

    override fun onProviderDisabled(provider: String) {
        if (provider == LocationManager.GPS_PROVIDER) updateStatus()
    }

    @Deprecated("Deprecated in Java")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {
        // păstrat pentru Android 8–9, unde platforma încă îl apelează
    }

    /** Viteza în m/s: din GPS dacă există, altfel din distanța față de poziția anterioară; -1 dacă nu se poate estima. */
    private fun speedOf(loc: Location): Float {
        if (loc.hasSpeed()) return loc.speed
        val prev = lastLoc ?: return -1f
        val dt = (loc.elapsedRealtimeNanos - prev.elapsedRealtimeNanos) / 1_000_000_000.0
        if (dt < 1.0) return -1f
        return (loc.distanceTo(prev) / dt).toFloat()
    }

    /** Histerezis: între praguri nu schimbăm nimic; opririle mai scurte de 5 s nu anulează „mersul”. */
    private fun classify(speed: Float, now: Long) {
        if (speed >= FAST_MPS) {
            if (fastSince == 0L) fastSince = now
            slowSince = 0L
        } else if (speed <= SLOW_MPS) {
            if (slowSince == 0L) slowSince = now
            if (now - slowSince >= STOP_TOLERANCE_MS) fastSince = 0L
        }
    }

    private fun step(loc: Location, now: Long) {
        when (phase) {
            Phase.IDLE -> if (fastSince != 0L && now - fastSince >= DRIVE_MS) setPhase(Phase.DRIVING)
            Phase.DRIVING -> if (slowSince != 0L && now - slowSince >= STOP_MS) startCandidate(loc, signalLost = false)
            Phase.CANDIDATE -> if (fastSince != 0L && now - fastSince >= RESUME_MS) {
                // a pornit din nou înainte de confirmare: nu a parcat
                clearQuestion()
                candidate = null
                setPhase(Phase.DRIVING)
            }
            Phase.PARKED -> if (fastSince != 0L && now - fastSince >= LEAVE_MS) onLeft()
        }
    }

    private fun setPhase(p: Phase) {
        if (phase == p) return
        phase = p
        Log.i(TAG, "fază: $p")
        updateStatus()
        val wantLow = p == Phase.PARKED
        if (wantLow != lowPower && started) requestUpdates(wantLow)
    }

    // ------------------------------------------------------------------ evenimente

    private fun startCandidate(loc: Location, signalLost: Boolean) {
        candidate = loc
        candidateSignalLost = signalLost
        phase = Phase.CANDIDATE
        updateStatus()
        nm.notify(ID_QUESTION, buildQuestionNotification(signalLost))
        handler.removeCallbacks(autoConfirm)
        handler.removeCallbacks(questionExpired)
        if (signalLost) {
            handler.postDelayed(questionExpired, LOST_QUESTION_MS)
        } else {
            handler.postDelayed(autoConfirm, CONFIRM_MS)
        }
    }

    private fun clearQuestion() {
        handler.removeCallbacks(autoConfirm)
        handler.removeCallbacks(questionExpired)
        nm.cancel(ID_QUESTION)
    }

    private fun confirmParked(auto: Boolean) {
        clearQuestion()
        val spot = candidate ?: lastLoc
        candidate = null
        if (spot == null) {
            setPhase(Phase.IDLE)
            return
        }
        parkedLat = spot.latitude
        parkedLon = spot.longitude
        Prefs.setParked(this, parkedLat, parkedLon, System.currentTimeMillis())
        report(parkedLat, parkedLon, "taken", auto)
        fastSince = 0L
        slowSince = 0L
        setPhase(Phase.PARKED)
    }

    private fun rejectParked() {
        clearQuestion()
        candidate = null
        fastSince = 0L
        slowSince = 0L
        setPhase(Phase.IDLE)
    }

    private fun onLeft() {
        if (!parkedLat.isNaN() && !parkedLon.isNaN()) {
            report(parkedLat, parkedLon, "leaving", auto = true)
            Prefs.setParkedLeft(this, System.currentTimeMillis())
        }
        parkedLat = Double.NaN
        parkedLon = Double.NaN
        slowSince = 0L
        setPhase(Phase.DRIVING)
    }

    private fun onSignalLost() {
        if (phase != Phase.DRIVING) return
        val last = lastLoc ?: return
        Log.i(TAG, "semnal GPS pierdut în mers — întreb utilizatorul")
        startCandidate(last, signalLost = true)
    }

    private fun rearmSignalLost() {
        handler.removeCallbacks(signalLost)
        handler.postDelayed(signalLost, SIGNAL_LOST_MS)
    }

    private fun report(lat: Double, lon: Double, type: String, auto: Boolean) {
        val ctx = applicationContext
        net.execute {
            val ok = Api.report(ctx, lat, lon, type, auto)
            Log.i(TAG, "raport $type (auto=$auto) ${if (ok) "acceptat" else "respins/eșuat"}")
        }
    }

    // ------------------------------------------------------------------ notificări

    private fun createChannels() {
        nm.createNotificationChannel(
            NotificationChannel(CH_STATUS, getString(R.string.channel_detection), NotificationManager.IMPORTANCE_LOW).apply {
                setShowBadge(false)
            }
        )
        nm.createNotificationChannel(
            NotificationChannel(CH_EVENTS, getString(R.string.channel_events), NotificationManager.IMPORTANCE_HIGH)
        )
    }

    private fun servicePending(action: String, code: Int): PendingIntent =
        PendingIntent.getService(
            this, code,
            Intent(this, DetectionService::class.java).setAction(action),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

    private fun openAppPending(): PendingIntent =
        PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

    private fun action(labelRes: Int, pi: PendingIntent): Notification.Action =
        Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_notification), getString(labelRes), pi).build()

    private fun statusTextRes(): Int = when {
        !lm.isProviderEnabled(LocationManager.GPS_PROVIDER) -> R.string.notif_text_gps_off
        phase == Phase.DRIVING -> R.string.notif_text_driving
        phase == Phase.CANDIDATE -> R.string.notif_text_candidate
        phase == Phase.PARKED -> R.string.notif_text_parked
        else -> R.string.notif_text_idle
    }

    private fun buildStatusNotification(): Notification {
        val b = Notification.Builder(this, CH_STATUS)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(getString(R.string.notif_title))
            .setContentText(getString(statusTextRes()))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(Notification.CATEGORY_SERVICE)
            .setContentIntent(openAppPending())
            .addAction(action(R.string.action_stop, servicePending(ACTION_STOP, 1)))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        }
        return b.build()
    }

    private fun buildQuestionNotification(signalLost: Boolean): Notification =
        Notification.Builder(this, CH_EVENTS)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(getString(if (signalLost) R.string.notif_signal_lost_question else R.string.notif_parked_question))
            .setContentText(getString(if (signalLost) R.string.notif_signal_lost_detail else R.string.notif_parked_detail))
            .setCategory(Notification.CATEGORY_EVENT)
            .setAutoCancel(true)
            .setTimeoutAfter(if (signalLost) LOST_QUESTION_MS else CONFIRM_MS)
            .setContentIntent(openAppPending())
            .addAction(action(R.string.action_yes, servicePending(ACTION_YES, 2)))
            .addAction(action(R.string.action_no, servicePending(ACTION_NO, 3)))
            .build()

    private fun updateStatus() {
        if (started) nm.notify(ID_STATUS, buildStatusNotification())
    }
}
