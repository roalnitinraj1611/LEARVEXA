package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Alarm
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.EventNote
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.formatDurationSeconds
import com.learvexa.nativeapp.data.formatMinutesCompact
import com.learvexa.nativeapp.data.todayDateStr
import kotlinx.coroutines.delay

@Composable
fun HomeScreen(
    state: AppState,
    onToggleTheme: () -> Unit,
    onStartFocus: () -> Unit,
    onOpenPlan: () -> Unit,
    onOpenAlarm: () -> Unit,
    onCheckIn: () -> Unit,
    onCheckOut: () -> Unit
) {
    val today = remember { todayDateStr() }
    var nowMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }

    val todayAttendance = state.attendance.firstOrNull { it.dateStr == today }
    val isCheckedIn = todayAttendance != null && todayAttendance.checkOutMillis == null

    LaunchedEffect(isCheckedIn) {
        while (isCheckedIn) {
            nowMillis = System.currentTimeMillis()
            delay(1000L)
        }
    }

    val todayStudyMinutes = state.focusSessions
        .filter { it.dateStr == today }
        .sumOf { it.durationMinutes }
    val goalPct = ((todayStudyMinutes.toFloat() / state.dailyTargetMinutes.coerceAtLeast(1)) * 100f)
        .coerceIn(0f, 100f)
    val nextAlarm = state.alarms
        .filter { it.enabled }
        .minByOrNull { it.hour * 60 + it.minute }
    val activePlan = state.activePlan
    val todayPlanDay = activePlan?.days?.firstOrNull { it.dateStr == today } ?: activePlan?.days?.firstOrNull()

    val colors = MaterialTheme.colorScheme

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(
                    text = "LEARVEXA",
                    color = colors.primary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 1.6.sp
                )
                Text(
                    text = "Today's Workspace",
                    color = colors.onBackground,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold
                )
            }
            IconButton(onClick = onToggleTheme) {
                Icon(
                    imageVector = if (state.darkMode) Icons.Default.LightMode else Icons.Default.DarkMode,
                    contentDescription = "Toggle theme",
                    tint = colors.onSurfaceVariant
                )
            }
        }

        // Daily Study Focus Ring Card
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "Today's Study Focus",
                        color = colors.onSurfaceVariant,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        text = "${formatMinutesCompact(todayStudyMinutes)} / ${formatMinutesCompact(state.dailyTargetMinutes)}",
                        color = colors.onSurface,
                        fontSize = 24.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "${goalPct.toInt()}% of daily goal",
                        color = colors.primary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                Box(
                    modifier = Modifier.size(68.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Canvas(modifier = Modifier.size(68.dp)) {
                        drawArc(
                            color = colors.surfaceVariant,
                            startAngle = -90f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = Stroke(width = 14f, cap = StrokeCap.Round)
                        )
                        drawArc(
                            color = colors.primary,
                            startAngle = -90f,
                            sweepAngle = 360f * (goalPct / 100f),
                            useCenter = false,
                            style = Stroke(width = 14f, cap = StrokeCap.Round)
                        )
                    }
                    Text(
                        text = "${goalPct.toInt()}%",
                        color = colors.onSurface,
                        fontSize = 13.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        // Quick Start Focus CTA
        Button(
            onClick = onStartFocus,
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = colors.primary,
                contentColor = colors.onPrimary
            ),
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
        ) {
            Icon(Icons.Default.PlayArrow, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("Start Focus Lock", fontWeight = FontWeight.Bold, fontSize = 15.sp)
        }

        // Library Attendance Card
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Library Attendance",
                        color = colors.onSurfaceVariant,
                        fontSize = 12.sp
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (todayAttendance != null) {
                            formatDurationSeconds(todayAttendance.durationSeconds(nowMillis))
                        } else "Not Checked In",
                        color = colors.onSurface,
                        fontSize = 18.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = when {
                            isCheckedIn -> "In library now"
                            todayAttendance != null -> "Completed today"
                            else -> "Tap to log today's entry"
                        },
                        color = colors.onSurfaceVariant,
                        fontSize = 11.sp
                    )
                }
                Spacer(Modifier.width(10.dp))
                when {
                    todayAttendance == null -> Button(
                        onClick = onCheckIn,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primary,
                            contentColor = colors.onPrimary
                        )
                    ) {
                        Text("Check In", fontWeight = FontWeight.SemiBold)
                    }
                    isCheckedIn -> OutlinedButton(
                        onClick = onCheckOut,
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Check Out", fontWeight = FontWeight.SemiBold)
                    }
                    else -> OutlinedButton(
                        onClick = onCheckIn,
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Resume", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        // Active Study Plan Card
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, colors.outline),
            onClick = onOpenPlan,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            Icons.Default.EventNote,
                            contentDescription = null,
                            tint = colors.secondary,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Study Plan",
                            color = colors.onSurface,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp
                        )
                    }
                    if (activePlan != null) {
                        val allTasks = activePlan.days.flatMap { it.tasks }
                        val done = allTasks.count { it.completed }
                        val pct = if (allTasks.isEmpty()) 0 else (done * 100) / allTasks.size
                        Text(
                            text = "$pct%",
                            color = colors.primary,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp
                        )
                    }
                }
                if (activePlan != null && todayPlanDay != null) {
                    Text(
                        text = "${activePlan.title} · Day ${todayPlanDay.dayNumber} of ${activePlan.totalDays}",
                        color = colors.onSurfaceVariant,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = todayPlanDay.summaryTitle(),
                        color = colors.onSurface,
                        fontWeight = FontWeight.Medium,
                        fontSize = 14.sp
                    )
                } else {
                    Text(
                        text = "Create a day-by-day plan and pick subjects for Day 1, Day 2…",
                        color = colors.onSurfaceVariant,
                        fontSize = 12.sp
                    )
                }
            }
        }

        // Next Alarm Card
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, colors.outline),
            onClick = onOpenAlarm,
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        Icons.Default.Alarm,
                        contentDescription = null,
                        tint = colors.secondary,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text(
                            text = "Smart Alarm",
                            color = colors.onSurfaceVariant,
                            fontSize = 12.sp
                        )
                        Text(
                            text = nextAlarm?.formattedTime() ?: "No active alarm",
                            color = colors.onSurface,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp
                        )
                    }
                }
                Icon(
                    Icons.Default.Shield,
                    contentDescription = null,
                    tint = colors.onSurfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.size(18.dp)
                )
            }
        }

        Spacer(Modifier.height(10.dp))
    }
}
