package com.learvexa.nativeapp.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.filled.Warning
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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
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
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.learvexa.nativeapp.data.AlarmItem
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.nativeos.AlarmScheduler
import com.learvexa.nativeapp.ui.theme.AmberWarn
import com.learvexa.nativeapp.ui.theme.DangerRed
import kotlinx.coroutines.delay
import java.util.Locale

private val WeekdayLabels = listOf(1 to "M", 2 to "T", 3 to "W", 4 to "T", 5 to "F", 6 to "S", 7 to "S")
private val WeekdayShort = mapOf(1 to "Mon", 2 to "Tue", 3 to "Wed", 4 to "Thu", 5 to "Fri", 6 to "Sat", 7 to "Sun")

@Composable
fun AlarmScreen(
    state: AppState,
    onAlarmsChanged: (List<AlarmItem>) -> Unit
) {
    val context = LocalContext.current
    val colors = MaterialTheme.colorScheme
    var editingAlarm by remember { mutableStateOf<AlarmItem?>(null) }
    var showDialog by remember { mutableStateOf(false) }

    var nowMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var exactAllowed by remember { mutableStateOf(AlarmScheduler.canScheduleExactAlarms(context)) }
    var fullScreenAllowed by remember { mutableStateOf(AlarmScheduler.canUseFullScreenIntent(context)) }
    var ignoringBattery by remember { mutableStateOf(AlarmScheduler.isIgnoringBatteryOptimizations(context)) }
    var notifAllowed by remember {
        mutableStateOf(
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    LaunchedEffect(Unit) {
        while (true) {
            nowMillis = System.currentTimeMillis()
            delay(30_000L)
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                nowMillis = System.currentTimeMillis()
                exactAllowed = AlarmScheduler.canScheduleExactAlarms(context)
                fullScreenAllowed = AlarmScheduler.canUseFullScreenIntent(context)
                ignoringBattery = AlarmScheduler.isIgnoringBatteryOptimizations(context)
                notifAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                    ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                    PackageManager.PERMISSION_GRANTED
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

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
                    "Tap any alarm to edit · Math Challenge ready",
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant
                )
            }
            Button(
                onClick = {
                    editingAlarm = null
                    showDialog = true
                },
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

        Spacer(Modifier.height(12.dp))

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Permission reliability banners (only shown if needed)
            if (!exactAllowed) {
                PermissionWarningCard(
                    message = "Allow Exact Alarms so alarms ring on the exact minute.",
                    actionLabel = "Allow",
                    onAction = { AlarmScheduler.openExactAlarmSettings(context) }
                )
            }
            if (!notifAllowed) {
                PermissionWarningCard(
                    message = "Enable Notifications so ringing alarms can display.",
                    actionLabel = "Enable",
                    onAction = { AlarmScheduler.openNotificationSettings(context) }
                )
            } else if (!fullScreenAllowed) {
                PermissionWarningCard(
                    message = "Allow Full-Screen Alarms to wake the lock screen automatically.",
                    actionLabel = "Allow",
                    onAction = { AlarmScheduler.openFullScreenIntentSettings(context) }
                )
            }
            if (!ignoringBattery) {
                PermissionWarningCard(
                    message = "Turn off Battery Optimization so alarms keep working in the background.",
                    actionLabel = "Fix",
                    onAction = { AlarmScheduler.openBatteryOptimizationSettings(context) }
                )
            }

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
                    val countdownText = if (alarm.enabled) {
                        val nextAt = AlarmScheduler.computeNextTriggerMillis(alarm, nowMillis)
                        AlarmScheduler.formatCountdownTo(nextAt, nowMillis)
                    } else null

                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(
                            1.dp,
                            if (alarm.enabled) colors.primary.copy(alpha = 0.45f) else colors.outline
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                editingAlarm = alarm
                                showDialog = true
                            }
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.Bottom,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        alarm.formattedTime(),
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 24.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (alarm.enabled) colors.onSurface else colors.onSurfaceVariant
                                    )
                                    if (countdownText != null) {
                                        Text(
                                            countdownText,
                                            fontSize = 11.sp,
                                            color = colors.primary,
                                            fontWeight = FontWeight.SemiBold,
                                            modifier = Modifier.padding(bottom = 3.dp)
                                        )
                                    }
                                }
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

    if (showDialog) {
        AddEditAlarmDialog(
            initialAlarm = editingAlarm,
            onDismiss = {
                showDialog = false
                editingAlarm = null
            },
            onSave = { savedAlarm ->
                val exists = state.alarms.any { it.id == savedAlarm.id }
                val updatedList = if (exists) {
                    state.alarms.map { if (it.id == savedAlarm.id) savedAlarm else it }
                } else {
                    state.alarms + savedAlarm
                }
                onAlarmsChanged(updatedList)
                showDialog = false
                editingAlarm = null
            }
        )
    }
}

@Composable
private fun PermissionWarningCard(
    message: String,
    actionLabel: String,
    onAction: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    Surface(
        color = AmberWarn.copy(alpha = 0.12f),
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.45f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Default.Warning, contentDescription = null, tint = AmberWarn, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(message, fontSize = 12.sp, color = colors.onSurface)
            }
            TextButton(onClick = onAction) {
                Text(actionLabel, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun AddEditAlarmDialog(
    initialAlarm: AlarmItem?,
    onDismiss: () -> Unit,
    onSave: (AlarmItem) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    var hour24 by remember(initialAlarm?.id) { mutableIntStateOf(initialAlarm?.hour ?: 5) }
    var minute by remember(initialAlarm?.id) { mutableIntStateOf(initialAlarm?.minute ?: 30) }
    var label by remember(initialAlarm?.id) { mutableStateOf(initialAlarm?.label ?: "Morning Study") }
    var repeatDays by remember(initialAlarm?.id) {
        mutableStateOf(initialAlarm?.repeatDays ?: setOf(1, 2, 3, 4, 5, 6, 7))
    }
    var mathChallenge by remember(initialAlarm?.id) { mutableStateOf(initialAlarm?.mathChallenge ?: true) }
    var snoozeMinutes by remember(initialAlarm?.id) { mutableIntStateOf(initialAlarm?.snoozeMinutes ?: 5) }

    val displayHour = if (hour24 % 12 == 0) 12 else hour24 % 12
    val isPm = hour24 >= 12

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                if (initialAlarm == null) "New Alarm" else "Edit Alarm",
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Time stepper row with exact 1-minute precision
                Surface(
                    color = colors.surfaceVariant,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 10.dp, horizontal = 8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceEvenly,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                TextButton(onClick = { hour24 = (hour24 + 1) % 24 }) { Text("+", fontSize = 18.sp) }
                                Text(
                                    String.format(Locale.US, "%02d", displayHour),
                                    fontSize = 26.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold
                                )
                                TextButton(onClick = { hour24 = (hour24 + 23) % 24 }) { Text("−", fontSize = 18.sp) }
                            }
                            Text(":", fontSize = 26.sp, fontWeight = FontWeight.Bold)
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                TextButton(onClick = { minute = (minute + 1) % 60 }) { Text("+", fontSize = 18.sp) }
                                Text(
                                    String.format(Locale.US, "%02d", minute),
                                    fontSize = 26.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold
                                )
                                TextButton(onClick = { minute = (minute + 59) % 60 }) { Text("−", fontSize = 18.sp) }
                            }
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                FilterChip(
                                    selected = !isPm,
                                    onClick = { if (isPm) hour24 = (hour24 + 12) % 24 },
                                    label = { Text("AM", fontWeight = FontWeight.Bold, fontSize = 11.sp) }
                                )
                                FilterChip(
                                    selected = isPm,
                                    onClick = { if (!isPm) hour24 = (hour24 + 12) % 24 },
                                    label = { Text("PM", fontWeight = FontWeight.Bold, fontSize = 11.sp) }
                                )
                            }
                        }
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            TextButton(onClick = { minute = (minute + 55) % 60 }) { Text("−5m", fontSize = 11.sp) }
                            TextButton(onClick = { minute = (minute + 5) % 60 }) { Text("+5m", fontSize = 11.sp) }
                        }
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
                    val saved = if (initialAlarm != null) {
                        initialAlarm.copy(
                            label = label.trim().ifEmpty { "Wake Up" },
                            hour = hour24,
                            minute = minute,
                            enabled = true,
                            repeatDays = repeatDays,
                            mathChallenge = mathChallenge,
                            snoozeMinutes = snoozeMinutes
                        )
                    } else {
                        AlarmItem(
                            label = label.trim().ifEmpty { "Wake Up" },
                            hour = hour24,
                            minute = minute,
                            enabled = true,
                            repeatDays = repeatDays,
                            mathChallenge = mathChallenge,
                            snoozeMinutes = snoozeMinutes
                        )
                    }
                    onSave(saved)
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.primary,
                    contentColor = colors.onPrimary
                )
            ) {
                Text(
                    if (initialAlarm == null) "Save Alarm" else "Update",
                    fontWeight = FontWeight.Bold
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
