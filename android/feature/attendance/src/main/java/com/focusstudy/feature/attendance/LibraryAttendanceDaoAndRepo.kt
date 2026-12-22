package com.focusstudy.feature.attendance

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import com.focusstudy.core.database.LibraryAttendanceEntity
import kotlinx.coroutines.flow.Flow
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

/**
 * Room DAO and Transactional Repository enforcing the strict
 * one-session-per-calendar-day Library Attendance rule:
 *   - Attendance Status becomes PRESENT immediately on Mark Attendance / Check-In
 *   - Library Duration Categories are tracked separately:
 *       0..<4h  -> TIME_PASS
 *       4..<6h  -> HALF_DAY
 *       6..<8h  -> FULL_DAY
 *       >= 8h   -> EXTENDED_STUDY
 */
@Dao
interface LibraryAttendanceDao {
    @Query("SELECT * FROM library_attendance WHERE attendanceDate = :date LIMIT 1")
    suspend fun getByDate(date: String): LibraryAttendanceEntity?

    @Query("SELECT * FROM library_attendance ORDER BY attendanceDate DESC")
    fun observeAll(): Flow<List<LibraryAttendanceEntity>>

    @Query("SELECT * FROM library_attendance ORDER BY attendanceDate DESC")
    suspend fun getAll(): List<LibraryAttendanceEntity>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertStrict(entity: LibraryAttendanceEntity)

    @Update
    suspend fun update(entity: LibraryAttendanceEntity)

    @Transaction
    suspend fun checkInOncePerDay(
        todayDate: String,
        nowMillis: Long
    ): Result<LibraryAttendanceEntity> {
        val existing = getByDate(todayDate)
        if (existing != null) {
            return Result.failure(
                IllegalStateException("Attendance session already exists for $todayDate")
            )
        }
        val nowIso = Instant.ofEpochMilli(nowMillis).toString()
        val record = LibraryAttendanceEntity(
            attendanceId = "att_${UUID.randomUUID()}",
            attendanceDate = todayDate,
            checkInTimestamp = nowMillis,
            checkOutTimestamp = null,
            durationSeconds = 0L,
            attendanceStatus = "PRESENT",
            missingCheckOut = false,
            correctionNote = null,
            createdAt = nowIso,
            updatedAt = nowIso
        )
        insertStrict(record)
        return Result.success(record)
    }

    @Transaction
    suspend fun checkOutToday(
        todayDate: String,
        nowMillis: Long,
        halfDayMinSeconds: Long = 14_400L,
        fullDayMinSeconds: Long = 21_600L,
        extendedMinSeconds: Long = 28_800L
    ): Result<LibraryAttendanceEntity> {
        val existing = getByDate(todayDate)
            ?: return Result.failure(IllegalStateException("No attendance found for $todayDate"))
        if (existing.checkOutTimestamp != null) {
            return Result.failure(IllegalStateException("Session already checked out for $todayDate"))
        }
        val durationSecs = ((nowMillis - existing.checkInTimestamp) / 1000L).coerceAtLeast(0L)
        classifyDurationCategory(durationSecs, halfDayMinSeconds, fullDayMinSeconds, extendedMinSeconds)
        val updated = existing.copy(
            checkOutTimestamp = nowMillis,
            durationSeconds = durationSecs,
            attendanceStatus = "PRESENT",
            missingCheckOut = false,
            updatedAt = Instant.ofEpochMilli(nowMillis).toString()
        )
        update(updated)
        return Result.success(updated)
    }

    @Transaction
    suspend fun applyManualCheckOutCorrection(
        date: String,
        correctedCheckOutMillis: Long,
        correctionNote: String,
        halfDayMinSeconds: Long = 14_400L,
        fullDayMinSeconds: Long = 21_600L,
        extendedMinSeconds: Long = 28_800L
    ): Result<LibraryAttendanceEntity> {
        val existing = getByDate(date)
            ?: return Result.failure(IllegalStateException("No record for $date"))
        if (correctedCheckOutMillis <= existing.checkInTimestamp) {
            return Result.failure(IllegalArgumentException("Check-out must be after check-in"))
        }
        val durationSecs = ((correctedCheckOutMillis - existing.checkInTimestamp) / 1000L).coerceAtLeast(0L)
        classifyDurationCategory(durationSecs, halfDayMinSeconds, fullDayMinSeconds, extendedMinSeconds)
        val updated = existing.copy(
            checkOutTimestamp = correctedCheckOutMillis,
            durationSeconds = durationSecs,
            attendanceStatus = "PRESENT",
            missingCheckOut = false,
            correctionNote = correctionNote.ifBlank { "User-corrected check-out" },
            updatedAt = Instant.now().toString()
        )
        update(updated)
        return Result.success(updated)
    }

    companion object {
        fun classifyDurationCategory(
            durationSeconds: Long,
            halfDayMinSeconds: Long = 14_400L,
            fullDayMinSeconds: Long = 21_600L,
            extendedMinSeconds: Long = 28_800L
        ): String = when {
            durationSeconds >= extendedMinSeconds -> "EXTENDED_STUDY"
            durationSeconds >= fullDayMinSeconds -> "FULL_DAY"
            durationSeconds >= halfDayMinSeconds -> "HALF_DAY"
            else -> "TIME_PASS"
        }

        fun calculateStreak(
            records: List<LibraryAttendanceEntity>,
            weeklyOffDays: Set<String> = emptySet(),
            holidayDates: Set<String> = emptySet(),
            today: LocalDate = LocalDate.now()
        ): Pair<Int, Int> {
            val byDate = records.associateBy { it.attendanceDate }
            var currentStreak = 0
            var cursor = today
            val todayStr = today.toString()
            if (byDate[todayStr] == null) {
                cursor = today.minusDays(1)
            }
            for (i in 0..365) {
                val dateStr = cursor.toString()
                val rec = byDate[dateStr]
                val isQualified = rec != null
                val dayCode = cursor.dayOfWeek.name.take(3).lowercase().replaceFirstChar { it.uppercase() }
                val isExempt = holidayDates.contains(dateStr) || weeklyOffDays.contains(dayCode)
                if (isQualified) {
                    currentStreak++
                    cursor = cursor.minusDays(1)
                } else if (isExempt) {
                    cursor = cursor.minusDays(1)
                } else {
                    break
                }
            }

            // Longest streak scan across sorted dates
            val sortedDates = byDate.keys.sorted()
            var longest = currentStreak
            var run = 0
            var prevDate: LocalDate? = null
            for (dStr in sortedDates) {
                val d = LocalDate.parse(dStr)
                run = if (prevDate != null && prevDate.plusDays(1) == d) run + 1 else 1
                if (run > longest) longest = run
                prevDate = d
            }
            return currentStreak to longest
        }

        fun exportCsv(records: List<LibraryAttendanceEntity>): String {
            val header = "attendance_date,check_in_epoch_ms,check_out_epoch_ms,duration_seconds,status,missing_checkout,correction_note"
            val rows = records.sortedByDescending { it.attendanceDate }.map { r ->
                val note = (r.correctionNote ?: "").replace("\"", "\"\"")
                "${r.attendanceDate},${r.checkInTimestamp},${r.checkOutTimestamp ?: ""},${r.durationSeconds},${r.attendanceStatus},${r.missingCheckOut},\"$note\""
            }
            return (listOf(header) + rows).joinToString("\n")
        }
    }
}
