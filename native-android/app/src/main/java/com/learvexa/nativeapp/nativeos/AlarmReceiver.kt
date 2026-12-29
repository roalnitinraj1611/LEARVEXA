package com.learvexa.nativeapp.nativeos

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import androidx.core.content.ContextCompat
import com.learvexa.nativeapp.data.LearvexaStore

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED -> {
                AlarmScheduler.rescheduleFromStore(context)
            }

            AlarmScheduler.ACTION_TRIGGER -> {
                val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
                val wakeLock = pm?.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "LEARVEXA:AlarmTriggerLock"
                )
                runCatching { wakeLock?.acquire(10_000L) }
                try {
                    val alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID) ?: "alarm"
                    val label = intent.getStringExtra(AlarmScheduler.EXTRA_LABEL) ?: "Wake Up"
                    val math = intent.getBooleanExtra(AlarmScheduler.EXTRA_MATH, true)
                    val snoozeMins = intent.getIntExtra(AlarmScheduler.EXTRA_SNOOZE_MINS, 5)

                    // Cancel stale snooze if fresh base alarm fired; re-arm repeating or disable one-time
                    if (!alarmId.startsWith("snooze_") && alarmId != "test_alarm") {
                        AlarmScheduler.cancelSnooze(context, alarmId)
                        val store = LearvexaStore(context)
                        val state = store.load()
                        val matched = state.alarms.find { it.id == alarmId }
                        if (matched != null) {
                            if (matched.repeatDays.isNotEmpty()) {
                                AlarmScheduler.schedule(context, matched)
                            } else {
                                val updated = state.copy(
                                    alarms = state.alarms.map {
                                        if (it.id == alarmId) it.copy(enabled = false) else it
                                    }
                                )
                                store.save(updated)
                            }
                        }
                    }

                    val svcIntent = Intent(context, AlarmService::class.java).apply {
                        putExtra(AlarmScheduler.EXTRA_ALARM_ID, alarmId)
                        putExtra(AlarmScheduler.EXTRA_LABEL, label)
                        putExtra(AlarmScheduler.EXTRA_MATH, math)
                        putExtra(AlarmScheduler.EXTRA_SNOOZE_MINS, snoozeMins)
                    }
                    runCatching {
                        ContextCompat.startForegroundService(context, svcIntent)
                    }
                } finally {
                    runCatching {
                        if (wakeLock?.isHeld == true) wakeLock.release()
                    }
                }
            }

            AlarmScheduler.ACTION_SNOOZE -> {
                val alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID) ?: "alarm"
                val label = intent.getStringExtra(AlarmScheduler.EXTRA_LABEL) ?: "Wake Up"
                val math = intent.getBooleanExtra(AlarmScheduler.EXTRA_MATH, true)
                val snoozeMins = intent.getIntExtra(AlarmScheduler.EXTRA_SNOOZE_MINS, 5)
                context.stopService(Intent(context, AlarmService::class.java))
                AlarmScheduler.scheduleSnooze(context, alarmId, label, math, snoozeMins)
            }

            AlarmScheduler.ACTION_DISMISS -> {
                val alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID)
                if (!alarmId.isNullOrBlank()) {
                    AlarmScheduler.cancelSnooze(context, alarmId)
                }
                context.stopService(Intent(context, AlarmService::class.java))
            }
        }
    }
}
