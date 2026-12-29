package com.learvexa.nativeapp.nativeos

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import com.learvexa.nativeapp.MainActivity
import com.learvexa.nativeapp.R
import com.learvexa.nativeapp.data.formatDurationSeconds

class AppBlockerService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var windowManager: WindowManager? = null
    private var usageStatsManager: UsageStatsManager? = null

    private var blockedPackages: Set<String> = emptySet()
    private var endElapsedMs: Long = 0L
    private var subjectLabel: String = "Focus Session"
    private var isPaused: Boolean = false
    private var isRunning: Boolean = false
    private var lastForegroundPkg: String? = null
    private var hasQueriedOnce: Boolean = false

    private var overlayView: View? = null
    private var overlayTitleView: TextView? = null
    private var overlayTimerView: TextView? = null

    private val monitorRunnable = object : Runnable {
        override fun run() {
            if (!isRunning) return

            if (!isPaused && endElapsedMs > 0L) {
                val leftMs = endElapsedMs - SystemClock.elapsedRealtime()
                if (leftMs <= 0L) {
                    hideOverlay()
                    stopSelf()
                    return
                }
                val leftSecs = ((leftMs + 999L) / 1000L)
                overlayTimerView?.text = "${formatDurationSeconds(leftSecs)} remaining"
            }

            if (isPaused) {
                hideOverlay()
            } else {
                checkForegroundApp()
            }

            handler.postDelayed(this, POLL_INTERVAL_MS)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as? WindowManager
        usageStatsManager = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ensureChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            AppBlockerManager.ACTION_STOP -> {
                isRunning = false
                hideOverlay()
                stopSelf()
                return START_NOT_STICKY
            }

            AppBlockerManager.ACTION_PAUSE -> {
                isPaused = true
                hideOverlay()
                updateNotification("Paused · App blocking suspended")
                return START_NOT_STICKY
            }

            AppBlockerManager.ACTION_RESUME -> {
                val updatedEnd = intent.getLongExtra(AppBlockerManager.EXTRA_END_ELAPSED_MS, 0L)
                if (updatedEnd > 0L) endElapsedMs = updatedEnd
                isPaused = false
                updateNotification("Blocking ${blockedPackages.size} apps · $subjectLabel")
                return START_NOT_STICKY
            }

            AppBlockerManager.ACTION_START -> {
                val pkgs = intent.getStringArrayListExtra(AppBlockerManager.EXTRA_PACKAGES)
                    ?.toSet()
                    ?: emptySet()
                if (pkgs.isEmpty() || !AppBlockerManager.canBlockApps(this)) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                blockedPackages = pkgs
                endElapsedMs = intent.getLongExtra(AppBlockerManager.EXTRA_END_ELAPSED_MS, 0L)
                subjectLabel = intent.getStringExtra(AppBlockerManager.EXTRA_SUBJECT)
                    ?.takeIf { it.isNotBlank() }
                    ?: "Focus Session"
                isPaused = false
                hasQueriedOnce = false

                val notif = buildNotification("Blocking ${blockedPackages.size} apps · $subjectLabel")
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    startForeground(
                        NOTIF_ID,
                        notif,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                    )
                } else {
                    startForeground(NOTIF_ID, notif)
                }

                isRunning = true
                handler.removeCallbacks(monitorRunnable)
                handler.post(monitorRunnable)
            }
        }
        return START_NOT_STICKY
    }

    private fun checkForegroundApp() {
        val usm = usageStatsManager ?: return
        val now = System.currentTimeMillis()
        val lookbackMs = if (hasQueriedOnce) 5_000L else 15_000L
        hasQueriedOnce = true

        val detected = try {
            val events = usm.queryEvents(now - lookbackMs, now) ?: return
            val event = UsageEvents.Event()
            var latestPkg: String? = null
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val isResumed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    event.eventType == UsageEvents.Event.ACTIVITY_RESUMED
                } else {
                    @Suppress("DEPRECATION")
                    event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
                }
                if (isResumed && !event.packageName.isNullOrBlank()) {
                    latestPkg = event.packageName
                }
            }
            latestPkg
        } catch (_: Exception) {
            null
        }

        if (detected != null) {
            lastForegroundPkg = detected
        }

        val currentPkg = lastForegroundPkg ?: return
        if (currentPkg == packageName ||
            currentPkg == "com.android.settings" ||
            currentPkg == "com.android.systemui" ||
            currentPkg.contains("inputmethod", ignoreCase = true)
        ) {
            hideOverlay()
            return
        }

        if (currentPkg in blockedPackages) {
            val appName = AppBlockerManager.labelForPackage(this, currentPkg)
            showOverlay(appName)
        } else {
            hideOverlay()
        }
    }

    private fun showOverlay(blockedAppLabel: String) {
        val wm = windowManager ?: return
        if (!AppBlockerManager.hasOverlayPermission(this)) return

        if (overlayView != null) {
            overlayTitleView?.text = "$blockedAppLabel is blocked"
            return
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#F506080B"))
            setPadding(dp(28), dp(28), dp(28), dp(28))
            isClickable = true
            isFocusable = true
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(24), dp(28), dp(24), dp(28))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(22).toFloat()
                setColor(Color.parseColor("#FF10161F"))
                setStroke(dp(1), Color.parseColor("#4400D68F"))
            }
        }

        val badge = TextView(this).apply {
            text = "FLEXIBLE FOCUS LOCK"
            setTextColor(Color.parseColor("#FF00D68F"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            typeface = Typeface.DEFAULT_BOLD
            letterSpacing = 0.14f
            gravity = Gravity.CENTER
        }

        val title = TextView(this).apply {
            text = "$blockedAppLabel is blocked"
            setTextColor(Color.parseColor("#FFF3F6FA"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(6))
        }
        overlayTitleView = title

        val subtitle = TextView(this).apply {
            text = "Stay focused on $subjectLabel. Notes, PDFs and study tools are still allowed."
            setTextColor(Color.parseColor("#FFA5B2C3"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(14))
        }

        val leftSecs = if (endElapsedMs > 0L) {
            ((endElapsedMs - SystemClock.elapsedRealtime()).coerceAtLeast(0L) + 999L) / 1000L
        } else 0L
        val timerText = TextView(this).apply {
            text = if (leftSecs > 0L) "${formatDurationSeconds(leftSecs)} remaining" else "Focus session active"
            setTextColor(Color.parseColor("#FF00D68F"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = Typeface.MONOSPACE
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(22))
        }
        overlayTimerView = timerText

        val backBtn = Button(this).apply {
            text = "Back to LEARVEXA"
            isAllCaps = false
            setTextColor(Color.parseColor("#FF06080B"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = Typeface.DEFAULT_BOLD
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(12).toFloat()
                setColor(Color.parseColor("#FF00D68F"))
            }
            setPadding(dp(20), dp(12), dp(20), dp(12))
            setOnClickListener {
                hideOverlay()
                val launch = Intent(this@AppBlockerService, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                }
                runCatching { startActivity(launch) }
            }
        }

        val homeBtn = Button(this).apply {
            text = "Go to Home Screen"
            isAllCaps = false
            setTextColor(Color.parseColor("#FFC5D0DE"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(12).toFloat()
                setColor(Color.TRANSPARENT)
                setStroke(dp(1), Color.parseColor("#33FFFFFF"))
            }
            setPadding(dp(20), dp(10), dp(20), dp(10))
            setOnClickListener {
                hideOverlay()
                val home = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_HOME)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                runCatching { startActivity(home) }
            }
        }

        card.addView(badge)
        card.addView(title)
        card.addView(subtitle)
        card.addView(timerText)

        val btnParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(10) }

        card.addView(backBtn, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ))
        card.addView(homeBtn, btnParams)

        root.addView(
            card,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        val layoutParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        )

        try {
            wm.addView(root, layoutParams)
            overlayView = root
        } catch (_: Exception) {
            overlayView = null
            overlayTitleView = null
            overlayTimerView = null
        }
    }

    private fun hideOverlay() {
        val view = overlayView ?: return
        runCatching { windowManager?.removeView(view) }
        overlayView = null
        overlayTitleView = null
        overlayTimerView = null
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).toInt()
    }

    private fun ensureChannel() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Focus App Blocker",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Active while Flexible Focus Lock blocks selected apps"
                setSound(null, null)
                enableVibration(false)
            }
            nm.createNotificationChannel(ch)
        }
    }

    private fun buildNotification(text: String) = NotificationCompat.Builder(this, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_learvexa)
        .setContentTitle("Focus App Blocker Active")
        .setContentText(text)
        .setOngoing(true)
        .setSilent(true)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setContentIntent(
            PendingIntent.getActivity(
                this,
                9941,
                Intent(this, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        )
        .build()

    private fun updateNotification(text: String) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        nm.notify(NOTIF_ID, buildNotification(text))
    }

    override fun onDestroy() {
        isRunning = false
        handler.removeCallbacksAndMessages(null)
        hideOverlay()
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL_ID = "learvexa_app_blocker_channel"
        private const val NOTIF_ID = 94041
        private const val POLL_INTERVAL_MS = 800L
    }
}
