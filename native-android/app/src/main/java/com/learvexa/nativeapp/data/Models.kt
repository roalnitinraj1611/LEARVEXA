package com.learvexa.nativeapp.data

import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.UUID

enum class FocusMode(val label: String, val description: String) {
    STRICT("Strict", "Silences calls & notifications, auto-fullscreen, screen pinning."),
    KIOSK("Kiosk", "Allows calls & messages, auto-fullscreen, screen pinning."),
    FLEXIBLE("Flexible", "Normal notifications allowed, optional break pause.")
}

enum class StudyTaskType(val label: String) {
    STUDY("Study"),
    PRACTICE("Practice"),
    REVISION("Revision"),
    MOCK("Mock")
}

data class SubjectItem(
    val name: String,
    val colorHex: Long
)

data class FocusSessionRecord(
    val id: String = UUID.randomUUID().toString(),
    val subjectName: String,
    val taskTitle: String,
    val mode: FocusMode,
    val durationMinutes: Int,
    val completedAtMillis: Long,
    val dateStr: String
)

data class StudyPlanTask(
    val id: String = UUID.randomUUID().toString(),
    val subjectName: String,
    val colorHex: Long,
    val topic: String,
    val durationMinutes: Int,
    val taskType: StudyTaskType = StudyTaskType.STUDY,
    val completed: Boolean = false
)

data class StudyPlanDay(
    val dayNumber: Int,
    val dateStr: String,
    val tasks: List<StudyPlanTask> = emptyList()
) {
    fun summaryTitle(): String {
        if (tasks.isEmpty()) return "No subjects set yet"
        val names = tasks.map { it.subjectName }.distinct()
        return when (names.size) {
            1 -> names[0]
            2 -> "${names[0]} & ${names[1]}"
            else -> "${names.dropLast(1).joinToString(", ")} & ${names.last()}"
        }
    }
}

data class StudyPlan(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val totalDays: Int,
    val startDateStr: String,
    val dailyTargetHours: Int,
    val subjects: List<SubjectItem>,
    val days: List<StudyPlanDay>
)

data class AlarmItem(
    val id: String = UUID.randomUUID().toString(),
    val label: String,
    val hour: Int,
    val minute: Int,
    val enabled: Boolean = true,
    val repeatDays: Set<Int> = emptySet(), // 1=Mon .. 7=Sun (empty = one-time)
    val mathChallenge: Boolean = true,
    val snoozeMinutes: Int = 5
) {
    fun formattedTime(): String {
        val h12 = if (hour % 12 == 0) 12 else hour % 12
        val amPm = if (hour < 12) "AM" else "PM"
        return String.format(java.util.Locale.US, "%d:%02d %s", h12, minute, amPm)
    }

    fun requestCode(): Int = (id.hashCode() and 0x7FFFFFFF) % 90000 + 1000
}

data class AttendanceRecord(
    val dateStr: String,
    val checkInMillis: Long,
    val checkOutMillis: Long? = null
) {
    fun durationSeconds(nowMillis: Long): Long {
        val end = checkOutMillis ?: nowMillis
        return ((end - checkInMillis) / 1000L).coerceAtLeast(0L)
    }
}

data class TimetableSlot(
    val id: String = UUID.randomUUID().toString(),
    val dayOfWeek: Int, // 1=Mon .. 7=Sun
    val subjectName: String,
    val topic: String = "",
    val startHour: Int,
    val startMinute: Int,
    val endHour: Int,
    val endMinute: Int,
    val colorHex: Long = SubjectPalette[0]
) {
    fun formattedRange(): String = String.format(
        "%02d:%02d – %02d:%02d",
        startHour, startMinute, endHour, endMinute
    )

    fun durationMinutes(): Int {
        val start = startHour * 60 + startMinute
        val end = endHour * 60 + endMinute
        return (end - start).coerceAtLeast(15)
    }
}

data class CalcDrillRecord(
    val id: String = UUID.randomUUID().toString(),
    val category: String,
    val correct: Int,
    val total: Int,
    val durationSeconds: Int,
    val dateStr: String
)

data class ExamRecord(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val totalQuestions: Int,
    val rightCount: Int,
    val wrongCount: Int,
    val unattemptedCount: Int,
    val score: Double,
    val maxScore: Double,
    val durationSeconds: Int,
    val dateStr: String
)

data class VitalDayLog(
    val dateStr: String,
    val waterMl: Int = 0,
    val sleepHours: Float = 7f,
    val habitsDone: Set<String> = emptySet()
)

