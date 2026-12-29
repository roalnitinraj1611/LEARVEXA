package com.learvexa.nativeapp.nativeos

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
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
        val pi = buildPendingIntent(context, alarm)
        try {
            val info = AlarmManager.AlarmClockInfo(triggerAt, pi)
            am.setAlarmClock(info, pi)
        } catch (_: SecurityException) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            } catch (_: Exception) {
            }
        }
    }

    fun scheduleSnooze(context: Context, alarmId: String, label: String, mathChallenge: Boolean, minutes: Int) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val triggerAt = System.currentTimeMillis() + minutes.coerceAtLeast(1) * 60_000L
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = ACTION_TRIGGER
            putExtra(EXTRA_ALARM_ID, "snooze_$alarmId")
            putExtra(EXTRA_LABEL, "$label (Snoozed)")
            putExtra(EXTRA_MATH, mathChallenge)
            putExtra(EXTRA_SNOOZE_MINS, minutes)
        }
        val pi = PendingIntent.getBroadcast(
            context,
            (("snooze_$alarmId").hashCode() and 0x7FFFFFFF) % 90000 + 91000,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        try {
            am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAt, pi), pi)
        } catch (_: Exception) {
        }
    }

    fun cancel(context: Context, alarm: AlarmItem) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        am.cancel(buildPendingIntent(context, alarm))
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

    private fun buildPendingIntent(context: Context, alarm: AlarmItem): PendingIntent {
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

    private fun computeNextTriggerMillis(alarm: AlarmItem): Long {
        val now = Calendar.getInstance()
        val cal = Calendar.getInstance().apply {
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
}
