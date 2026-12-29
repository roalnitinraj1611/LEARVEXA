package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.EventNote
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Repeat
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.DefaultSubjects
import com.learvexa.nativeapp.data.StudyPlan
import com.learvexa.nativeapp.data.StudyPlanDay
import com.learvexa.nativeapp.data.StudyPlanTask
import com.learvexa.nativeapp.data.StudyTaskType
import com.learvexa.nativeapp.data.SubjectItem
import com.learvexa.nativeapp.data.SubjectPalette
import com.learvexa.nativeapp.data.formatMinutesCompact
import com.learvexa.nativeapp.data.formatShortDate
import com.learvexa.nativeapp.data.formatWeekdayDate
import com.learvexa.nativeapp.data.todayDateStr
import com.learvexa.nativeapp.ui.theme.AmberWarn
import com.learvexa.nativeapp.ui.theme.DangerRed
import java.time.LocalDate
import java.util.UUID

private data class DayDraftEntry(
    val selected: Boolean,
    val subject: SubjectItem,
    val topic: String = "",
    val durationMinutes: Int = 60,
    val taskType: StudyTaskType = StudyTaskType.STUDY
)

@Composable
fun StudyPlanScreen(
    state: AppState,
    onUpdatePlan: (StudyPlan?) -> Unit,
    onAddGlobalSubject: (SubjectItem) -> Unit,
    onStartFocusTask: (subjectName: String, taskTitle: String, durationMinutes: Int) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val today = remember { todayDateStr() }
    val activePlan = state.activePlan

    var activeTab by remember { mutableIntStateOf(0) } // 0 = Plan, 1 = Missed, 2 = Progress
    var selectedDayNumber by remember(activePlan?.id) {
        val initial = activePlan?.days?.firstOrNull { it.dateStr == today }?.dayNumber ?: 1
        mutableIntStateOf(initial)
    }

    var showSetupDialog by remember { mutableStateOf(false) }
    var preselectedSetupDays by remember { mutableIntStateOf(30) }
    var dayDialogNumber by remember { mutableStateOf<Int?>(null) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var showRenameDialog by remember { mutableStateOf(false) }

    fun createNewPlan(title: String, totalDays: Int, dailyHours: Int, subjects: List<SubjectItem>) {
        val safeDays = totalDays.coerceIn(1, 365)
        val start = LocalDate.now()
        val daysList = (1..safeDays).map { num ->
            StudyPlanDay(
                dayNumber = num,
                dateStr = start.plusDays((num - 1).toLong()).toString(),
                tasks = emptyList()
            )
        }
        val cleanTitle = title.trim().ifEmpty { "$safeDays-Day Study Plan" }
        val newPlan = StudyPlan(
            title = cleanTitle,
            totalDays = safeDays,
            startDateStr = start.toString(),
            dailyTargetHours = dailyHours,
            subjects = subjects.ifEmpty { DefaultSubjects },
            days = daysList
        )
        onUpdatePlan(newPlan)
        selectedDayNumber = 1
        activeTab = 0
        showSetupDialog = false
        // Immediately launch Step 2: Day 1 subject selection popup
        dayDialogNumber = 1
    }

    fun saveDayTasks(plan: StudyPlan, dayNum: Int, tasks: List<StudyPlanTask>): StudyPlan {
        val updatedDays = plan.days.map { day ->
            if (day.dayNumber == dayNum) day.copy(tasks = tasks) else day
        }
        val updated = plan.copy(days = updatedDays)
        onUpdatePlan(updated)
        return updated
    }

    fun repeatDayTasks(plan: StudyPlan, sourceDayNum: Int, tasks: List<StudyPlanTask>, mode: String) {
        val updatedDays = plan.days.map { day ->
            val shouldApply = when (mode) {
                "next6" -> day.dayNumber in (sourceDayNum + 1)..(sourceDayNum + 6)
                "empty" -> day.dayNumber > sourceDayNum && day.tasks.isEmpty()
                "all" -> day.dayNumber > sourceDayNum
                else -> day.dayNumber == sourceDayNum
            }
            if (day.dayNumber == sourceDayNum) {
                day.copy(tasks = tasks)
            } else if (shouldApply) {
                val cloned = tasks.map { t ->
                    t.copy(id = UUID.randomUUID().toString(), completed = false)
                }
                day.copy(tasks = cloned)
            } else day
        }
        onUpdatePlan(plan.copy(days = updatedDays))
    }

    fun toggleTaskCompleted(dayNum: Int, taskId: String) {
        val plan = activePlan ?: return
        val updatedDays = plan.days.map { day ->
            if (day.dayNumber != dayNum) day
            else day.copy(
                tasks = day.tasks.map { t ->
                    if (t.id == taskId) t.copy(completed = !t.completed) else t
                }
            )
        }
        onUpdatePlan(plan.copy(days = updatedDays))
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Study Plan",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text(
                    text = activePlan?.let { "${it.title} · ${it.totalDays} days" }
                        ?: "Single active plan workflow",
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Button(
                onClick = {
                    preselectedSetupDays = activePlan?.totalDays ?: 30
                    showSetupDialog = true
                },
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.primary,
                    contentColor = colors.onPrimary
                )
            ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (activePlan == null) "New Plan" else "Replace", fontWeight = FontWeight.SemiBold)
            }
        }

        Spacer(Modifier.height(12.dp))

        // EMPTY STATE
        if (activePlan == null) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Surface(
                    color = colors.surface,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, colors.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(22.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(56.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(colors.primary.copy(alpha = 0.14f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.EventNote,
                                contentDescription = null,
                                tint = colors.primary,
                                modifier = Modifier.size(28.dp)
                            )
                        }
                        Text(
                            "Create Your Active Study Plan",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = colors.onSurface
                        )
                        Text(
                            "One clear plan at a time. Step 1: pick duration & subjects. Step 2: set Day 1, Day 2… subjects in a fast popup.",
                            fontSize = 13.sp,
                            color = colors.onSurfaceVariant
                        )

                        Spacer(Modifier.height(4.dp))
                        val presets = listOf(7, 15, 30, 60, 90)
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            presets.chunked(3).forEach { rowItems ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    rowItems.forEach { d ->
                                        OutlinedButton(
                                            onClick = {
                                                preselectedSetupDays = d
                                                showSetupDialog = true
                                            },
                                            shape = RoundedCornerShape(12.dp),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Text("${d}d", fontWeight = FontWeight.Bold)
                                        }
                                    }
                                    if (rowItems.size < 3) {
                                        Button(
                                            onClick = {
                                                preselectedSetupDays = 45
                                                showSetupDialog = true
                                            },
                                            shape = RoundedCornerShape(12.dp),
                                            colors = ButtonDefaults.buttonColors(
                                                containerColor = colors.primary,
                                                contentColor = colors.onPrimary
                                            ),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Text("Custom", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            // ACTIVE PLAN STATS
            val totalTasks = activePlan.days.sumOf { it.tasks.size }
            val completedTasks = activePlan.days.sumOf { d -> d.tasks.count { it.completed } }
            val plannedDaysCount = activePlan.days.count { it.tasks.isNotEmpty() }
            val totalPlannedMins = activePlan.days.sumOf { d -> d.tasks.sumOf { it.durationMinutes } }
            val doneMins = activePlan.days.sumOf { d ->
                d.tasks.filter { it.completed }.sumOf { it.durationMinutes }
            }
            val pct = if (totalTasks > 0) (completedTasks * 100) / totalTasks else 0

            val missedPairs = activePlan.days
                .filter { it.dateStr < today }
                .flatMap { day -> day.tasks.filter { !it.completed }.map { day to it } }

            // Summary strip
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                MiniStatCard("Done", "$pct%", "$completedTasks/$totalTasks tasks", Modifier.weight(1f))
                MiniStatCard(
                    "Days Set",
                    "$plannedDaysCount/${activePlan.totalDays}",
                    "${formatMinutesCompact(doneMins)} studied",
                    Modifier.weight(1f)
                )
                MiniStatCard(
                    "Missed",
                    "${missedPairs.size}",
                    if (missedPairs.isEmpty()) "On track" else "Need catchup",
                    Modifier.weight(1f)
                )
            }

            Spacer(Modifier.height(10.dp))

            TabRow(selectedTabIndex = activeTab, containerColor = colors.background) {
                Tab(
                    selected = activeTab == 0,
                    onClick = { activeTab = 0 },
                    text = { Text("Plan", fontWeight = FontWeight.SemiBold) }
                )
                Tab(
                    selected = activeTab == 1,
                    onClick = { activeTab = 1 },
                    text = { Text("Missed (${missedPairs.size})", fontWeight = FontWeight.SemiBold) }
                )
                Tab(
                    selected = activeTab == 2,
                    onClick = { activeTab = 2 },
                    text = { Text("Progress", fontWeight = FontWeight.SemiBold) }
                )
            }

            Spacer(Modifier.height(12.dp))

            when (activeTab) {
                0 -> {
                    val selectedDay = activePlan.days.firstOrNull { it.dayNumber == selectedDayNumber }
                        ?: activePlan.days.firstOrNull()
                    if (selectedDay == null) {
                        Text(
                            "No days found in this plan. Tap Replace to create a fresh plan.",
                            color = colors.onSurfaceVariant,
                            modifier = Modifier.padding(vertical = 16.dp)
                        )
                        return@Column
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        // Selected Day Header Card
                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        IconButton(
                                            onClick = {
                                                if (selectedDayNumber > 1) selectedDayNumber--
                                            },
                                            enabled = selectedDayNumber > 1
                                        ) {
                                            Icon(Icons.Default.ChevronLeft, contentDescription = "Previous day")
                                        }
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            Text(
                                                "Day ${selectedDay.dayNumber} of ${activePlan.totalDays}",
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 15.sp,
                                                color = colors.onSurface
                                            )
                                            Text(
                                                formatWeekdayDate(selectedDay.dateStr) +
                                                    if (selectedDay.dateStr == today) " · Today" else "",
                                                fontSize = 11.sp,
                                                color = if (selectedDay.dateStr == today) colors.primary
                                                else colors.onSurfaceVariant
                                            )
                                        }
                                        IconButton(
                                            onClick = {
                                                if (selectedDayNumber < activePlan.totalDays) selectedDayNumber++
                                            },
                                            enabled = selectedDayNumber < activePlan.totalDays
                                        ) {
                                            Icon(Icons.Default.ChevronRight, contentDescription = "Next day")
                                        }
                                    }
                                    Button(
                                        onClick = { dayDialogNumber = selectedDay.dayNumber },
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = colors.primary,
                                            contentColor = colors.onPrimary
                                        )
                                    ) {
                                        Text(
                                            if (selectedDay.tasks.isEmpty()) "Set Subjects" else "Edit Day",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }

                                Spacer(Modifier.height(10.dp))
                                HorizontalDivider(color = colors.outline)
                                Spacer(Modifier.height(10.dp))

                                if (selectedDay.tasks.isEmpty()) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 12.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            "No subjects assigned for Day ${selectedDay.dayNumber}.",
                                            color = colors.onSurfaceVariant,
                                            fontSize = 13.sp
                                        )
                                        OutlinedButton(
                                            onClick = { dayDialogNumber = selectedDay.dayNumber },
                                            shape = RoundedCornerShape(12.dp)
                                        ) {
                                            Icon(Icons.Default.Add, null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Pick Subjects for Day ${selectedDay.dayNumber}")
                                        }
                                    }
                                } else {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        selectedDay.tasks.forEach { task ->
                                            val dotColor = Color(task.colorHex)
                                            Surface(
                                                color = colors.surfaceVariant.copy(alpha = 0.55f),
                                                shape = RoundedCornerShape(12.dp),
                                                border = BorderStroke(1.dp, colors.outline),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Row(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .padding(horizontal = 8.dp, vertical = 8.dp),
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Checkbox(
                                                        checked = task.completed,
                                                        onCheckedChange = {
                                                            toggleTaskCompleted(selectedDay.dayNumber, task.id)
                                                        },
                                                        colors = CheckboxDefaults.colors(
                                                            checkedColor = colors.primary
                                                        )
                                                    )
                                                    Box(
                                                        modifier = Modifier
                                                            .size(10.dp)
                                                            .clip(CircleShape)
                                                            .background(dotColor)
                                                    )
                                                    Spacer(Modifier.width(8.dp))
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text(
                                                            text = task.subjectName,
                                                            fontWeight = FontWeight.SemiBold,
                                                            fontSize = 14.sp,
                                                            color = colors.onSurface,
                                                            textDecoration = if (task.completed)
                                                                TextDecoration.LineThrough else TextDecoration.None,
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis
                                                        )
                                                        val subtitle = buildString {
                                                            if (task.topic.isNotBlank()) append("${task.topic} · ")
                                                            append(task.taskType.label)
                                                            append(" · ")
                                                            append(formatMinutesCompact(task.durationMinutes))
                                                        }
                                                        Text(
                                                            subtitle,
                                                            fontSize = 11.sp,
                                                            color = colors.onSurfaceVariant,
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis
                                                        )
                                                    }
                                                    TextButton(
                                                        onClick = {
                                                            onStartFocusTask(
                                                                task.subjectName,
                                                                task.topic.ifBlank { "${task.taskType.label} · Day ${selectedDay.dayNumber}" },
                                                                task.durationMinutes
                                                            )
                                                        }
                                                    ) {
                                                        Icon(
                                                            Icons.Default.PlayArrow,
                                                            contentDescription = "Focus",
                                                            modifier = Modifier.size(16.dp)
                                                        )
                                                        Text("Focus", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Visual All Days Roadmap Grid
                        Text(
                            "All Days (${activePlan.totalDays})",
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp,
                            color = colors.onBackground
                        )
                        Text(
                            "Tap a day to view it, or tap an empty day to set its subjects right away.",
                            fontSize = 11.sp,
                            color = colors.onSurfaceVariant
                        )

                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            activePlan.days.chunked(3).forEach { rowDays ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    rowDays.forEach { d ->
                                        val isSelected = d.dayNumber == selectedDay.dayNumber
                                        val isToday = d.dateStr == today
                                        val allDone = d.tasks.isNotEmpty() && d.tasks.all { it.completed }
                                        val borderCol = when {
                                            isSelected -> colors.primary
                                            isToday -> colors.secondary
                                            allDone -> colors.primary.copy(alpha = 0.5f)
                                            else -> colors.outline
                                        }
                                        Surface(
                                            color = if (isSelected) colors.primary.copy(alpha = 0.12f)
                                            else colors.surface,
                                            shape = RoundedCornerShape(12.dp),
                                            border = BorderStroke(if (isSelected) 1.5.dp else 1.dp, borderCol),
                                            modifier = Modifier
                                                .weight(1f)
                                                .clickable {
                                                    selectedDayNumber = d.dayNumber
                                                    if (d.tasks.isEmpty()) {
                                                        dayDialogNumber = d.dayNumber
                                                    }
                                                }
                                        ) {
                                            Column(modifier = Modifier.padding(10.dp)) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Text(
                                                        "D${d.dayNumber}",
                                                        fontWeight = FontWeight.Bold,
                                                        fontSize = 13.sp,
                                                        color = if (isSelected) colors.primary else colors.onSurface
                                                    )
                                                    Text(
                                                        formatShortDate(d.dateStr),
                                                        fontSize = 10.sp,
                                                        color = colors.onSurfaceVariant
                                                    )
                                                }
                                                Spacer(Modifier.height(4.dp))
                                                Text(
                                                    text = if (d.tasks.isEmpty()) "+ Set" else d.summaryTitle(),
                                                    fontSize = 10.sp,
                                                    color = if (d.tasks.isEmpty()) colors.primary else colors.onSurfaceVariant,
                                                    maxLines = 2,
                                                    overflow = TextOverflow.Ellipsis,
                                                    lineHeight = 13.sp
                                                )
                                                if (d.tasks.isNotEmpty()) {
                                                    Spacer(Modifier.height(4.dp))
                                                    val doneCount = d.tasks.count { it.completed }
                                                    Text(
                                                        "$doneCount/${d.tasks.size} done",
                                                        fontSize = 10.sp,
                                                        fontFamily = FontFamily.Monospace,
                                                        color = if (allDone) colors.primary else colors.onSurfaceVariant
                                                    )
                                                }
                                            }
                                        }
                                    }
                                    repeat(3 - rowDays.size) {
                                        Spacer(Modifier.weight(1f))
                                    }
                                }
                            }
                        }

                        Spacer(Modifier.height(16.dp))
                    }
                }

                1 -> {
                    // Missed Tasks Tab
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        if (missedPairs.isEmpty()) {
                            Surface(
                                color = colors.surface,
                                shape = RoundedCornerShape(16.dp),
                                border = BorderStroke(1.dp, colors.outline),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(20.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Icon(Icons.Default.Check, null, tint = colors.primary, modifier = Modifier.size(32.dp))
                                    Spacer(Modifier.height(6.dp))
                                    Text("All caught up!", fontWeight = FontWeight.Bold, color = colors.onSurface)
                                    Text("No missed tasks from earlier days.", fontSize = 12.sp, color = colors.onSurfaceVariant)
                                }
                            }
                        } else {
                            missedPairs.forEach { (day, task) ->
                                Surface(
                                    color = colors.surface,
                                    shape = RoundedCornerShape(14.dp),
                                    border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier.padding(12.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Checkbox(
                                            checked = task.completed,
                                            onCheckedChange = { toggleTaskCompleted(day.dayNumber, task.id) }
                                        )
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(task.subjectName, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                                            Text(
                                                "Day ${day.dayNumber} · ${formatShortDate(day.dateStr)} · ${formatMinutesCompact(task.durationMinutes)}",
                                                fontSize = 11.sp,
                                                color = AmberWarn
                                            )
                                        }
                                        TextButton(
                                            onClick = {
                                                onStartFocusTask(
                                                    task.subjectName,
                                                    task.topic.ifBlank { "Catchup · Day ${day.dayNumber}" },
                                                    task.durationMinutes
                                                )
                                            }
                                        ) {
                                            Text("Focus", fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                    }
                }

                2 -> {
                    // Progress & Manage Tab
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text("Overall Progress", fontWeight = FontWeight.Bold, color = colors.onSurface)
                                LinearProgressIndicator(
                                    progress = { if (totalTasks > 0) completedTasks.toFloat() / totalTasks else 0f },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(8.dp)
                                        .clip(RoundedCornerShape(6.dp)),
                                    color = colors.primary,
                                    trackColor = colors.surfaceVariant
                                )
                                Text(
                                    "$completedTasks of $totalTasks tasks done · ${formatMinutesCompact(doneMins)} of ${formatMinutesCompact(totalPlannedMins)}",
                                    fontSize = 12.sp,
                                    color = colors.onSurfaceVariant
                                )
                            }
                        }

                        // Subject breakdown
                        val bySubject = activePlan.days.flatMap { it.tasks }.groupBy { it.subjectName }
                        if (bySubject.isNotEmpty()) {
                            Surface(
                                color = colors.surface,
                                shape = RoundedCornerShape(16.dp),
                                border = BorderStroke(1.dp, colors.outline),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text("By Subject", fontWeight = FontWeight.Bold, color = colors.onSurface)
                                    bySubject.entries.forEach { (subName, tasks) ->
                                        val done = tasks.count { it.completed }
                                        val color = Color(tasks.first().colorHex)
                                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween
                                            ) {
                                                Text(subName, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = colors.onSurface)
                                                Text(
                                                    "$done/${tasks.size}",
                                                    fontSize = 12.sp,
                                                    fontFamily = FontFamily.Monospace,
                                                    color = colors.onSurfaceVariant
                                                )
                                            }
                                            LinearProgressIndicator(
                                                progress = { if (tasks.isNotEmpty()) done.toFloat() / tasks.size else 0f },
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .height(6.dp)
                                                    .clip(RoundedCornerShape(4.dp)),
                                                color = color,
                                                trackColor = colors.surfaceVariant
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Manage Active Plan
                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("Manage Active Plan", fontWeight = FontWeight.Bold, color = colors.onSurface)
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedButton(
                                        onClick = { showRenameDialog = true },
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Default.Edit, null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Rename")
                                    }
                                    OutlinedButton(
                                        onClick = { showDeleteConfirm = true },
                                        shape = RoundedCornerShape(12.dp),
                                        border = BorderStroke(1.dp, DangerRed.copy(alpha = 0.5f)),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Default.Delete, null, tint = DangerRed, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Delete", color = DangerRed)
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
        }
    }

    // Step 1: Plan Setup Popup
    if (showSetupDialog) {
        PlanSetupDialog(
            initialDays = preselectedSetupDays,
            initialSubjects = activePlan?.subjects ?: state.subjects,
            hasExistingPlan = activePlan != null,
            onDismiss = { showSetupDialog = false },
            onCreate = { title, days, hours, subjects ->
                createNewPlan(title, days, hours, subjects)
            }
        )
    }

    // Step 2: Day Subject Selection Popup
    val editingDayNum = dayDialogNumber
    if (activePlan != null && editingDayNum != null) {
        val currentDay = activePlan.days.firstOrNull { it.dayNumber == editingDayNum }
        if (currentDay != null) {
            val prevDay = if (editingDayNum > 1) {
                activePlan.days.firstOrNull { it.dayNumber == editingDayNum - 1 }
            } else null
            val configuredCount = activePlan.days.count { it.tasks.isNotEmpty() }

            DaySubjectDialog(
                plan = activePlan,
                day = currentDay,
                previousDay = prevDay,
                configuredCount = configuredCount,
                onDismiss = { dayDialogNumber = null },
                onAddSubject = { newSub ->
                    onAddGlobalSubject(newSub)
                    if (activePlan.subjects.none { it.name.equals(newSub.name, ignoreCase = true) }) {
                        onUpdatePlan(activePlan.copy(subjects = activePlan.subjects + newSub))
                    }
                },
                onNavigateDay = { targetDay, currentTasks ->
                    saveDayTasks(activePlan, currentDay.dayNumber, currentTasks)
                    selectedDayNumber = targetDay
                    dayDialogNumber = targetDay
                },
                onSaveAndDone = { currentTasks ->
                    saveDayTasks(activePlan, currentDay.dayNumber, currentTasks)
                    selectedDayNumber = currentDay.dayNumber
                    dayDialogNumber = null
                },
                onRepeatToTargets = { currentTasks, mode ->
                    repeatDayTasks(activePlan, currentDay.dayNumber, currentTasks, mode)
                    selectedDayNumber = currentDay.dayNumber
                }
            )
        }
    }

    if (showRenameDialog && activePlan != null) {
        var newName by remember { mutableStateOf(activePlan.title) }
        AlertDialog(
            onDismissRequest = { showRenameDialog = false },
            title = { Text("Rename Study Plan") },
            text = {
                OutlinedTextField(
                    value = newName,
                    onValueChange = { newName = it },
                    singleLine = true,
                    label = { Text("Plan title") },
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(onClick = {
                    val trimmed = newName.trim()
                    if (trimmed.isNotEmpty()) {
                        onUpdatePlan(activePlan.copy(title = trimmed))
                    }
                    showRenameDialog = false
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showRenameDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showDeleteConfirm && activePlan != null) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete Study Plan?") },
            text = { Text("This removes \"${activePlan.title}\" and all its day schedules. You can create a fresh plan anytime.") },
            confirmButton = {
                Button(
                    onClick = {
                        onUpdatePlan(null)
                        showDeleteConfirm = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = DangerRed)
                ) { Text("Delete") }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun MiniStatCard(title: String, value: String, subtitle: String, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    Surface(
        color = colors.surface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, colors.outline),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(title, fontSize = 10.sp, color = colors.onSurfaceVariant, maxLines = 1)
            Text(
                value,
                fontSize = 18.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = colors.onSurface,
                maxLines = 1
            )
            Text(subtitle, fontSize = 10.sp, color = colors.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun PlanSetupDialog(
    initialDays: Int,
    initialSubjects: List<SubjectItem>,
    hasExistingPlan: Boolean,
    onDismiss: () -> Unit,
    onCreate: (title: String, totalDays: Int, dailyHours: Int, subjects: List<SubjectItem>) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    var selectedDays by remember { mutableIntStateOf(initialDays) }
    var customDaysText by remember { mutableStateOf(initialDays.toString()) }
    var isCustom by remember { mutableStateOf(initialDays !in listOf(7, 15, 30, 45, 60, 90)) }
    var title by remember { mutableStateOf("") }
    var dailyHours by remember { mutableIntStateOf(6) }
    var subjects by remember { mutableStateOf(initialSubjects.ifEmpty { DefaultSubjects }) }
    var newSubjectName by remember { mutableStateOf("") }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = colors.surface,
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .heightIn(max = 680.dp)
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Step 1 · Plan Setup", fontWeight = FontWeight.Bold, fontSize = 17.sp, color = colors.onSurface)
                        Text("Next you'll set Day 1, Day 2… subjects", fontSize = 11.sp, color = colors.onSurfaceVariant)
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.Close, contentDescription = "Close")
                    }
                }

                Spacer(Modifier.height(10.dp))

                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (hasExistingPlan) {
                        Surface(
                            color = AmberWarn.copy(alpha = 0.12f),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.Warning, null, tint = AmberWarn, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    "Only 1 active plan allowed. Creating a new one replaces your current plan.",
                                    fontSize = 11.sp,
                                    color = colors.onSurface
                                )
                            }
                        }
                    }

                    // Duration
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Plan Duration", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onSurface)
                        listOf(7, 15, 30, 45, 60, 90).chunked(3).forEach { rowItems ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                rowItems.forEach { d ->
                                    FilterChip(
                                        selected = !isCustom && selectedDays == d,
                                        onClick = {
                                            isCustom = false
                                            selectedDays = d
                                            customDaysText = d.toString()
                                        },
                                        label = { Text("${d} days", fontSize = 12.sp) },
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = isCustom,
                                onClick = { isCustom = true },
                                label = { Text("Custom") }
                            )
                            if (isCustom) {
                                OutlinedTextField(
                                    value = customDaysText,
                                    onValueChange = { txt ->
                                        val digits = txt.filter { it.isDigit() }.take(3)
                                        customDaysText = digits
                                        digits.toIntOrNull()?.let { selectedDays = it.coerceIn(1, 365) }
                                    },
                                    label = { Text("Days (1–365)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Plan name (optional)") },
                        placeholder = { Text("$selectedDays-Day Study Plan") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    // Daily Target Hours
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Daily Target Hours", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onSurface)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf(2, 4, 6, 8, 10).forEach { h ->
                                FilterChip(
                                    selected = dailyHours == h,
                                    onClick = { dailyHours = h },
                                    label = { Text("${h}h") }
                                )
                            }
                        }
                    }

                    // Subjects list
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Subjects (${subjects.size})", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onSurface)
                        subjects.chunked(2).forEach { pair ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                pair.forEach { sub ->
                                    Surface(
                                        color = colors.surfaceVariant,
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(9.dp)
                                                        .clip(CircleShape)
                                                        .background(Color(sub.colorHex))
                                                )
                                                Spacer(Modifier.width(6.dp))
                                                Text(
                                                    sub.name,
                                                    fontSize = 12.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                    color = colors.onSurface
                                                )
                                            }
                                            if (subjects.size > 1) {
                                                Icon(
                                                    Icons.Default.Close,
                                                    contentDescription = "Remove",
                                                    modifier = Modifier
                                                        .size(16.dp)
                                                        .clickable {
                                                            subjects = subjects.filterNot { it.name == sub.name }
                                                        },
                                                    tint = colors.onSurfaceVariant
                                                )
                                            }
                                        }
                                    }
                                }
                                if (pair.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = newSubjectName,
                                onValueChange = { newSubjectName = it },
                                placeholder = { Text("Add subject") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedButton(
                                onClick = {
                                    val clean = newSubjectName.trim()
                                    if (clean.isNotEmpty() && subjects.none { it.name.equals(clean, ignoreCase = true) }) {
                                        val color = SubjectPalette[subjects.size % SubjectPalette.size]
                                        subjects = subjects + SubjectItem(clean, color)
                                        newSubjectName = ""
                                    }
                                },
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text("Add")
                            }
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f)
                    ) { Text("Cancel") }
                    Button(
                        onClick = {
                            val finalDays = if (isCustom) {
                                (customDaysText.toIntOrNull() ?: selectedDays).coerceIn(1, 365)
                            } else selectedDays
                            onCreate(title, finalDays, dailyHours, subjects)
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primary,
                            contentColor = colors.onPrimary
                        ),
                        modifier = Modifier.weight(1.6f)
                    ) {
                        Text("Create & Set Day 1", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
private fun DaySubjectDialog(
    plan: StudyPlan,
    day: StudyPlanDay,
    previousDay: StudyPlanDay?,
    configuredCount: Int,
    onDismiss: () -> Unit,
    onAddSubject: (SubjectItem) -> Unit,
    onNavigateDay: (targetDay: Int, currentTasks: List<StudyPlanTask>) -> Unit,
    onSaveAndDone: (currentTasks: List<StudyPlanTask>) -> Unit,
    onRepeatToTargets: (currentTasks: List<StudyPlanTask>, mode: String) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val entries = remember(day.dayNumber, plan.id) {
        mutableStateMapOf<String, DayDraftEntry>().apply {
            val taskBySub = day.tasks.associateBy { it.subjectName }
            plan.subjects.forEach { sub ->
                val existing = taskBySub[sub.name]
                put(
                    sub.name,
                    DayDraftEntry(
                        selected = existing != null,
                        subject = sub,
                        topic = existing?.topic ?: "",
                        durationMinutes = existing?.durationMinutes ?: 60,
                        taskType = existing?.taskType ?: StudyTaskType.STUDY
                    )
                )
            }
            // Include any task whose subject wasn't in plan.subjects
            day.tasks.forEach { t ->
                if (!containsKey(t.subjectName)) {
                    put(
                        t.subjectName,
                        DayDraftEntry(
                            selected = true,
                            subject = SubjectItem(t.subjectName, t.colorHex),
                            topic = t.topic,
                            durationMinutes = t.durationMinutes,
                            taskType = t.taskType
                        )
                    )
                }
            }
        }
    }

    var addSubName by remember { mutableStateOf("") }
    var showRepeatMenu by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    fun buildTasks(): List<StudyPlanTask> {
        val oldCompleted = day.tasks.associate { it.subjectName to it.completed }
        return entries.values
            .filter { it.selected }
            .map { e ->
                StudyPlanTask(
                    subjectName = e.subject.name,
                    colorHex = e.subject.colorHex,
                    topic = e.topic.trim(),
                    durationMinutes = e.durationMinutes,
                    taskType = e.taskType,
                    completed = oldCompleted[e.subject.name] ?: false
                )
            }
    }

    val selectedList = entries.values.filter { it.selected }
    val selectedMins = selectedList.sumOf { it.durationMinutes }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = colors.surface,
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp)
                .heightIn(max = 720.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                // Header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(
                            onClick = { if (day.dayNumber > 1) onNavigateDay(day.dayNumber - 1, buildTasks()) },
                            enabled = day.dayNumber > 1
                        ) {
                            Icon(Icons.Default.ChevronLeft, contentDescription = "Prev day")
                        }
                        Column {
                            Text(
                                "Day ${day.dayNumber} of ${plan.totalDays}",
                                fontWeight = FontWeight.Bold,
                                fontSize = 16.sp,
                                color = colors.onSurface
                            )
                            Text(
                                "${formatWeekdayDate(day.dateStr)} · $configuredCount/${plan.totalDays} set",
                                fontSize = 11.sp,
                                color = colors.onSurfaceVariant
                            )
                        }
                        IconButton(
                            onClick = {
                                if (day.dayNumber < plan.totalDays) onNavigateDay(day.dayNumber + 1, buildTasks())
                            },
                            enabled = day.dayNumber < plan.totalDays
                        ) {
                            Icon(Icons.Default.ChevronRight, contentDescription = "Next day")
                        }
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.Close, contentDescription = "Close")
                    }
                }

                Spacer(Modifier.height(6.dp))

                // Quick actions row
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (previousDay != null && previousDay.tasks.isNotEmpty()) {
                        OutlinedButton(
                            onClick = {
                                val prevMap = previousDay.tasks.associateBy { it.subjectName }
                                entries.keys.toList().forEach { key ->
                                    val cur = entries[key] ?: return@forEach
                                    val pTask = prevMap[key]
                                    if (pTask != null) {
                                        entries[key] = cur.copy(
                                            selected = true,
                                            topic = pTask.topic,
                                            durationMinutes = pTask.durationMinutes,
                                            taskType = pTask.taskType
                                        )
                                    } else {
                                        entries[key] = cur.copy(selected = false)
                                    }
                                }
                                statusMessage = "Copied subjects from Day ${previousDay.dayNumber}"
                            },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Default.ContentCopy, null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Copy Day ${previousDay.dayNumber}", fontSize = 11.sp)
                        }
                    }

                    if (day.dayNumber < plan.totalDays && selectedList.isNotEmpty()) {
                        OutlinedButton(
                            onClick = { showRepeatMenu = !showRepeatMenu },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Default.Repeat, null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Repeat to next days", fontSize = 11.sp)
                        }
                    }
                }

                if (showRepeatMenu && selectedList.isNotEmpty()) {
                    Spacer(Modifier.height(6.dp))
                    Surface(
                        color = colors.surfaceVariant,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(8.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            TextButton(
                                onClick = {
                                    onRepeatToTargets(buildTasks(), "next6")
                                    showRepeatMenu = false
                                    statusMessage = "Copied to next 6 days"
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text("Next 6", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                            TextButton(
                                onClick = {
                                    onRepeatToTargets(buildTasks(), "empty")
                                    showRepeatMenu = false
                                    statusMessage = "Filled all empty days"
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text("All empty", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                            TextButton(
                                onClick = {
                                    onRepeatToTargets(buildTasks(), "all")
                                    showRepeatMenu = false
                                    statusMessage = "Applied to all remaining days"
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text("Remaining", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                        }
                    }
                }

                statusMessage?.let { msg ->
                    Spacer(Modifier.height(4.dp))
                    Text(msg, fontSize = 11.sp, color = colors.primary, fontWeight = FontWeight.SemiBold)
                }

                Spacer(Modifier.height(8.dp))

                // Toggleable subject cards
                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    entries.values.toList().forEach { entry ->
                        val dotColor = Color(entry.subject.colorHex)
                        Surface(
                            color = if (entry.selected) colors.primary.copy(alpha = 0.08f)
                            else colors.surfaceVariant.copy(alpha = 0.4f),
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(
                                if (entry.selected) 1.5.dp else 1.dp,
                                if (entry.selected) colors.primary.copy(alpha = 0.6f) else colors.outline
                            ),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            entries[entry.subject.name] = entry.copy(selected = !entry.selected)
                                        },
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Checkbox(
                                        checked = entry.selected,
                                        onCheckedChange = { checked ->
                                            entries[entry.subject.name] = entry.copy(selected = checked)
                                        },
                                        colors = CheckboxDefaults.colors(checkedColor = colors.primary)
                                    )
                                    Box(
                                        modifier = Modifier
                                            .size(10.dp)
                                            .clip(CircleShape)
                                            .background(dotColor)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        entry.subject.name,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 14.sp,
                                        color = colors.onSurface,
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (entry.selected) {
                                        Text(
                                            formatMinutesCompact(entry.durationMinutes),
                                            fontSize = 12.sp,
                                            fontFamily = FontFamily.Monospace,
                                            fontWeight = FontWeight.Bold,
                                            color = colors.primary
                                        )
                                    }
                                }

                                if (entry.selected) {
                                    Spacer(Modifier.height(6.dp))
                                    OutlinedTextField(
                                        value = entry.topic,
                                        onValueChange = { txt ->
                                            entries[entry.subject.name] = entry.copy(topic = txt)
                                        },
                                        placeholder = { Text("Topic / chapter (optional)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(Modifier.height(6.dp))
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        listOf(30, 60, 90, 120, 180).forEach { mins ->
                                            FilterChip(
                                                selected = entry.durationMinutes == mins,
                                                onClick = {
                                                    entries[entry.subject.name] = entry.copy(durationMinutes = mins)
                                                },
                                                label = { Text(formatMinutesCompact(mins), fontSize = 11.sp) }
                                            )
                                        }
                                    }
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        StudyTaskType.entries.forEach { tt ->
                                            FilterChip(
                                                selected = entry.taskType == tt,
                                                onClick = {
                                                    entries[entry.subject.name] = entry.copy(taskType = tt)
                                                },
                                                label = { Text(tt.label, fontSize = 11.sp) }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Inline + Add subject
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = addSubName,
                            onValueChange = { addSubName = it },
                            placeholder = { Text("+ Add new subject") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedButton(
                            onClick = {
                                val clean = addSubName.trim()
                                if (clean.isNotEmpty() && entries.keys.none { it.equals(clean, ignoreCase = true) }) {
                                    val newSub = SubjectItem(
                                        clean,
                                        SubjectPalette[entries.size % SubjectPalette.size]
                                    )
                                    entries[clean] = DayDraftEntry(selected = true, subject = newSub)
                                    onAddSubject(newSub)
                                    addSubName = ""
                                }
                            },
                            shape = RoundedCornerShape(10.dp)
                        ) { Text("Add") }
                    }
                }

                Spacer(Modifier.height(10.dp))
                Text(
                    "${selectedList.size} subjects · ${formatMinutesCompact(selectedMins)} planned for Day ${day.dayNumber}",
                    fontSize = 11.sp,
                    color = colors.onSurfaceVariant
                )
                Spacer(Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = { onSaveAndDone(buildTasks()) },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f)
                    ) { Text("Done", fontWeight = FontWeight.SemiBold) }

                    Button(
                        onClick = {
                            if (day.dayNumber < plan.totalDays) {
                                onNavigateDay(day.dayNumber + 1, buildTasks())
                            } else {
                                onSaveAndDone(buildTasks())
                            }
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primary,
                            contentColor = colors.onPrimary
                        ),
                        modifier = Modifier.weight(1.7f)
                    ) {
                        Text(
                            if (day.dayNumber < plan.totalDays) "Save & Day ${day.dayNumber + 1} →"
                            else "Save & Finish",
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}
