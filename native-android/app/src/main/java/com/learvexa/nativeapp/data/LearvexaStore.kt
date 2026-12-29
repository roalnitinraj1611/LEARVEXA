package com.learvexa.nativeapp.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class LearvexaStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun load(): AppState {
        val raw = prefs.getString(KEY_STATE, null) ?: return AppState()
        return try {
            decodeState(JSONObject(raw))
        } catch (_: Exception) {
            AppState()
        }
    }

    fun save(state: AppState) {
        val json = encodeState(state).toString()
        prefs.edit().putString(KEY_STATE, json).apply()
    }

    private fun encodeState(state: AppState): JSONObject {
        val root = JSONObject()
        root.put("darkMode", state.darkMode)
        root.put("dailyTargetMinutes", state.dailyTargetMinutes)
        root.put("waterGoalMl", state.waterGoalMl)
        root.put("focusWallpaperId", state.focusWallpaperId)
        if (!state.focusCustomWallpaperPath.isNullOrBlank()) {
            root.put("focusCustomWallpaperPath", state.focusCustomWallpaperPath)
        }
        root.put("appBlockerEnabled", state.appBlockerEnabled)
        val blockedArr = JSONArray()
        state.blockedAppPackages.forEach { blockedArr.put(it) }
        root.put("blockedAppPackages", blockedArr)

        val subjectsArr = JSONArray()
        state.subjects.forEach {
            subjectsArr.put(JSONObject().put("name", it.name).put("colorHex", it.colorHex))
        }
        root.put("subjects", subjectsArr)

        val sessionsArr = JSONArray()
        state.focusSessions.forEach {
            sessionsArr.put(
                JSONObject()
                    .put("id", it.id)
                    .put("subjectName", it.subjectName)
                    .put("taskTitle", it.taskTitle)
                    .put("mode", it.mode.name)
                    .put("durationMinutes", it.durationMinutes)
                    .put("completedAtMillis", it.completedAtMillis)
                    .put("dateStr", it.dateStr)
            )
        }
        root.put("focusSessions", sessionsArr)

        state.activePlan?.let { plan ->
            val pObj = JSONObject()
            pObj.put("id", plan.id)
            pObj.put("title", plan.title)
            pObj.put("totalDays", plan.totalDays)
            pObj.put("startDateStr", plan.startDateStr)
            pObj.put("dailyTargetHours", plan.dailyTargetHours)

            val pSubs = JSONArray()
            plan.subjects.forEach {
                pSubs.put(JSONObject().put("name", it.name).put("colorHex", it.colorHex))
            }
            pObj.put("subjects", pSubs)

            val daysArr = JSONArray()
            plan.days.forEach { day ->
                val dObj = JSONObject()
                dObj.put("dayNumber", day.dayNumber)
                dObj.put("dateStr", day.dateStr)
                val tasksArr = JSONArray()
                day.tasks.forEach { t ->
                    tasksArr.put(
                        JSONObject()
                            .put("id", t.id)
                            .put("subjectName", t.subjectName)
                            .put("colorHex", t.colorHex)
                            .put("topic", t.topic)
                            .put("durationMinutes", t.durationMinutes)
                            .put("taskType", t.taskType.name)
                            .put("completed", t.completed)
                    )
                }
                dObj.put("tasks", tasksArr)
                daysArr.put(dObj)
            }
            pObj.put("days", daysArr)
            root.put("activePlan", pObj)
        }

        val alarmsArr = JSONArray()
        state.alarms.forEach { a ->
            val rep = JSONArray()
            a.repeatDays.forEach { rep.put(it) }
            alarmsArr.put(
                JSONObject()
                    .put("id", a.id)
                    .put("label", a.label)
                    .put("hour", a.hour)
                    .put("minute", a.minute)
                    .put("enabled", a.enabled)
                    .put("repeatDays", rep)
                    .put("mathChallenge", a.mathChallenge)
                    .put("snoozeMinutes", a.snoozeMinutes)
            )
        }
        root.put("alarms", alarmsArr)

        val attArr = JSONArray()
        state.attendance.forEach { r ->
            val obj = JSONObject()
                .put("dateStr", r.dateStr)
                .put("checkInMillis", r.checkInMillis)
            if (r.checkOutMillis != null) obj.put("checkOutMillis", r.checkOutMillis)
            attArr.put(obj)
        }
        root.put("attendance", attArr)

        val ttArr = JSONArray()
        state.timetable.forEach { s ->
            ttArr.put(
                JSONObject()
                    .put("id", s.id)
                    .put("dayOfWeek", s.dayOfWeek)
                    .put("subjectName", s.subjectName)
                    .put("topic", s.topic)
                    .put("startHour", s.startHour)
                    .put("startMinute", s.startMinute)
                    .put("endHour", s.endHour)
                    .put("endMinute", s.endMinute)
                    .put("colorHex", s.colorHex)
            )
        }
        root.put("timetable", ttArr)

        val calcArr = JSONArray()
        state.calcHistory.forEach { c ->
            calcArr.put(
                JSONObject()
                    .put("id", c.id)
                    .put("category", c.category)
                    .put("correct", c.correct)
                    .put("total", c.total)
                    .put("durationSeconds", c.durationSeconds)
                    .put("dateStr", c.dateStr)
            )
        }
        root.put("calcHistory", calcArr)

        val tapeArr = JSONArray()
        state.calcTape.takeLast(30).forEach { tapeArr.put(it) }
        root.put("calcTape", tapeArr)

        val examArr = JSONArray()
        state.examHistory.forEach { e ->
            examArr.put(
                JSONObject()
                    .put("id", e.id)
                    .put("title", e.title)
                    .put("totalQuestions", e.totalQuestions)
                    .put("rightCount", e.rightCount)
                    .put("wrongCount", e.wrongCount)
                    .put("unattemptedCount", e.unattemptedCount)
                    .put("score", e.score)
                    .put("maxScore", e.maxScore)
                    .put("durationSeconds", e.durationSeconds)
                    .put("dateStr", e.dateStr)
            )
        }
        root.put("examHistory", examArr)

        val vitalArr = JSONArray()
        state.vitalLogs.forEach { v ->
            val hArr = JSONArray()
            v.habitsDone.forEach { hArr.put(it) }
            vitalArr.put(
                JSONObject()
                    .put("dateStr", v.dateStr)
                    .put("waterMl", v.waterMl)
                    .put("sleepHours", v.sleepHours.toDouble())
                    .put("habitsDone", hArr)
            )
        }
        root.put("vitalLogs", vitalArr)

        return root
    }

    private fun decodeState(root: JSONObject): AppState {
        val subjects = buildList {
            val arr = root.optJSONArray("subjects")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(SubjectItem(o.getString("name"), o.getLong("colorHex")))
                }
            }
        }.ifEmpty { DefaultSubjects }

        val sessions = buildList {
            val arr = root.optJSONArray("focusSessions")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val mode = runCatching { FocusMode.valueOf(o.getString("mode")) }
                        .getOrDefault(FocusMode.STRICT)
                    add(
                        FocusSessionRecord(
                            id = o.getString("id"),
                            subjectName = o.getString("subjectName"),
                            taskTitle = o.optString("taskTitle", ""),
                            mode = mode,
                            durationMinutes = o.getInt("durationMinutes"),
                            completedAtMillis = o.getLong("completedAtMillis"),
                            dateStr = o.getString("dateStr")
                        )
                    )
                }
            }
        }

        val planObj = root.optJSONObject("activePlan")
        val activePlan = planObj?.let { p ->
            val pSubs = buildList {
                val arr = p.optJSONArray("subjects")
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val o = arr.getJSONObject(i)
                        add(SubjectItem(o.getString("name"), o.getLong("colorHex")))
                    }
                }
            }
            val days = buildList {
                val arr = p.optJSONArray("days")
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val d = arr.getJSONObject(i)
                        val tasks = buildList {
                            val tArr = d.optJSONArray("tasks")
                            if (tArr != null) {
                                for (j in 0 until tArr.length()) {
                                    val t = tArr.getJSONObject(j)
                                    val tt = runCatching {
                                        StudyTaskType.valueOf(t.optString("taskType", "STUDY"))
                                    }.getOrDefault(StudyTaskType.STUDY)
                                    add(
                                        StudyPlanTask(
                                            id = t.getString("id"),
                                            subjectName = t.getString("subjectName"),
                                            colorHex = t.optLong("colorHex", SubjectPalette[0]),
                                            topic = t.optString("topic", ""),
                                            durationMinutes = t.optInt("durationMinutes", 60),
                                            taskType = tt,
                                            completed = t.optBoolean("completed", false)
                                        )
                                    )
                                }
                            }
                        }
                        add(
                            StudyPlanDay(
                                dayNumber = d.getInt("dayNumber"),
                                dateStr = d.getString("dateStr"),
                                tasks = tasks
                            )
                        )
                    }
                }
            }
            StudyPlan(
                id = p.getString("id"),
                title = p.getString("title"),
                totalDays = p.getInt("totalDays"),
                startDateStr = p.getString("startDateStr"),
                dailyTargetHours = p.optInt("dailyTargetHours", 6),
                subjects = pSubs.ifEmpty { DefaultSubjects },
                days = days
            )
        }

        val alarms = buildList {
            val arr = root.optJSONArray("alarms")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val rep = buildSet {
                        val rArr = o.optJSONArray("repeatDays")
                        if (rArr != null) {
                            for (j in 0 until rArr.length()) add(rArr.getInt(j))
                        }
                    }
                    add(
                        AlarmItem(
                            id = o.getString("id"),
                            label = o.optString("label", "Wake Up"),
                            hour = o.getInt("hour"),
                            minute = o.getInt("minute"),
                            enabled = o.optBoolean("enabled", true),
                            repeatDays = rep,
                            mathChallenge = o.optBoolean("mathChallenge", true),
                            snoozeMinutes = o.optInt("snoozeMinutes", 5)
                        )
                    )
                }
            }
        }

        val attendance = buildList {
            val arr = root.optJSONArray("attendance")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(
                        AttendanceRecord(
                            dateStr = o.getString("dateStr"),
                            checkInMillis = o.getLong("checkInMillis"),
                            checkOutMillis = if (o.has("checkOutMillis")) o.getLong("checkOutMillis") else null
                        )
                    )
                }
            }
        }

        val timetable = buildList {
            val arr = root.optJSONArray("timetable")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(
                        TimetableSlot(
                            id = o.getString("id"),
                            dayOfWeek = o.optInt("dayOfWeek", 1),
                            subjectName = o.optString("subjectName", "Study"),
                            topic = o.optString("topic", ""),
                            startHour = o.optInt("startHour", 8),
                            startMinute = o.optInt("startMinute", 0),
                            endHour = o.optInt("endHour", 9),
                            endMinute = o.optInt("endMinute", 0),
                            colorHex = o.optLong("colorHex", SubjectPalette[0])
                        )
                    )
                }
            }
        }

        val calcHistory = buildList {
            val arr = root.optJSONArray("calcHistory")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(
                        CalcDrillRecord(
                            id = o.getString("id"),
                            category = o.optString("category", "Mixed"),
                            correct = o.optInt("correct", 0),
                            total = o.optInt("total", 0),
                            durationSeconds = o.optInt("durationSeconds", 0),
                            dateStr = o.optString("dateStr", todayDateStr())
                        )
                    )
                }
            }
        }

        val calcTape = buildList {
            val arr = root.optJSONArray("calcTape")
            if (arr != null) {
                for (i in 0 until arr.length()) add(arr.getString(i))
            }
        }

        val examHistory = buildList {
            val arr = root.optJSONArray("examHistory")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(
                        ExamRecord(
                            id = o.getString("id"),
                            title = o.optString("title", "Mock Test"),
                            totalQuestions = o.optInt("totalQuestions", 0),
                            rightCount = o.optInt("rightCount", 0),
                            wrongCount = o.optInt("wrongCount", 0),
                            unattemptedCount = o.optInt("unattemptedCount", 0),
                            score = o.optDouble("score", 0.0),
                            maxScore = o.optDouble("maxScore", 0.0),
                            durationSeconds = o.optInt("durationSeconds", 0),
                            dateStr = o.optString("dateStr", todayDateStr())
                        )
                    )
                }
            }
        }

        val vitalLogs = buildList {
            val arr = root.optJSONArray("vitalLogs")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val habits = buildSet {
                        val hArr = o.optJSONArray("habitsDone")
                        if (hArr != null) {
                            for (j in 0 until hArr.length()) add(hArr.getString(j))
                        }
                    }
                    add(
                        VitalDayLog(
                            dateStr = o.getString("dateStr"),
                            waterMl = o.optInt("waterMl", 0),
                            sleepHours = o.optDouble("sleepHours", 7.0).toFloat(),
                            habitsDone = habits
                        )
                    )
                }
            }
        }

        val blockedAppPackages = if (root.has("blockedAppPackages")) {
            buildSet {
                val bArr = root.optJSONArray("blockedAppPackages")
                if (bArr != null) {
                    for (i in 0 until bArr.length()) {
                        val pkg = bArr.optString(i, "")
                        if (pkg.isNotBlank()) add(pkg)
                    }
                }
            }
        } else {
            DefaultBlockedAppPackages
        }

        return AppState(
            darkMode = root.optBoolean("darkMode", true),
            dailyTargetMinutes = root.optInt("dailyTargetMinutes", 360),
            subjects = subjects,
            focusSessions = sessions,
            activePlan = activePlan,
            alarms = alarms,
            attendance = attendance,
            timetable = timetable,
            calcHistory = calcHistory,
            calcTape = calcTape,
            examHistory = examHistory,
            vitalLogs = vitalLogs,
            waterGoalMl = root.optInt("waterGoalMl", 3000),
            focusWallpaperId = root.optString("focusWallpaperId", "default").ifBlank { "default" },
            focusCustomWallpaperPath = root.optString("focusCustomWallpaperPath", "").ifBlank { null },
            appBlockerEnabled = root.optBoolean("appBlockerEnabled", true),
            blockedAppPackages = blockedAppPackages
        )
    }

    companion object {
        private const val PREFS_NAME = "learvexa_native_store"
        private const val KEY_STATE = "app_state_v1"
    }
}
