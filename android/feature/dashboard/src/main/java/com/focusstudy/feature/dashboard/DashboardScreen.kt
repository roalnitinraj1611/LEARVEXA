package com.focusstudy.feature.dashboard

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.focusstudy.core.designsystem.FocusColors

data class DashboardUiState(
    val todayStudyMinutes: Int = 0,
    val dailyTargetMinutes: Int = 360,
    val attendanceStatusLabel: String = "Not Checked In",
    val attendanceDurationFormatted: String = "00:00:00",
    val attendanceStreakDays: Int = 0,
    val isCheckedInToday: Boolean = false,
    val isCheckedOutToday: Boolean = false,
    val upcomingTimetableTitle: String? = null,
    val upcomingTimetableWindow: String? = null,
    val examCountdownDays: Int? = null,
    val examGoal: String = "Set Exam Goal in Settings"
)

@Composable
fun DashboardScreen(
    state: DashboardUiState,
    onOpenFocus: () -> Unit,
    onOpenCalculator: () -> Unit,
    onOpenPdfLibrary: () -> Unit,
    onOpenJobUtility: () -> Unit = {},
    onOpenTimetable: () -> Unit = {},
    onOpenAlarm: () -> Unit = {},
    onOpenAnalytics: () -> Unit = {},
    onOpenSettings: () -> Unit = {},
    onCheckIn: () -> Unit,
    onCheckOut: () -> Unit
) {
    val progress = (state.todayStudyMinutes.toFloat() / state.dailyTargetMinutes.coerceAtLeast(1))
        .coerceIn(0f, 1f)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = "FOCUS STUDY",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold
        )
        Text(
            text = state.examCountdownDays?.let { "${state.examGoal} · $it days left" } ?: state.examGoal,
            style = MaterialTheme.typography.bodyMedium
        )

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("Today's Study Progress", style = MaterialTheme.typography.labelMedium)
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "${state.todayStudyMinutes}m / ${state.dailyTargetMinutes}m",
                    style = MaterialTheme.typography.titleMedium,
                    color = FocusColors.EmeraldPrimary
                )
                Spacer(Modifier.height(10.dp))
                LinearProgressIndicator(
                    progress = { progress },
                    color = FocusColors.EmeraldPrimary,
                    trackColor = FocusColors.SecondarySurface,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Library Attendance · ${state.attendanceStreakDays}d streak", style = MaterialTheme.typography.labelMedium)
                Text(
                    text = "${state.attendanceStatusLabel} (${state.attendanceDurationFormatted})",
                    style = MaterialTheme.typography.titleMedium
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (!state.isCheckedInToday) {
                        Button(
                            onClick = onCheckIn,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = FocusColors.EmeraldPrimary,
                                contentColor = FocusColors.AmoledBlack
                            )
                        ) {
                            Text("CHECK IN")
                        }
                    } else if (!state.isCheckedOutToday) {
                        Button(
                            onClick = onCheckOut,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = FocusColors.ElectricBlue,
                                contentColor = FocusColors.TextPrimary
                            )
                        ) {
                            Text("CHECK OUT")
                        }
                    }
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Today's Timetable", style = MaterialTheme.typography.labelMedium)
                Text(
                    text = state.upcomingTimetableTitle ?: "No timetable block scheduled yet",
                    style = MaterialTheme.typography.titleMedium
                )
                state.upcomingTimetableWindow?.let {
                    Text(it, style = MaterialTheme.typography.bodyMedium, color = FocusColors.EmeraldPrimary)
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Government Job Utility Center", style = MaterialTheme.typography.labelMedium, color = FocusColors.EmeraldPrimary)
                Text(
                    text = "Resume Builder · Photo & Signature KB Tools · Two Photos on 1 A4 · DOCX & PDF Suite · Vault",
                    style = MaterialTheme.typography.bodyMedium
                )
                Button(
                    onClick = onOpenJobUtility,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = FocusColors.ElectricBlue,
                        contentColor = FocusColors.TextPrimary
                    )
                ) {
                    Text("Open Job Utility Center")
                }
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = onOpenFocus,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(
                    containerColor = FocusColors.EmeraldPrimary,
                    contentColor = FocusColors.AmoledBlack
                )
            ) {
                Text("Start Focus")
            }
            OutlinedButton(onClick = onOpenCalculator, modifier = Modifier.weight(1f)) {
                Text("Calculator")
            }
            OutlinedButton(onClick = onOpenPdfLibrary, modifier = Modifier.weight(1f)) {
                Text("PDFs")
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onOpenTimetable, modifier = Modifier.weight(1f)) {
                Text("Timetable")
            }
            OutlinedButton(onClick = onOpenAlarm, modifier = Modifier.weight(1f)) {
                Text("Alarm")
            }
            OutlinedButton(onClick = onOpenAnalytics, modifier = Modifier.weight(1f)) {
                Text("Analytics")
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onOpenSettings, modifier = Modifier.weight(1f)) {
                Text("Settings")
            }
        }
    }
}
