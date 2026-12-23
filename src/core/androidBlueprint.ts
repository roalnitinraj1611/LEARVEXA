export interface AndroidSourceFile {
  path: string;
  module: string;
  summary: string;
  code: string;
}

export const ANDROID_BLUEPRINT_FILES: AndroidSourceFile[] = [
  {
    path: 'android/settings.gradle.kts',
    module: 'Root Project',
    summary:
      'Multi-module Gradle topology: :app, :core (designsystem, database, common), and 10 independent :feature modules including :feature:attendance, :feature:calculator, and :feature:jobutility.',
    code: `rootProject.name = "LEARVEXA"
include(":app", ":core:designsystem", ":core:database", ":core:common")
include(":feature:dashboard", ":feature:focus", ":feature:alarm", ":feature:pdf")
include(":feature:timetable", ":feature:attendance", ":feature:calculator")
include(":feature:analytics", ":feature:settings", ":feature:jobutility")`,
  },
  {
    path: 'android/app/build.gradle.kts',
    module: ':app (Debug & Release APK)',
    summary:
      'Complete Debug & Release APK build configuration (applicationId com.learvexa.app, versionName 2.0.0, versionCode 2, minSdk 26, targetSdk 35, ProGuard, keystore signing, Compose BOM, Room, DataStore, and WorkManager).',
    code: `defaultConfig {
    applicationId = "com.learvexa.app"
    minSdk = 26
    targetSdk = 35
    versionCode = 2
    versionName = "2.0.0"
}
buildTypes {
    debug {
        applicationIdSuffix = ".debug"
        versionNameSuffix = "-debug"
        isDebuggable = true
    }
    release {
        isMinifyEnabled = true
        isShrinkResources = true
        proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        if (keystorePropertiesFile.exists()) signingConfig = signingConfigs.getByName("release")
    }
}`,
  },
  {
    path: 'android/core/database/.../FocusStudyDatabase.kt',
    module: ':core:database',
    summary:
      'Room Database v4 with 17 @Entity models (including ResumeProfileEntity, GovtPhotoPresetEntity, JobDocumentEntity, ApplicationChecklistEntity), exported schemas, and MIGRATION_3_4.',
    code: `@Database(
    entities = [
        UserProfileEntity::class, SubjectEntity::class, TimetableEntryEntity::class,
        FocusSessionEntity::class, AlarmConfigurationEntity::class, AlarmHistoryEntity::class,
        PdfDocumentEntity::class, PdfProgressEntity::class, StudyNoteEntity::class,
        DailyTargetEntity::class, AnalyticsRecordEntity::class,
        LibraryAttendanceEntity::class, CalculationHistoryEntity::class,
        ResumeProfileEntity::class, GovtPhotoPresetEntity::class,
        JobDocumentEntity::class, ApplicationChecklistEntity::class
    ],
    version = 4,
    exportSchema = true
)
abstract class FocusStudyDatabase : RoomDatabase() { ... }`,
  },
  {
    path: 'android/feature/jobutility/.../ResumePdfGenerator.kt',
    module: ':feature:jobutility',
    summary:
      'Native A4 PdfDocument Resume Builder (5 templates) + DocxToPdfConverter (ZipInputStream + XmlPullParser), ImageProcessorUtils (KB compressor, white-bg signature, 2-on-1 A4 sheet), and PdfUtilitiesNative (pdfbox-android + PdfRenderer).',
    code: `object ResumePdfGenerator {
    fun generateA4Pdf(draft: ResumeDraft, outputFile: File): File {
        val document = PdfDocument()
        // A4 595x842 pt multi-page StaticLayout rendering; blank fields omitted cleanly
        return outputFile
    }
}`,
  },
  {
    path: 'android/feature/attendance/.../LibraryAttendanceDaoAndRepo.kt',
    module: ':feature:attendance',
    summary:
      'Room @Transaction attendance DAO enforcing UNIQUE attendanceDate constraint: immediate PRESENT on check-in, separate duration categories (<4h Time Pass, 4-6h Half Day, 6-8h Full Day, >=8h Extended Study), manual correction, streaks, and CSV export.',
    code: `fun classifyDurationCategory(
    durationSeconds: Long,
    halfDayMinSeconds: Long = 14_400L,   // 4h
    fullDayMinSeconds: Long = 21_600L,   // 6h
    extendedMinSeconds: Long = 28_800L   // 8h
): String = when {
    durationSeconds >= extendedMinSeconds -> "EXTENDED_STUDY"
    durationSeconds >= fullDayMinSeconds -> "FULL_DAY"
    durationSeconds >= halfDayMinSeconds -> "HALF_DAY"
    else -> "TIME_PASS"
}`,
  },
  {
    path: 'android/feature/calculator/.../BodmasCalculatorEngine.kt',
    module: ':feature:calculator',
    summary:
      '100% offline recursive-descent BODMAS + scientific expression evaluator (+, -, ×, ÷, %, ^, sin, cos, tan, log, ln, √, !, π, e, DEG/RAD).',
    code: `object BodmasCalculatorEngine {
    fun evaluate(rawInput: String, angleMode: AngleMode = AngleMode.DEG): CalcResult {
        val tokens = tokenize(cleaned)
        val withImplicit = insertImplicitMultiplication(tokens)
        // Recursive descent: Expression -> Term -> Power -> Unary -> Postfix -> Primary
        return CalcResult.Success(result, formatNumber(result))
    }
}`,
  },
  {
    path: 'android/feature/focus/.../KioskDevicePolicyManager.kt',
    module: ':feature:focus',
    summary:
      'Dedicated Device Lock Task integration using DevicePolicyManager. Checks isDeviceOwnerApp() honestly and preserves emergency dialer.',
    code: `fun inspectCompatibility(): KioskCompatibilityState {
    val isOwner = dpm.isDeviceOwnerApp(context.packageName)
    val lockTaskPermitted = isOwner && dpm.isLockTaskPermitted(context.packageName)
    return KioskCompatibilityState(isOwner, lockTaskPermitted, Build.VERSION.SDK_INT, ...)
}`,
  },
  {
    path: 'android/feature/alarm/.../ExactAlarmScheduler.kt',
    module: ':feature:alarm',
    summary:
      'Smart Alarm Pro exact scheduling via AlarmManager.setAlarmClock() / setExactAndAllowWhileIdle(), snooze 5/10/15m, gradual MediaPlayer volume ramp, VibrationEffect, full-screen intent, and BOOT_COMPLETED rescheduling.',
    code: `fun scheduleExact(alarm: AlarmConfigEntity, triggerAtMillis: Long): Boolean {
    if (!canScheduleExactAlarms()) return false
    val info = AlarmManager.AlarmClockInfo(triggerAtMillis, showActivityPendingIntent)
    alarmManager.setAlarmClock(info, alarmReceiverPendingIntent)
    return true
}
// Note: Android OS prevents BroadcastReceivers after manual Force Stop until app relaunch.`,
  },
  {
    path: 'android/feature/pdf/.../SafPdfRepository.kt',
    module: ':feature:pdf',
    summary:
      'Storage Access Framework (ACTION_OPEN_DOCUMENT) and native android.graphics.pdf.PdfRenderer local page renderer.',
    code: `fun renderPage(uri: Uri, pageIndex: Int, widthPx: Int): Bitmap {
    context.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
        PdfRenderer(pfd).use { renderer -> ... }
    }
}`,
  },
  {
    path: 'android/core/common/.../SettingsDataStore.kt',
    module: ':core:common',
    summary:
      'Jetpack DataStore Preferences repository storing AMOLED theme, notifications, and 4-tier attendance thresholds offline.',
    code: `val settingsFlow: Flow<AppSettingsSnapshot> = context.focusSettingsDataStore.data.map { prefs ->
    AppSettingsSnapshot(
        presentMinMinutes = prefs[Keys.PRESENT_MIN_MINUTES] ?: 240,
        halfDayMinMinutes = prefs[Keys.HALF_DAY_MIN_MINUTES] ?: 360,
        fullDayMinMinutes = prefs[Keys.FULL_DAY_MIN_MINUTES] ?: 480
    )
}`,
  },
];
