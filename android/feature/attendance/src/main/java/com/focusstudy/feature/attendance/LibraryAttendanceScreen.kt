package com.focusstudy.feature.attendance

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.focusstudy.core.database.LibraryAttendanceEntity
import com.focusstudy.core.designsystem.FocusColors

@Composable
fun LibraryAttendanceScreen(
    todayRecord: LibraryAttendanceEntity?,
    allRecords: List<LibraryAttendanceEntity>,
    currentStreak: Int,
    longestStreak: Int,
    liveElapsedFormatted: String,
    onCheckIn: () -> Unit,
    onCheckOut: () -> Unit,
    onExportCsv: () -> Unit
) {
    val presentDays = allRecords.size
    val extendedDays = allRecords.count { it.durationSeconds >= 28_800L }
    val fullDays = allRecords.count { it.durationSeconds in 21_600L until 28_800L }
    val halfDays = allRecords.count { it.durationSeconds in 14_400L until 21_600L }
    val timePassDays = allRecords.count { it.durationSeconds < 14_400L }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Library Attendance", style = MaterialTheme.typography.headlineMedium)
        Text(
            "One entry per day · Mark Attendance = PRESENT · Duration: <4h Time Pass · 4–6h Half Day · 6–8h Full Day · ≥8h Extended Study",
            style = MaterialTheme.typography.bodyMedium
        )

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(18.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = if (todayRecord != null) "PRESENT" else "NOT MARKED",
                    style = MaterialTheme.typography.labelMedium,
                    color = FocusColors.EmeraldPrimary
                )
                Text(liveElapsedFormatted, style = MaterialTheme.typography.displayLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = onCheckIn,
                        enabled = todayRecord == null,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = FocusColors.EmeraldPrimary,
                            contentColor = FocusColors.AmoledBlack
                        )
                    ) {
                        Text(if (todayRecord != null) "PRESENT" else "Mark Attendance")
                    }
                    Button(
                        onClick = onCheckOut,
                        enabled = todayRecord != null && todayRecord.checkOutTimestamp == null,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = FocusColors.ElectricBlue,
                            contentColor = FocusColors.TextPrimary
                        )
                    ) {
                        Text("Check Out")
                    }
                    OutlinedButton(onClick = onExportCsv) {
                        Text("CSV")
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
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Present Days: $presentDays · Streak: $currentStreak days (Longest: $longestStreak days)",
                    style = MaterialTheme.typography.titleMedium
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    LegendDot("Ext ($extendedDays)", FocusColors.EmeraldPrimary)
                    LegendDot("Full ($fullDays)", FocusColors.ElectricBlue)
                    LegendDot("Half ($halfDays)", FocusColors.WarningAmber)
                    LegendDot("TimePass ($timePassDays)", FocusColors.TextSecondary)
                }
            }
        }

        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun LegendDot(label: String, color: Color) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Box(modifier = Modifier.size(10.dp).clip(CircleShape).background(color))
        Text(label, style = MaterialTheme.typography.labelMedium)
    }
}