data class AppState(
    val darkMode: Boolean = true,
    val dailyTargetMinutes: Int = 360,
    val subjects: List<SubjectItem> = DefaultSubjects,
    val focusSessions: List<FocusSessionRecord> = emptyList(),
    val activePlan: StudyPlan? = null,
    val alarms: List<AlarmItem> = emptyList(),
    val attendance: List<AttendanceRecord> = emptyList(),
    val timetable: List<TimetableSlot> = emptyList(),
    val calcHistory: List<CalcDrillRecord> = emptyList(),
    val calcTape: List<String> = emptyList(),
    val examHistory: List<ExamRecord> = emptyList(),
    val vitalLogs: List<VitalDayLog> = emptyList(),
    val waterGoalMl: Int = 3000,
    val focusWallpaperId: String = "default",
    val focusCustomWallpaperPath: String? = null,
    val appBlockerEnabled: Boolean = true,
    val blockedAppPackages: Set<String> = DefaultBlockedAppPackages
)

val SubjectPalette = listOf(
    0xFF00D68F,
    0xFF3B82F6,
    0xFF06B6D4,
    0xFFF59E0B,
    0xFFA855F7,
    0xFFF43F5E,
    0xFF10B981,
    0xFF6366F1
)

val DefaultSubjects = listOf(
    SubjectItem("Maths", 0xFF00D68F),
    SubjectItem("Physics", 0xFF3B82F6),
    SubjectItem("Chemistry", 0xFF06B6D4),
    SubjectItem("Reasoning", 0xFFF59E0B),
    SubjectItem("English", 0xFFA855F7)
)

val DefaultVitalHabits = listOf(
    "Morning Walk",
    "Eye Stretch",
    "Sunlight (15m)",
    "Posture Check",
    "No Junk Food"
)

data class BlockableApp(
    val packageName: String,
    val label: String,
    val category: String
)

val DefaultBlockedAppPackages = setOf(
    "com.instagram.android",
    "com.facebook.katana",
    "com.google.android.youtube"
)

val PopularBlockableApps = listOf(
    BlockableApp("com.instagram.android", "Instagram", "Social"),
    BlockableApp("com.instagram.lite", "Instagram Lite", "Social"),
    BlockableApp("com.google.android.youtube", "YouTube", "Video"),
    BlockableApp("com.facebook.katana", "Facebook", "Social"),
    BlockableApp("com.facebook.lite", "Facebook Lite", "Social"),
    BlockableApp("com.facebook.orca", "Messenger", "Social"),
    BlockableApp("com.snapchat.android", "Snapchat", "Social"),
    BlockableApp("com.twitter.android", "X / Twitter", "Social"),
    BlockableApp("com.reddit.frontpage", "Reddit", "Social"),
    BlockableApp("com.pinterest", "Pinterest", "Social"),
    BlockableApp("org.telegram.messenger", "Telegram", "Chat"),
    BlockableApp("com.netflix.mediaclient", "Netflix", "Video"),
    BlockableApp("com.pubg.imobile", "BGMI", "Game"),
    BlockableApp("com.dts.freefireth", "Free Fire", "Game"),
    BlockableApp("com.dts.freefiremax", "Free Fire MAX", "Game")
)

fun todayDateStr(): String = LocalDate.now().toString()

fun formatShortDate(dateStr: String): String {
    return try {
        val d = LocalDate.parse(dateStr)
        d.format(DateTimeFormatter.ofPattern("MMM d"))
    } catch (_: Exception) {
        dateStr
    }
}

fun formatWeekdayDate(dateStr: String): String {
    return try {
        val d = LocalDate.parse(dateStr)
        d.format(DateTimeFormatter.ofPattern("EEE, MMM d"))
    } catch (_: Exception) {
        dateStr
    }
}

fun formatDurationSeconds(seconds: Long): String {
    val s = seconds.coerceAtLeast(0L)
    val h = s / 3600
    val m = (s % 3600) / 60
    val sec = s % 60
    return if (h > 0) String.format(java.util.Locale.US, "%dh %02dm %02ds", h, m, sec)
    else String.format(java.util.Locale.US, "%02d:%02d", m, sec)
}

fun formatMinutesCompact(minutes: Int): String {
    val h = minutes / 60
    val m = minutes % 60
    return when {
        h > 0 && m > 0 -> "${h}h ${m}m"
        h > 0 -> "${h}h"
        else -> "${m}m"
    }
}
