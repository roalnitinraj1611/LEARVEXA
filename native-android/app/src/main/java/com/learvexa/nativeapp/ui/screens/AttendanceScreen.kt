package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.DoNotDisturbOn
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.LocalLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.formatDurationSeconds
import com.learvexa.nativeapp.data.formatMinutesCompact
import com.learvexa.nativeapp.data.formatWeekdayDate
import com.learvexa.nativeapp.data.todayDateStr
import com.learvexa.nativeapp.nativeos.FocusLockController
import kotlinx.coroutines.delay
import java.time.LocalDate

@Composable
fun AttendanceScreen(
    state: AppState,
    onCheckIn: () -> Unit,
    onCheckOut: () -> Unit,
    onToggleTheme: () -> Unit,
    onChangeDailyGoal: (Int) -> Unit,
    onBack: (() -> Unit)? = null
) {
    val context = LocalContext.current
    val colors = MaterialTheme.colorScheme
    val today = remember { todayDateStr() }
    var nowMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var dndGranted by remember { mutableStateOf(FocusLockController.isDndGranted(context)) }

    val todayRecord = state.attendance.firstOrNull { it.dateStr == today }
    val isCheckedIn = todayRecord != null && todayRecord.checkOutMillis == null

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                dndGranted = FocusLockController.isDndGranted(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    LaunchedEffect(isCheckedIn) {
        while (isCheckedIn) {
            nowMillis = System.currentTimeMillis()
            delay(1000L)
        }
    }

    val totalSeconds = state.attendance.sumOf { it.durationSeconds(nowMillis) }
    val streak = remember(state.attendance) {
        val dates = state.attendance.map { it.dateStr }.toSet()
        var count = 0
        var cursor = LocalDate.now()
        while (dates.contains(cursor.toString())) {
            count++
            cursor = cursor.minusDays(1)
        }
        count
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (onBack != null) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                }
            }
            Column {
                Text(
                    "Library & Settings",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text(
                    "Attendance tracking and native Android controls",
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant
                )
            }
        }

        // Check-In / Check-Out Hero Card
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(
                1.dp,
                if (isCheckedIn) colors.primary.copy(alpha = 0.5f) else colors.outline
            ),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Default.LocalLibrary, null, tint = colors.primary)
                    Text(
                        if (isCheckedIn) "Checked In at Library"
                        else if (todayRecord != null) "Today Completed"
                        else "Not Checked In Yet",
                        fontWeight = FontWeight.Bold,
                        color = colors.onSurface
                    )
                }

                val liveSec = todayRecord?.durationSeconds(nowMillis) ?: 0L
                Text(
                    formatDurationSeconds(liveSec),
                    fontFamily = FontFamily.Monospace,
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isCheckedIn) colors.primary else colors.onSurface
                )

                if (isCheckedIn) {
                    OutlinedButton(
                        onClick = onCheckOut,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Text("Check Out", fontWeight = FontWeight.Bold)
                    }
                } else {
                    Button(
                        onClick = onCheckIn,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primary,
                            contentColor = colors.onPrimary
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Text(
                            if (todayRecord != null) "Resume Check-In" else "Check In Now",
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        // Metrics
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                color = colors.surface,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, colors.outline),
                modifier = Modifier.weight(1f)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text("Streak", fontSize = 11.sp, color = colors.onSurfaceVariant)
                    Text(
                        "${streak}d",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        color = colors.primary
                    )
                }
            }
            Surface(
                color = colors.surface,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, colors.outline),
                modifier = Modifier.weight(1f)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text("Total Time", fontSize = 11.sp, color = colors.onSurfaceVariant)
                    Text(
                        formatMinutesCompact((totalSeconds / 60).toInt()),
                        fontFamily = FontFamily.Monospace,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        color = colors.onSurface
                    )
                }
            }
        }

        // Settings Section
        Text("Settings", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = colors.onBackground)
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Daily Goal Stepper
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.AccessTime, null, tint = colors.primary, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("Daily Study Goal", fontWeight = FontWeight.Medium, fontSize = 14.sp, color = colors.onSurface)
                            Text(
                                formatMinutesCompact(state.dailyTargetMinutes),
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace,
                                color = colors.onSurfaceVariant
                            )
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        TextButton(onClick = {
                            onChangeDailyGoal((state.dailyTargetMinutes - 60).coerceAtLeast(60))
                        }) { Text("−1h", fontWeight = FontWeight.Bold) }
                        TextButton(onClick = {
                            onChangeDailyGoal((state.dailyTargetMinutes + 60).coerceAtMost(960))
                        }) { Text("+1h", fontWeight = FontWeight.Bold) }
                    }
                }

                // DND Access
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.DoNotDisturbOn, null, tint = colors.primary, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("Do Not Disturb Access", fontWeight = FontWeight.Medium, fontSize = 14.sp, color = colors.onSurface)
                            Text(
                                if (dndGranted) "Granted · Real call/notification lock" else "Needed for Strict & Kiosk Lock",
                                fontSize = 11.sp,
                                color = colors.onSurfaceVariant
                            )
                        }
                    }
                    TextButton(onClick = {
                        FocusLockController.openDndSettings(context)
                        dndGranted = FocusLockController.isDndGranted(context)
                    }) {
                        Text(if (dndGranted) "Manage" else "Enable", fontWeight = FontWeight.Bold)
                    }
                }

                // Dark Mode Toggle
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            if (state.darkMode) Icons.Default.DarkMode else Icons.Default.LightMode,
                            null,
                            tint = colors.primary,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("Dark Theme", fontWeight = FontWeight.Medium, fontSize = 14.sp, color = colors.onSurface)
                            Text(if (state.darkMode) "Obsidian Dark" else "Crisp Light", fontSize = 11.sp, color = colors.onSurfaceVariant)
                        }
                    }
                    Switch(checked = state.darkMode, onCheckedChange = { onToggleTheme() })
                }
            }
        }

        // Attendance History
        Text("Recent Attendance", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = colors.onBackground)
        if (state.attendance.isEmpty()) {
            Text(
                "No library check-ins recorded yet.",
                color = colors.onSurfaceVariant,
                fontSize = 13.sp
            )
        } else {
            state.attendance.sortedByDescending { it.dateStr }.take(20).forEach { rec ->
                Surface(
                    color = colors.surface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, colors.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(formatWeekdayDate(rec.dateStr), fontWeight = FontWeight.Medium, color = colors.onSurface)
                        Text(
                            formatDurationSeconds(rec.durationSeconds(nowMillis)),
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            color = if (rec.checkOutMillis == null) colors.primary else colors.onSurfaceVariant
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))
    }
}
