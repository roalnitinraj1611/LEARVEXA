package com.focusstudy.feature.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.focusstudy.core.common.AppSettingsSnapshot
import com.focusstudy.core.designsystem.FocusColors

@Composable
fun SettingsScreen(
    settings: AppSettingsSnapshot,
    onToggleNotifications: (Boolean) -> Unit,
    onClearAllDataConfirmed: () -> Unit
) {
    var confirmClear by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Settings & Privacy", style = MaterialTheme.typography.headlineMedium)

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Notifications & Streak Alerts", style = MaterialTheme.typography.titleMedium)
                    Text("Timetable & Library Attendance reminders", style = MaterialTheme.typography.bodyMedium)
                }
                Switch(
                    checked = settings.notificationsEnabled,
                    onCheckedChange = onToggleNotifications
                )
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Attendance Thresholds", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Present: ${settings.presentMinMinutes / 60}h · Half Day: ${settings.halfDayMinMinutes / 60}h · Full Day: ${settings.fullDayMinMinutes / 60}h",
                    style = MaterialTheme.typography.bodyMedium
                )
            }
        }

        Button(
            onClick = { confirmClear = true },
            colors = ButtonDefaults.buttonColors(
                containerColor = FocusColors.AlertCrimson,
                contentColor = FocusColors.TextPrimary
            ),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Clear All Local Data")
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.SecondarySurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("FOCUS STUDY v1.0", style = MaterialTheme.typography.titleMedium)
                Text("Offline-first Room + DataStore · minSdk 26 · AMOLED Dark", style = MaterialTheme.typography.bodyMedium)
            }
        }
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text("Confirm Local Data Reset") },
            text = { Text("This deletes all saved focus sessions, timetable entries, attendance records, and calculator history.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmClear = false
                    onClearAllDataConfirmed()
                }) {
                    Text("Clear Data", color = FocusColors.AlertCrimson)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmClear = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
