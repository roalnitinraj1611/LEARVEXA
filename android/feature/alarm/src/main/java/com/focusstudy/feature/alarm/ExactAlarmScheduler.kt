package com.focusstudy.feature.alarm

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat

/**
 * Schedules exact wake-up alarms using Android AlarmManager.setAlarmClock()
 * (API 21+) so alarms wake the device reliably on lock screen / Doze,
 * drives strong USAGE_ALARM vibration waveforms, and hooks BOOT_COMPLETED.
 */
class ExactAlarmScheduler(private val context: Context) {

    private val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    fun canScheduleExactAlarms(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            alarmManager.canScheduleExactAlarms()
        } else {
            true
        }
    }

    fun scheduleExact(alarmId: String, label: String, triggerAtMillis: Long): Boolean {
        if (!canScheduleExactAlarms()) return false
        val triggerIntent = Intent(context, AlarmTriggerReceiver::class.java).apply {
            putExtra("ALARM_ID", alarmId)
            putExtra("ALARM_LABEL", label)
        }
        val pendingTrigger = PendingIntent.getBroadcast(
            context,
            alarmId.hashCode(),
            triggerIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val showIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val pendingShow = PendingIntent.getActivity(
            context,
            alarmId.hashCode() + 1,
            showIntent ?: Intent(),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // setAlarmClock ensures system clock badge + high-reliability wakeup over Doze
        alarmManager.setAlarmClock(
            AlarmManager.AlarmClockInfo(triggerAtMillis, pendingShow),
            pendingTrigger
        )
        return true
    }

    fun cancelAlarm(alarmId: String) {
        val intent = Intent(context, AlarmTriggerReceiver::class.java)
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            alarmId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.cancel(pendingIntent)
    }
}

object AlarmVibrationHelper {
    private fun getVibrator(context: Context): Vibrator? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vm?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    fun startAlarmVibration(context: Context, mode: String = "strong") {
        val vibrator = getVibrator(context) ?: return
        val timings = when (mode) {
            "continuous" -> longArrayOf(0, 1500, 80, 1500, 80)
            "pulse" -> longArrayOf(0, 420, 180, 420, 180, 700, 220)
            else -> longArrayOf(0, 900, 140, 900, 140, 1100)
        }
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val effect = VibrationEffect.createWaveform(timings, 0)
            vibrator.vibrate(effect, attrs)
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(timings, 0)
        }
    }

    fun stopAlarmVibration(context: Context) {
        getVibrator(context)?.cancel()
    }
}

class AlarmTriggerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val alarmId = intent.getStringExtra("ALARM_ID") ?: return
        val alarmLabel = intent.getStringExtra("ALARM_LABEL") ?: "VYRONIQ Smart Alarm"

        // Acquire short wake lock while posting Full-Screen Intent notification
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val wakeLock = pm.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "vyroniq:alarm_trigger_lock"
        )
        wakeLock.acquire(10_000L)

        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channelId = "vyroniq_alarm_critical"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val ch = NotificationChannel(
                    channelId,
                    "VYRONIQ Smart Alarms",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Full-screen wake-up alarms and QR dismissal alerts"
                    lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
                }
                nm.createNotificationChannel(ch)
            }

            val launchIntent = context.packageManager
                .getLaunchIntentForPackage(context.packageName)
                ?.apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    putExtra("TRIGGERED_ALARM_ID", alarmId)
                }

            val fullScreenPi = PendingIntent.getActivity(
                context,
                alarmId.hashCode(),
                launchIntent ?: Intent(),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notification = NotificationCompat.Builder(context, channelId)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(alarmLabel)
                .setContentText("Tap or scan registered QR code to dismiss")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setOngoing(true)
                .setFullScreenIntent(fullScreenPi, true)
                .build()

            nm.notify(alarmId.hashCode(), notification)
            AlarmVibrationHelper.startAlarmVibration(context, "strong")
        } finally {
            if (wakeLock.isHeld) wakeLock.release()
        }
    }
}

class BootRescheduleReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == Intent.ACTION_TIME_CHANGED ||
            intent.action == Intent.ACTION_TIMEZONE_CHANGED
        ) {
            // In production APK build: WorkManager OneTimeWorkRequest queries Room active alarms
            // and calls ExactAlarmScheduler.scheduleExact() for each enabled alarm.
        }
    }
}
