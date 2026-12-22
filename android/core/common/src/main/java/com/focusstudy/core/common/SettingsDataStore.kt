package com.focusstudy.core.common

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.focusSettingsDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "focus_study_settings"
)

data class AppSettingsSnapshot(
    val amoledPureBlack: Boolean = true,
    val notificationsEnabled: Boolean = true,
    val focusAllowPauseNormal: Boolean = true,
    val alarmSnoozeDisabled: Boolean = true,
    val presentMinMinutes: Int = 240,  // 4 hours
    val halfDayMinMinutes: Int = 360,  // 6 hours
    val fullDayMinMinutes: Int = 480,  // 8 hours
    val streakBreakAlertsEnabled: Boolean = true,
    val weeklyOffDays: Set<String> = emptySet(),
    val holidayDates: Set<String> = emptySet()
)

class SettingsDataStore(private val context: Context) {
    private object Keys {
        val AMOLED_PURE_BLACK = booleanPreferencesKey("amoled_pure_black")
        val NOTIFICATIONS_ENABLED = booleanPreferencesKey("notifications_enabled")
        val FOCUS_ALLOW_PAUSE_NORMAL = booleanPreferencesKey("focus_allow_pause_normal")
        val ALARM_SNOOZE_DISABLED = booleanPreferencesKey("alarm_snooze_disabled")
        val PRESENT_MIN_MINUTES = intPreferencesKey("attendance_present_min_minutes")
        val HALF_DAY_MIN_MINUTES = intPreferencesKey("attendance_half_day_min_minutes")
        val FULL_DAY_MIN_MINUTES = intPreferencesKey("attendance_full_day_min_minutes")
        val STREAK_ALERTS = booleanPreferencesKey("attendance_streak_alerts")
        val WEEKLY_OFF_DAYS = stringSetPreferencesKey("attendance_weekly_off_days")
        val HOLIDAY_DATES = stringSetPreferencesKey("attendance_holiday_dates")
    }

    val settingsFlow: Flow<AppSettingsSnapshot> = context.focusSettingsDataStore.data.map { prefs ->
        AppSettingsSnapshot(
            amoledPureBlack = prefs[Keys.AMOLED_PURE_BLACK] ?: true,
            notificationsEnabled = prefs[Keys.NOTIFICATIONS_ENABLED] ?: true,
            focusAllowPauseNormal = prefs[Keys.FOCUS_ALLOW_PAUSE_NORMAL] ?: true,
            alarmSnoozeDisabled = prefs[Keys.ALARM_SNOOZE_DISABLED] ?: true,
            presentMinMinutes = prefs[Keys.PRESENT_MIN_MINUTES] ?: 240,
            halfDayMinMinutes = prefs[Keys.HALF_DAY_MIN_MINUTES] ?: 360,
            fullDayMinMinutes = prefs[Keys.FULL_DAY_MIN_MINUTES] ?: 480,
            streakBreakAlertsEnabled = prefs[Keys.STREAK_ALERTS] ?: true,
            weeklyOffDays = prefs[Keys.WEEKLY_OFF_DAYS] ?: emptySet(),
            holidayDates = prefs[Keys.HOLIDAY_DATES] ?: emptySet()
        )
    }

    suspend fun updateAttendanceThresholds(
        presentMinMinutes: Int,
        halfDayMinMinutes: Int,
        fullDayMinMinutes: Int
    ) {
        context.focusSettingsDataStore.edit { prefs ->
            prefs[Keys.PRESENT_MIN_MINUTES] = presentMinMinutes
            prefs[Keys.HALF_DAY_MIN_MINUTES] = halfDayMinMinutes
            prefs[Keys.FULL_DAY_MIN_MINUTES] = fullDayMinMinutes
        }
    }

    suspend fun updateNotifications(enabled: Boolean) {
        context.focusSettingsDataStore.edit { prefs ->
            prefs[Keys.NOTIFICATIONS_ENABLED] = enabled
        }
    }
}
