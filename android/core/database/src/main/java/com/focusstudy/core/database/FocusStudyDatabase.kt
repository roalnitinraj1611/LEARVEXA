package com.focusstudy.core.database

import androidx.room.Database
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [
        UserProfileEntity::class,
        SubjectEntity::class,
        TimetableEntryEntity::class,
        FocusSessionEntity::class,
        AlarmConfigurationEntity::class,
        AlarmHistoryEntity::class,
        PdfDocumentEntity::class,
        PdfProgressEntity::class,
        StudyNoteEntity::class,
        DailyTargetEntity::class,
        AnalyticsRecordEntity::class,
        LibraryAttendanceEntity::class,
        CalculationHistoryEntity::class,
        ResumeProfileEntity::class,
        GovtPhotoPresetEntity::class,
        JobDocumentEntity::class,
        ApplicationChecklistEntity::class
    ],
    version = 4,
    exportSchema = true
)
abstract class FocusStudyDatabase : RoomDatabase() {
    abstract fun userProfileDao(): UserProfileDao
    abstract fun subjectDao(): SubjectDao
    abstract fun timetableDao(): TimetableDao
    abstract fun focusSessionDao(): FocusSessionDao
    abstract fun alarmDao(): AlarmDao
    abstract fun pdfDao(): PdfDao
    abstract fun analyticsDao(): AnalyticsDao
    abstract fun calculationHistoryDao(): CalculationHistoryDao
    abstract fun jobUtilityDao(): JobUtilityDao

    companion object {
        const val DATABASE_NAME = "focus_study_local.db"

        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `library_attendance` (
                        `attendanceId` TEXT NOT NULL,
                        `attendanceDate` TEXT NOT NULL,
                        `checkInTimestamp` INTEGER NOT NULL,
                        `checkOutTimestamp` INTEGER,
                        `durationSeconds` INTEGER NOT NULL,
                        `attendanceStatus` TEXT NOT NULL,
                        `missingCheckOut` INTEGER NOT NULL DEFAULT 0,
                        `correctionNote` TEXT,
                        `createdAt` TEXT NOT NULL,
                        `updatedAt` TEXT NOT NULL,
                        PRIMARY KEY(`attendanceId`)
                    )
                    """.trimIndent()
                )
                db.execSQL(
                    "CREATE UNIQUE INDEX IF NOT EXISTS `index_library_attendance_attendanceDate` ON `library_attendance` (`attendanceDate`)"
                )
            }
        }

        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `calculation_history` (
                        `id` TEXT NOT NULL,
                        `expression` TEXT NOT NULL,
                        `result` TEXT NOT NULL,
                        `angleMode` TEXT NOT NULL,
                        `timestampIso` TEXT NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
            }
        }

        val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `resume_profiles` (
                        `id` TEXT NOT NULL,
                        `profileTitle` TEXT NOT NULL,
                        `templateId` TEXT NOT NULL,
                        `payloadJson` TEXT NOT NULL,
                        `updatedAtIso` TEXT NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `govt_photo_presets` (
                        `id` TEXT NOT NULL,
                        `name` TEXT NOT NULL,
                        `kind` TEXT NOT NULL,
                        `widthPx` INTEGER NOT NULL,
                        `heightPx` INTEGER NOT NULL,
                        `targetKb` INTEGER NOT NULL,
                        `notes` TEXT NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `job_documents` (
                        `id` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `category` TEXT NOT NULL,
                        `fileUriString` TEXT NOT NULL,
                        `mimeType` TEXT NOT NULL,
                        `sizeBytes` INTEGER NOT NULL,
                        `createdAtIso` TEXT NOT NULL,
                        `updatedAtIso` TEXT NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `application_checklist` (
                        `id` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `category` TEXT NOT NULL,
                        `completed` INTEGER NOT NULL DEFAULT 0,
                        `notes` TEXT NOT NULL,
                        `orderIndex` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
            }
        }
    }
}
