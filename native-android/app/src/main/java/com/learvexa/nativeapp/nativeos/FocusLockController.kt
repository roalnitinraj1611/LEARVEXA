package com.learvexa.nativeapp.nativeos

import android.app.Activity
import android.app.ActivityManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.learvexa.nativeapp.data.FocusMode

object FocusLockController {
    private const val DND_PREFS = "learvexa_native_dnd"

    fun isDndGranted(context: Context): Boolean {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return false
        return nm.isNotificationPolicyAccessGranted
    }

    fun openDndSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
        }
    }

    /**
     * Restores user's original DND policy if a previous Focus Lock session was killed by the OS.
     */
    fun restoreDndIfStuck(context: Context) {
        restoreDnd(context)
    }

    fun reapplyImmersiveBars(activity: Activity, mode: FocusMode) {
        if (mode == FocusMode.FLEXIBLE) return
        activity.runOnUiThread {
            try {
                val controller = WindowCompat.getInsetsController(
                    activity.window,
                    activity.window.decorView
                )
                controller.systemBarsBehavior =
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                controller.hide(WindowInsetsCompat.Type.systemBars())
            } catch (_: Exception) {
            }
        }
    }

    fun enterFocusLock(activity: Activity, mode: FocusMode) {
        activity.runOnUiThread {
            try {
                activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                if (mode != FocusMode.FLEXIBLE) {
                    val controller = WindowCompat.getInsetsController(
                        activity.window,
                        activity.window.decorView
                    )
                    controller.systemBarsBehavior =
                        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    controller.hide(WindowInsetsCompat.Type.systemBars())

                    val am = activity.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                    val alreadyPinned = am != null &&
                        am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
                    if (!alreadyPinned) {
                        runCatching { activity.startLockTask() }
                    }
                }
            } catch (_: Exception) {
            }
        }
        if (mode != FocusMode.FLEXIBLE) {
            applyDnd(activity, mode)
        }
    }

    fun exitFocusLock(activity: Activity) {
        restoreDnd(activity)
        activity.runOnUiThread {
            try {
                val am = activity.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                if (am != null && am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE) {
                    runCatching { activity.stopLockTask() }
                }
                val controller = WindowCompat.getInsetsController(
                    activity.window,
                    activity.window.decorView
                )
                controller.show(WindowInsetsCompat.Type.systemBars())
                activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            } catch (_: Exception) {
            }
        }
    }

    private fun applyDnd(context: Context, mode: FocusMode) {
        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return
            if (!nm.isNotificationPolicyAccessGranted) return
            val prefs = context.getSharedPreferences(DND_PREFS, Context.MODE_PRIVATE)
            if (!prefs.getBoolean("saved", false)) {
                val prevPolicy = nm.notificationPolicy
                prefs.edit().apply {
                    putBoolean("saved", true)
                    putInt("prev_filter", nm.currentInterruptionFilter)
                    if (prevPolicy != null) {
                        putInt("prev_cats", prevPolicy.priorityCategories)
                        putInt("prev_call", prevPolicy.priorityCallSenders)
                        putInt("prev_msg", prevPolicy.priorityMessageSenders)
                    }
                    apply()
                }
            }
            if (mode == FocusMode.KIOSK) {
                val baseCategories = NotificationManager.Policy.PRIORITY_CATEGORY_CALLS or
                    NotificationManager.Policy.PRIORITY_CATEGORY_MESSAGES
                val categories = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    baseCategories or NotificationManager.Policy.PRIORITY_CATEGORY_ALARMS
                } else baseCategories
                val kioskPolicy = NotificationManager.Policy(
                    categories,
                    NotificationManager.Policy.PRIORITY_SENDERS_ANY,
                    NotificationManager.Policy.PRIORITY_SENDERS_ANY
                )
                nm.notificationPolicy = kioskPolicy
                nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
            } else {
                // Pure Strict: silence calls, messages & notifications; alarms still work
                nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALARMS)
            }
        } catch (_: Exception) {
        }
    }

    private fun restoreDnd(context: Context) {
        try {
            val prefs = context.getSharedPreferences(DND_PREFS, Context.MODE_PRIVATE)
            if (!prefs.getBoolean("saved", false)) return
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            if (nm != null && nm.isNotificationPolicyAccessGranted) {
                if (prefs.contains("prev_cats")) {
                    val prevPolicy = NotificationManager.Policy(
                        prefs.getInt("prev_cats", 0),
                        prefs.getInt("prev_call", NotificationManager.Policy.PRIORITY_SENDERS_ANY),
                        prefs.getInt("prev_msg", NotificationManager.Policy.PRIORITY_SENDERS_ANY)
                    )
                    nm.notificationPolicy = prevPolicy
                }
                val prevFilter = prefs.getInt(
                    "prev_filter",
                    NotificationManager.INTERRUPTION_FILTER_ALL
                )
                nm.setInterruptionFilter(prevFilter)
            }
            prefs.edit().clear().apply()
        } catch (_: Exception) {
        }
    }
}
