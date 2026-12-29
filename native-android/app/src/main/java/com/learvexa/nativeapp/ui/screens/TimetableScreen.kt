package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.SubjectPalette
import com.learvexa.nativeapp.data.TimetableSlot
import com.learvexa.nativeapp.data.formatMinutesCompact
import com.learvexa.nativeapp.ui.theme.DangerRed
import java.time.LocalDate

private val DaysOfWeekShort = listOf(
    1 to "Mon", 2 to "Tue", 3 to "Wed", 4 to "Thu", 5 to "Fri", 6 to "Sat", 7 to "Sun"
)

@Composable
fun TimetableScreen(
    state: AppState,
    onBack: () -> Unit,
    onUpdateTimetable: (List<TimetableSlot>) -> Unit,
    onStartFocusTask: (subjectName: String, taskTitle: String, durationMinutes: Int) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val todayIso = remember { LocalDate.now().dayOfWeek.value }
    var selectedDay by remember { mutableIntStateOf(todayIso) }
    var showAddDialog by remember { mutableStateOf(false) }

    val daySlots = state.timetable
        .filter { it.dayOfWeek == selectedDay }
        .sortedWith(compareBy({ it.startHour }, { it.startMinute }))
    val totalMins = daySlots.sumOf { it.durationMinutes() }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                }
                Column {
                    Text(
                        "Timetable",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = colors.onBackground
                    )
                    Text(
                        "${formatMinutesCompact(totalMins)} scheduled on ${DaysOfWeekShort.first { it.first == selectedDay }.second}",
                        fontSize = 11.sp,
                        color = colors.onSurfaceVariant
                    )
                }
            }
            Button(
                onClick = { showAddDialog = true },
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.primary,
                    contentColor = colors.onPrimary
                )
            ) {
                Icon(Icons.Default.Add, null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text("Slot", fontWeight = FontWeight.Bold)
            }
        }

        Spacer(Modifier.height(10.dp))

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            DaysOfWeekShort.forEach { (num, label) ->
                FilterChip(
                    selected = selectedDay == num,
                    onClick = { selectedDay = num },
                    label = {
                        Text(
                            if (num == todayIso) "$label •" else label,
                            fontWeight = if (selectedDay == num) FontWeight.Bold else FontWeight.Medium
                        )
                    }
                )
            }
        }

        Spacer(Modifier.height(12.dp))

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (daySlots.isEmpty()) {
                Surface(
                    color = colors.surface,
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, colors.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(Icons.Default.Schedule, null, tint = colors.primary, modifier = Modifier.size(32.dp))
                        Text("No slots for this day", fontWeight = FontWeight.Bold, color = colors.onSurface)
                        Text(
                            "Tap + Slot to schedule your daily study blocks.",
                            fontSize = 12.sp,
                            color = colors.onSurfaceVariant
                        )
                    }
                }
            } else {
                daySlots.forEach { slot ->
                    val dotColor = Color(slot.colorHex)
                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, colors.outline),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .clip(CircleShape)
                                    .background(dotColor)
                            )
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    slot.subjectName,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp,
                                    color = colors.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    slot.formattedRange() +
                                        if (slot.topic.isNotBlank()) " · ${slot.topic}" else "",
                                    fontSize = 11.sp,
                                    fontFamily = FontFamily.Monospace,
                                    color = colors.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            TextButton(
                                onClick = {
                                    onStartFocusTask(
                                        slot.subjectName,
                                        slot.topic.ifBlank { "Timetable · ${slot.formattedRange()}" },
                                        slot.durationMinutes().coerceIn(15, 240)
                                    )
                                }
                            ) {
                                Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(16.dp))
                                Text("Focus", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                            IconButton(
                                onClick = {
                                    onUpdateTimetable(state.timetable.filterNot { it.id == slot.id })
                                }
                            ) {
                                Icon(Icons.Default.Delete, contentDescription = "Delete", tint = DangerRed)
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(16.dp))
        }
    }

    if (showAddDialog) {
        var subject by remember { mutableStateOf(state.subjects.firstOrNull()?.name ?: "Maths") }
        var topic by remember { mutableStateOf("") }
        var startHour by remember { mutableIntStateOf(8) }
        var durationHours by remember { mutableIntStateOf(2) }
        var copyEveryDay by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = { Text("Add Timetable Slot", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        state.subjects.forEach { s ->
                            FilterChip(
                                selected = subject == s.name,
                                onClick = { subject = s.name },
                                label = { Text(s.name, fontSize = 11.sp) }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = topic,
                        onValueChange = { topic = it },
                        label = { Text("Topic (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Start: ${String.format("%02d:00", startHour)}", fontFamily = FontFamily.Monospace)
                        Row {
                            TextButton(onClick = { startHour = (startHour + 23) % 24 }) { Text("−1h") }
                            TextButton(onClick = { startHour = (startHour + 1) % 24 }) { Text("+1h") }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Length:", fontSize = 12.sp, color = colors.onSurfaceVariant)
                        listOf(1, 2, 3, 4).forEach { h ->
                            FilterChip(
                                selected = durationHours == h,
                                onClick = { durationHours = h },
                                label = { Text("${h}h", fontSize = 11.sp) }
                            )
                        }
                    }
                    FilterChip(
                        selected = copyEveryDay,
                        onClick = { copyEveryDay = !copyEveryDay },
                        label = { Text("Apply to all 7 days (Mon–Sun)", fontSize = 11.sp) }
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val colorHex = state.subjects.firstOrNull { it.name == subject }?.colorHex
                            ?: SubjectPalette[0]
                        val endHour = (startHour + durationHours).coerceAtMost(23)
                        val days = if (copyEveryDay) (1..7).toList() else listOf(selectedDay)
                        val added = days.map { d ->
                            TimetableSlot(
                                dayOfWeek = d,
                                subjectName = subject,
                                topic = topic.trim(),
                                startHour = startHour,
                                startMinute = 0,
                                endHour = endHour,
                                endMinute = if (startHour + durationHours >= 24) 59 else 0,
                                colorHex = colorHex
                            )
                        }
                        onUpdateTimetable(state.timetable + added)
                        showAddDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = colors.primary,
                        contentColor = colors.onPrimary
                    )
                ) { Text("Save", fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) { Text("Cancel") }
            }
        )
    }
}
