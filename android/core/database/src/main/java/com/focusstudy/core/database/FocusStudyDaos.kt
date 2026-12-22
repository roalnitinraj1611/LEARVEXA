package com.focusstudy.core.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface UserProfileDao {
    @Query("SELECT * FROM user_profiles LIMIT 1")
    fun observeProfile(): Flow<UserProfileEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(profile: UserProfileEntity)
}

@Dao
interface SubjectDao {
    @Query("SELECT * FROM subjects ORDER BY name ASC")
    fun observeAll(): Flow<List<SubjectEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(subject: SubjectEntity)

    @Query("DELETE FROM subjects WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface TimetableDao {
    @Query("SELECT * FROM timetable_entries ORDER BY orderIndex ASC, startTime ASC")
    fun observeAll(): Flow<List<TimetableEntryEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: TimetableEntryEntity)

    @Update
    suspend fun update(entry: TimetableEntryEntity)

    @Query("DELETE FROM timetable_entries WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface FocusSessionDao {
    @Query("SELECT * FROM focus_sessions ORDER BY startTimeIso DESC")
    fun observeAll(): Flow<List<FocusSessionEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(session: FocusSessionEntity)
}

@Dao
interface AlarmDao {
    @Query("SELECT * FROM alarm_configurations ORDER BY time ASC")
    fun observeAlarms(): Flow<List<AlarmConfigurationEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAlarm(alarm: AlarmConfigurationEntity)

    @Query("DELETE FROM alarm_configurations WHERE id = :id")
    suspend fun deleteAlarm(id: String)

    @Query("SELECT * FROM alarm_history ORDER BY triggeredAtIso DESC LIMIT 50")
    fun observeHistory(): Flow<List<AlarmHistoryEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertHistory(entry: AlarmHistoryEntity)
}

@Dao
interface PdfDao {
    @Query("SELECT * FROM pdf_documents ORDER BY addedAtIso DESC")
    fun observeDocuments(): Flow<List<PdfDocumentEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDocument(doc: PdfDocumentEntity)

    @Query("DELETE FROM pdf_documents WHERE id = :id")
    suspend fun deleteDocument(id: String)

    @Query("SELECT * FROM pdf_progress WHERE documentId = :docId")
    fun observeProgress(docId: String): Flow<PdfProgressEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProgress(progress: PdfProgressEntity)

    @Query("SELECT * FROM study_notes ORDER BY updatedAtIso DESC")
    fun observeNotes(): Flow<List<StudyNoteEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertNote(note: StudyNoteEntity)
}

@Dao
interface AnalyticsDao {
    @Query("SELECT * FROM analytics_records ORDER BY dateIso DESC")
    fun observeRecords(): Flow<List<AnalyticsRecordEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertRecord(record: AnalyticsRecordEntity)
}

@Dao
interface CalculationHistoryDao {
    @Query("SELECT * FROM calculation_history ORDER BY timestampIso DESC LIMIT 100")
    fun observeRecent(): Flow<List<CalculationHistoryEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(item: CalculationHistoryEntity)

    @Query("DELETE FROM calculation_history")
    suspend fun clearAll()
}

@Dao
interface JobUtilityDao {
    @Query("SELECT * FROM resume_profiles ORDER BY updatedAtIso DESC")
    fun observeResumes(): Flow<List<ResumeProfileEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertResume(resume: ResumeProfileEntity)

    @Query("DELETE FROM resume_profiles WHERE id = :id")
    suspend fun deleteResume(id: String)

    @Query("SELECT * FROM govt_photo_presets ORDER BY name ASC")
    fun observePresets(): Flow<List<GovtPhotoPresetEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPreset(preset: GovtPhotoPresetEntity)

    @Query("DELETE FROM govt_photo_presets WHERE id = :id")
    suspend fun deletePreset(id: String)

    @Query("SELECT * FROM job_documents ORDER BY updatedAtIso DESC")
    fun observeJobDocuments(): Flow<List<JobDocumentEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertJobDocument(doc: JobDocumentEntity)

    @Query("DELETE FROM job_documents WHERE id = :id")
    suspend fun deleteJobDocument(id: String)

    @Query("SELECT * FROM application_checklist ORDER BY orderIndex ASC")
    fun observeChecklist(): Flow<List<ApplicationChecklistEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertChecklistItem(item: ApplicationChecklistEntity)

    @Query("DELETE FROM application_checklist WHERE id = :id")
    suspend fun deleteChecklistItem(id: String)
}

