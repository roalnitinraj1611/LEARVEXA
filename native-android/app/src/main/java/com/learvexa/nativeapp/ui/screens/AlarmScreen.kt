package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Alarm
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AlarmItem
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.nativeos.AlarmScheduler
import com.learvexa.nativeapp.ui.theme.DangerRed

private val WeekdayLabels = listOf(1 to "M", 2 to "T", 3 to "W", 4 to "T", 5 to "F", 6 to "S", 7 to "S")
private val WeekdayShort = mapOf(1 to "Mon", 2 to "Tue", 3 to "Wed", 4 to "Thu", 5 to "Fri", 6 to "Sat", 7 to "Sun")

@Composable
fun AlarmScreen(
    state: AppState,
    onAlarmsChanged: (List<AlarmItem>) -> Unit
) {
    val context = LocalContext.current
    val colors = MaterialTheme.colorScheme
    var showAddDialog by remember { mutableStateOf(false) }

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
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    "Smart Alarm",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text(
                    "Native lock-screen alarms with Math Challenge",
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant
                )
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
                Text("Add", fontWeight = FontWeight.Bold)
            }
        }

        Spacer(Modifier.height(12.dp))

        OutlinedButton(
            onClick = { AlarmScheduler.testRingNow(context) },
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Icon(Icons.Default.NotificationsActive, null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Test Ring Now", fontWeight = FontWeight.SemiBold)
        }

        Spacer(Modifier.height(14.dp))

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (state.alarms.isEmpty()) {
                Surface(
                    color = colors.surface,
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, colors.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(22.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(Icons.Default.Alarm, null, tint = colors.primary, modifier = Modifier.size(34.dp))
                        Text("No alarms yet", fontWeight = FontWeight.Bold, color = colors.onSurface)
                        Text(
                            "Tap Add to set an exact wake-up alarm that rings even when the app is closed.",
                            fontSize = 12.sp,
                            color = colors.onSurfaceVariant
                        )
                    }
                }
            } else {
                state.alarms.sortedWith(compareBy({ it.hour }, { it.minute })).forEach { alarm ->
                    val repeatText = when {
                        alarm.repeatDays.isEmpty() -> "One-time"
                        alarm.repeatDays.size == 7 -> "Every day"
                        else -> alarm.repeatDays.sorted().mapNotNull { WeekdayShort[it] }.joinToString(", ")
                    }

                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(
                            1.dp,
                            if (alarm.enabled) colors.primary.copy(alpha = 0.45f) else colors.outline
                        ),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    alarm.formattedTime(),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 24.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (alarm.enabled) colors.onSurface else colors.onSurfaceVariant
                                )
                                Text(
                                    alarm.label,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = colors.onSurface
                                )
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(repeatText, fontSize = 11.sp, color = colors.onSurfaceVariant)
                                    if (alarm.mathChallenge) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Icon(
                                                Icons.Default.Calculate,
                                                contentDescription = null,
                                                tint = colors.primary,
                                                modifier = Modifier.size(13.dp)
                                            )
                                            Spacer(Modifier.width(2.dp))
                                            Text("Math", fontSize = 11.sp, color = colors.primary, fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                    Text("Snooze ${alarm.snoozeMinutes}m", fontSize = 11.sp, color = colors.onSurfaceVariant)
                                }
                            }
                            Switch(
                                checked = alarm.enabled,
                                onCheckedChange = { checked ->
                                    val updated = state.alarms.map {
                                        if (it.id == alarm.id) it.copy(enabled = checked) else it
                                    }
                                    onAlarmsChanged(updated)
                                }
                            )
                            IconButton(
                                onClick = {
                                    AlarmScheduler.cancel(context, alarm)
                                    onAlarmsChanged(state.alarms.filterNot { it.id == alarm.id })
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
        AddAlarmDialog(
            onDismiss = { showAddDialog = false },
            onSave = { newAlarm ->
                onAlarmsChanged(state.alarms + newAlarm)
                showAddDialog = false
            }
        )
    }
}

@Composable
private fun AddAlarmDialog(
    onDismiss: () -> Unit,
    onSave: (AlarmItem) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    var hour24 by remember { mutableIntStateOf(5) }
    var minute by remember { mutableIntStateOf(30) }
    var label by remember { mutableStateOf("Morning Study") }
    var repeatDays by remember { mutableStateOf(setOf(1, 2, 3, 4, 5, 6, 7)) }
    var mathChallenge by remember { mutableStateOf(true) }
    var snoozeMinutes by remember { mutableIntStateOf(5) }

    val displayHour = if (hour24 % 12 == 0) 12 else hour24 % 12
    val isPm = hour24 >= 12

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New Alarm", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                // Time stepper row
                Surface(
                    color = colors.surfaceVariant,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 10.dp, horizontal = 8.dp),
                        horizontalArrangement = Arrangement.SpaceEvenly,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            TextButton(onClick = { hour24 = (hour24 + 1) % 24 }) { Text("+", fontSize = 18.sp) }
                            Text(
                                String.format("%02d", displayHour),
                                fontSize = 26.sp,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold
                            )
                            TextButton(onClick = { hour24 = (hour24 + 23) % 24 }) { Text("−", fontSize = 18.sp) }
                        }
                        Text(":", fontSize = 26.sp, fontWeight = FontWeight.Bold)
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            TextButton(onClick = { minute = (minute + 5) % 60 }) { Text("+", fontSize = 18.sp) }
                            Text(
                                String.format("%02d", minute),
                                fontSize = 26.sp,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold
                            )
                            TextButton(onClick = { minute = (minute + 55) % 60 }) { Text("−", fontSize = 18.sp) }
                        }
                        FilterChip(
                            selected = isPm,
                            onClick = { hour24 = (hour24 + 12) % 24 },
                            label = { Text(if (isPm) "PM" else "AM", fontWeight = FontWeight.Bold) }
                        )
                    }
                }

                OutlinedTextField(
                    value = label,
                    onValueChange = { label = it },
                    label = { Text("Label") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Repeat", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = colors.onSurfaceVariant)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        WeekdayLabels.forEach { (dayNum, short) ->
                            FilterChip(
                                selected = dayNum in repeatDays,
                                onClick = {
                                    repeatDays = if (dayNum in repeatDays) repeatDays - dayNum
                                    else repeatDays + dayNum
                                },
                                label = { Text(short, fontSize = 11.sp) }
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Math Challenge to stop", fontSize = 13.sp, color = colors.onSurface)
                    Switch(checked = mathChallenge, onCheckedChange = { mathChallenge = it })
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Snooze:", fontSize = 12.sp, color = colors.onSurfaceVariant)
                    listOf(5, 10, 15).forEach { m ->
                        FilterChip(
                            selected = snoozeMinutes == m,
                            onClick = { snoozeMinutes = m },
                            label = { Text("${m}m", fontSize = 11.sp) }
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(
                        AlarmItem(
                            label = label.trim().ifEmpty { "Wake Up" },
                            hour = hour24,
                            minute = minute,
                            enabled = true,
                            repeatDays = repeatDays,
                            mathChallenge = mathChallenge,
                            snoozeMinutes = snoozeMinutes
                        )
                    )
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.primary,
                    contentColor = colors.onPrimary
                )
            ) { Text("Save Alarm", fontWeight = FontWeight.Bold) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
