package com.learvexa.nativeapp.nativeos

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.learvexa.nativeapp.MainActivity
import com.learvexa.nativeapp.data.AlarmItem
import com.learvexa.nativeapp.data.LearvexaStore
import java.util.Calendar

object AlarmScheduler {
    const val ACTION_TRIGGER = "com.learvexa.nativeapp.ALARM_TRIGGER"
    const val ACTION_SNOOZE = "com.learvexa.nativeapp.ALARM_SNOOZE"
    const val ACTION_DISMISS = "com.learvexa.nativeapp.ALARM_DISMISS"

    const val EXTRA_ALARM_ID = "alarm_id"
    const val EXTRA_LABEL = "alarm_label"
    const val EXTRA_MATH = "alarm_math"
    const val EXTRA_SNOOZE_MINS = "alarm_snooze_mins"

    fun canScheduleExactAlarms(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
        return am.canScheduleExactAlarms()
    }

    fun canUseFullScreenIntent(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return true
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return true
        return nm.canUseFullScreenIntent()
    }

    fun openExactAlarmSettings(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        try {
            val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            runCatching {
                context.startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.parse("package:${context.packageName}")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                )
            }
        }
    }

    fun openFullScreenIntentSettings(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return
        try {
            val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            runCatching {
                context.startActivity(
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                )
            }
        }
    }

    fun openNotificationSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
        }
    }

    fun isIgnoringBatteryOptimizations(context: Context): Boolean {
        return try {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
            pm.isIgnoringBatteryOptimizations(context.packageName)
        } catch (_: Exception) {
            true
        }
    }

    fun openBatteryOptimizationSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            try {
                context.startActivity(
                    Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                )
            } catch (_: Exception) {
                runCatching {
                    context.startActivity(
                        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                            data = Uri.parse("package:${context.packageName}")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                    )
                }
            }
        }
    }

    fun syncAll(context: Context, alarms: List<AlarmItem>) {
        alarms.forEach { alarm ->
            if (alarm.enabled) schedule(context, alarm) else cancel(context, alarm)
        }
    }

    fun rescheduleFromStore(context: Context) {
        val state = LearvexaStore(context).load()
        syncAll(context, state.alarms)
    }

    fun schedule(context: Context, alarm: AlarmItem) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val triggerAt = computeNextTriggerMillis(alarm)
        val pi = buildTriggerPendingIntent(context, alarm)
        scheduleExactWithFallback(context, am, triggerAt, pi)
    }

    fun scheduleSnooze(
        context: Context,
        alarmId: String,
        label: String,
        mathChallenge: Boolean,
        minutes: Int
    ) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val baseId = alarmId.removePrefix("snooze_")
        val cleanLabel = label.removeSuffix(" (Snoozed)")
        val mins = minutes.coerceIn(1, 60)
        val triggerAt = System.currentTimeMillis() + mins * 60_000L
        val pi = buildSnoozePendingIntent(context, baseId, cleanLabel, mathChallenge, mins)
        scheduleExactWithFallback(context, am, triggerAt, pi)
    }

    fun cancel(context: Context, alarm: AlarmItem) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        am.cancel(buildTriggerPendingIntent(context, alarm))
        cancelSnooze(context, alarm.id)
    }

    fun cancelSnooze(context: Context, alarmId: String) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val baseId = alarmId.removePrefix("snooze_")
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = ACTION_TRIGGER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            snoozeRequestCode(baseId),
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            am.cancel(pi)
            pi.cancel()
        }
    }

    fun testRingNow(context: Context) {
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = ACTION_TRIGGER
            putExtra(EXTRA_ALARM_ID, "test_alarm")
            putExtra(EXTRA_LABEL, "Test Alarm")
            putExtra(EXTRA_MATH, true)
            putExtra(EXTRA_SNOOZE_MINS, 5)
        }
        context.sendBroadcast(intent)
    }

    private fun scheduleExactWithFallback(
        context: Context,
        am: AlarmManager,
        triggerAt: Long,
        operationPi: PendingIntent
    ) {
        val showPi = buildShowAppPendingIntent(context)
        val exactAllowed = canScheduleExactAlarms(context)
        if (exactAllowed) {
            try {
                am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAt, showPi), operationPi)
                return
            } catch (_: SecurityException) {
            } catch (_: Exception) {
            }
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, operationPi)
                return
            } catch (_: SecurityException) {
            } catch (_: Exception) {
            }
        }
        // Fallback when exact alarm permission is revoked by user/OEM
        runCatching {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, operationPi)
        }
    }

    private fun buildShowAppPendingIntent(context: Context): PendingIntent {
        val showIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(
            context,
            90001,
            showIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildTriggerPendingIntent(context: Context, alarm: AlarmItem): PendingIntent {
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = ACTION_TRIGGER
            putExtra(EXTRA_ALARM_ID, alarm.id)
            putExtra(EXTRA_LABEL, alarm.label)
            putExtra(EXTRA_MATH, alarm.mathChallenge)
            putExtra(EXTRA_SNOOZE_MINS, alarm.snoozeMinutes)
        }
        return PendingIntent.getBroadcast(
            context,
            alarm.requestCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildSnoozePendingIntent(
        context: Context,
        baseId: String,
        cleanLabel: String,
        mathChallenge: Boolean,
        minutes: Int
    ): PendingIntent {
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = ACTION_TRIGGER
            putExtra(EXTRA_ALARM_ID, "snooze_$baseId")
            putExtra(EXTRA_LABEL, "$cleanLabel (Snoozed)")
            putExtra(EXTRA_MATH, mathChallenge)
            putExtra(EXTRA_SNOOZE_MINS, minutes)
        }
        return PendingIntent.getBroadcast(
            context,
            snoozeRequestCode(baseId),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun snoozeRequestCode(baseId: String): Int {
        return (("snooze_$baseId").hashCode() and 0x7FFFFFFF) % 90000 + 91000
    }

    fun computeNextTriggerMillis(alarm: AlarmItem, nowMillis: Long = System.currentTimeMillis()): Long {
        val now = Calendar.getInstance().apply { timeInMillis = nowMillis }
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            set(Calendar.HOUR_OF_DAY, alarm.hour)
            set(Calendar.MINUTE, alarm.minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        if (alarm.repeatDays.isEmpty()) {
            if (cal.timeInMillis <= now.timeInMillis) cal.add(Calendar.DAY_OF_YEAR, 1)
            return cal.timeInMillis
        }
        for (offset in 0..7) {
            val candidate = (cal.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, offset) }
            val isoDay = when (candidate.get(Calendar.DAY_OF_WEEK)) {
                Calendar.MONDAY -> 1
                Calendar.TUESDAY -> 2
                Calendar.WEDNESDAY -> 3
                Calendar.THURSDAY -> 4
                Calendar.FRIDAY -> 5
                Calendar.SATURDAY -> 6
                Calendar.SUNDAY -> 7
                else -> 1
            }
            if (isoDay in alarm.repeatDays && candidate.timeInMillis > now.timeInMillis) {
                return candidate.timeInMillis
            }
        }
        cal.add(Calendar.DAY_OF_YEAR, 1)
        return cal.timeInMillis
    }

    fun formatCountdownTo(triggerMillis: Long, nowMillis: Long = System.currentTimeMillis()): String {
        val diffMins = ((triggerMillis - nowMillis) / 60_000L).coerceAtLeast(0L)
        val days = diffMins / (60L * 24L)
        val hours = (diffMins % (60L * 24L)) / 60L
        val mins = diffMins % 60L
        return when {
            days > 0 -> "in ${days}d ${hours}h"
            hours > 0 && mins > 0 -> "in ${hours}h ${mins}m"
            hours > 0 -> "in ${hours}h"
            mins > 0 -> "in ${mins}m"
            else -> "in <1m"
        }
    }
}
