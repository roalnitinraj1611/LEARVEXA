package com.focusstudy.core.database

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "user_profiles")
data class UserProfileEntity(
    @PrimaryKey val id: String,
    val fullName: String,
    val examGoal: String,
    val examDateIso: String,
    val dailyStudyTargetMinutes: Int,
    val preferredWakeTime: String,
    val amoledPureBlack: Boolean,
    val createdAtIso: String
)

@Entity(tableName = "subjects")
data class SubjectEntity(
    @PrimaryKey val id: String,
    val name: String,
    val code: String,
    val accentHex: String,
    val weeklyTargetHours: Int
)

@Entity(tableName = "timetable_entries")
data class TimetableEntryEntity(
    @PrimaryKey val id: String,
    val subjectId: String,
    val title: String,
    val dayOfWeek: String,
    val startTime: String,
    val endTime: String,
    val breakMinutes: Int,
    val studyTarget: String,
    val revisionReminder: Boolean,
    val sessionNotification: Boolean,
    val status: String,
    val orderIndex: Int
)

@Entity(tableName = "focus_sessions")
data class FocusSessionEntity(
    @PrimaryKey val id: String,
    val subjectId: String,
    val studyTarget: String,
    val mode: String,
    val plannedMinutes: Int,
    val actualMinutes: Int,
    val startTimeIso: String,
    val endTimeIso: String?,
    val status: String,
    val interruptions: Int,
    val notes: String?
)

@Entity(tableName = "alarm_configurations")
data class AlarmConfigurationEntity(
    @PrimaryKey val id: String,
    val label: String,
    val time: String,
    val enabled: Boolean,
    val repeatDaysCsv: String,
    val dismissMethod: String, // "normal" or "qr"
    val challengesEnabled: Boolean,
    val enableMath: Boolean,
    val enableMemory: Boolean,
    val enableQr: Boolean,
    val difficulty: String,
    val soundId: String,
    val vibration: Boolean,
    val vibrationMode: String, // "strong", "continuous", or "pulse"
    val alertMode: String, // "sound_vibration" or "vibration_only"
    val backupAlarmEnabled: Boolean,
    val backupDelayMinutes: Int,
    val registeredQrPayload: String
)

@Entity(tableName = "alarm_history")
data class AlarmHistoryEntity(
    @PrimaryKey val id: String,
    val alarmId: String,
    val alarmLabel: String,
    val triggeredAtIso: String,
    val dismissedAtIso: String,
    val mathScore: String,
    val memoryLevelReached: Int,
    val qrVerified: Boolean,
    val outcome: String
)

@Entity(tableName = "pdf_documents")
data class PdfDocumentEntity(
    @PrimaryKey val id: String,
    val title: String,
    val safUriString: String,
    val fileSizeBytes: Long,
    val subjectId: String,
    val totalPages: Int,
    val addedAtIso: String,
    val lastOpenedAtIso: String
)

@Entity(tableName = "pdf_progress")
data class PdfProgressEntity(
    @PrimaryKey val documentId: String,
    val lastReadPage: Int,
    val bookmarksCsv: String,
    val pagesReadCount: Int,
    val updatedAtIso: String
)

@Entity(tableName = "study_notes")
data class StudyNoteEntity(
    @PrimaryKey val id: String,
    val subjectId: String,
    val documentId: String?,
    val pageNumber: Int?,
    val title: String,
    val content: String,
    val createdAtIso: String,
    val updatedAtIso: String
)

@Entity(tableName = "daily_targets")
data class DailyTargetEntity(
    @PrimaryKey val dateIso: String,
    val targetMinutes: Int,
    val completedMinutes: Int,
    val pagesTarget: Int,
    val pagesCompleted: Int
)

@Entity(tableName = "analytics_records")
data class AnalyticsRecordEntity(
    @PrimaryKey val dateIso: String,
    val studyMinutes: Int,
    val completedSessions: Int,
    val interruptedSessions: Int,
    val pdfPagesRead: Int,
    val alarmsCompleted: Int
)

@Entity(
    tableName = "library_attendance",
    indices = [Index(value = ["attendanceDate"], unique = true)]
)
data class LibraryAttendanceEntity(
    @PrimaryKey val attendanceId: String,
    val attendanceDate: String, // YYYY-MM-DD (Strict UNIQUE constraint)
    val checkInTimestamp: Long,
    val checkOutTimestamp: Long?,
    val durationSeconds: Long,
    val attendanceStatus: String, // CHECKED_IN, FULL_DAY, HALF_DAY, PRESENT, ABSENT_INCOMPLETE
    val missingCheckOut: Boolean,
    val correctionNote: String?,
    val createdAt: String,
    val updatedAt: String
)

@Entity(tableName = "calculation_history")
data class CalculationHistoryEntity(
    @PrimaryKey val id: String,
    val expression: String,
    val result: String,
    val angleMode: String, // DEG or RAD
    val timestampIso: String
)

@Entity(tableName = "resume_profiles")
data class ResumeProfileEntity(
    @PrimaryKey val id: String,
    val profileTitle: String,
    val templateId: String,
    val payloadJson: String,
    val updatedAtIso: String
)

@Entity(tableName = "govt_photo_presets")
data class GovtPhotoPresetEntity(
    @PrimaryKey val id: String,
    val name: String,
    val kind: String, // PHOTO, SIGNATURE, DOCUMENT
    val widthPx: Int,
    val heightPx: Int,
    val targetKb: Int,
    val notes: String
)

@Entity(tableName = "job_documents")
data class JobDocumentEntity(
    @PrimaryKey val id: String,
    val title: String,
    val category: String,
    val fileUriString: String,
    val mimeType: String,
    val sizeBytes: Long,
    val createdAtIso: String,
    val updatedAtIso: String
)

@Entity(tableName = "application_checklist")
data class ApplicationChecklistEntity(
    @PrimaryKey val id: String,
    val title: String,
    val category: String,
    val completed: Boolean,
    val notes: String,
    val orderIndex: Int
)

