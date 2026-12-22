package com.focusstudy

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import dagger.hilt.android.HiltAndroidApp

@HiltAndroidApp
class FocusStudyApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java) ?: return
            val channels = listOf(
                NotificationChannel(
                    CHANNEL_FOCUS_TIMER,
                    "Focus Study Timer",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Ongoing study and break countdown timer"
                },
                NotificationChannel(
                    CHANNEL_SMART_ALARM,
                    "Smart Wake-Up Alarms",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Exact wake-up alarms and challenge alerts"
                },
                NotificationChannel(
                    CHANNEL_ATTENDANCE_STREAK,
                    "Library Attendance & Streaks",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Reminders for unclosed check-ins and streak protection"
                }
            )
            channels.forEach { manager.createNotificationChannel(it) }
        }
    }

    companion object {
        const val CHANNEL_FOCUS_TIMER = "focus_timer_channel"
        const val CHANNEL_SMART_ALARM = "smart_alarm_channel"
        const val CHANNEL_ATTENDANCE_STREAK = "attendance_streak_channel"
    }
}
