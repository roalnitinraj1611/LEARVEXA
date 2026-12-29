package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.SubjectPalette
import com.learvexa.nativeapp.data.formatMinutesCompact
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

@Composable
fun AnalyticsScreen(
    state: AppState,
    onBack: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val last7Days = remember(state.focusSessions) {
        val today = LocalDate.now()
        (6 downTo 0).map { offset ->
            val d = today.minusDays(offset.toLong())
            val ds = d.toString()
            val mins = state.focusSessions.filter { it.dateStr == ds }.sumOf { it.durationMinutes }
            val label = d.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.getDefault()).take(2)
            label to mins
        }
    }
    val totalFocusMins = state.focusSessions.sumOf { it.durationMinutes }
    val weekMins = last7Days.sumOf { it.second }
    val avgDailyMins = weekMins / 7
    val bestDayMins = last7Days.maxOfOrNull { it.second } ?: 0
    val maxChartMins = bestDayMins.coerceAtLeast(state.dailyTargetMinutes).coerceAtLeast(60)

    val bySubject = state.focusSessions
        .groupBy { it.subjectName }
        .mapValues { entry -> entry.value.sumOf { it.durationMinutes } }
        .entries
        .sortedByDescending { it.value }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, contentDescription = "Back")
            }
            Column {
                Text(
                    "Study Analytics",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text(
                    "Real focus, attendance & subject insights",
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant
                )
            }
        }

        // Top KPI Grid
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile("Total Study", formatMinutesCompact(totalFocusMins), "${state.focusSessions.size} sessions", Modifier.weight(1f))
            StatTile("Last 7 Days", formatMinutesCompact(weekMins), "Avg ${formatMinutesCompact(avgDailyMins)}/d", Modifier.weight(1f))
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile("Best Day", formatMinutesCompact(bestDayMins), "Goal ${formatMinutesCompact(state.dailyTargetMinutes)}", Modifier.weight(1f))
            val examsAvg = if (state.examHistory.isEmpty()) "—" else {
                val pct = state.examHistory.map {
                    if (it.maxScore > 0) (it.score / it.maxScore) * 100.0 else 0.0
                }.average()
                "${pct.toInt()}%"
            }
            StatTile("Mock Avg", examsAvg, "${state.examHistory.size} exams", Modifier.weight(1f))
        }

        // 7-Day Focus Bar Chart
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("7-Day Focus Trend", fontWeight = FontWeight.Bold, color = colors.onSurface)
                val barColor = colors.primary
                val trackColor = colors.surfaceVariant
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(140.dp)
                ) {
                    val count = last7Days.size
                    val slotW = size.width / count
                    val barW = slotW * 0.52f
                    last7Days.forEachIndexed { idx, (_, mins) ->
                        val left = idx * slotW + (slotW - barW) / 2f
                        drawRoundRect(
                            color = trackColor,
                            topLeft = Offset(left, 0f),
                            size = Size(barW, size.height),
                            cornerRadius = CornerRadius(12f, 12f)
                        )
                        val h = (mins.toFloat() / maxChartMins.toFloat()).coerceIn(0f, 1f) * size.height
                        if (h > 0f) {
                            drawRoundRect(
                                color = barColor,
                                topLeft = Offset(left, size.height - h),
                                size = Size(barW, h),
                                cornerRadius = CornerRadius(12f, 12f)
                            )
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceAround
                ) {
                    last7Days.forEach { (label, mins) ->
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = colors.onSurfaceVariant)
                            Text(
                                if (mins > 0) formatMinutesCompact(mins) else "0",
                                fontSize = 9.sp,
                                fontFamily = FontFamily.Monospace,
                                color = if (mins > 0) colors.primary else colors.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }

        // Subject Breakdown
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("By Subject", fontWeight = FontWeight.Bold, color = colors.onSurface)
                if (bySubject.isEmpty()) {
                    Text("Complete a focus session to see subject stats.", fontSize = 12.sp, color = colors.onSurfaceVariant)
                } else {
                    val topMins = bySubject.first().value.coerceAtLeast(1)
                    bySubject.forEachIndexed { idx, (name, mins) ->
                        val c = state.subjects.firstOrNull { it.name == name }?.colorHex
                            ?: SubjectPalette[idx % SubjectPalette.size]
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(name, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = colors.onSurface)
                                Text(
                                    formatMinutesCompact(mins),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(c)
                                )
                            }
                            LinearProgressIndicator(
                                progress = { mins.toFloat() / topMins.toFloat() },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(7.dp)
                                    .clip(RoundedCornerShape(4.dp)),
                                color = Color(c),
                                trackColor = colors.surfaceVariant
                            )
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun StatTile(label: String, value: String, sub: String, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    Surface(
        color = colors.surface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, colors.outline),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(label, fontSize = 11.sp, color = colors.onSurfaceVariant)
            Text(
                value,
                fontSize = 20.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = colors.onSurface
            )
            Text(sub, fontSize = 10.sp, color = colors.primary)
        }
    }
}
