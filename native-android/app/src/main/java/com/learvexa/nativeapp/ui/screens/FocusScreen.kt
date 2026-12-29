package com.learvexa.nativeapp.ui.screens

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DoNotDisturbOn
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.FocusMode
import com.learvexa.nativeapp.data.FocusSessionRecord
import com.learvexa.nativeapp.data.formatDurationSeconds
import com.learvexa.nativeapp.data.formatMinutesCompact
import com.learvexa.nativeapp.data.todayDateStr
import com.learvexa.nativeapp.nativeos.FocusLockController
import com.learvexa.nativeapp.ui.theme.AmberWarn
import kotlinx.coroutines.delay

data class PendingFocusLaunch(
    val subjectName: String,
    val taskTitle: String,
    val durationMinutes: Int
)

@Composable
fun FocusScreen(
    state: AppState,
    pendingLaunch: PendingFocusLaunch?,
    onClearPendingLaunch: () -> Unit,
    onLockStateChanged: (Boolean) -> Unit,
    onSessionCompleted: (FocusSessionRecord) -> Unit
) {
    val context = LocalContext.current
    val activity = context as? Activity
    val colors = MaterialTheme.colorScheme

    var activeTab by remember { mutableIntStateOf(0) } // 0 = Focus, 1 = History
    var mode by remember { mutableStateOf(FocusMode.STRICT) }
    var selectedSubject by remember { mutableStateOf(state.subjects.firstOrNull()?.name ?: "Maths") }
    var taskTitle by remember { mutableStateOf("") }
    var durationMinutes by remember { mutableIntStateOf(45) }

    var isLocked by remember { mutableStateOf(false) }
    var totalSeconds by remember { mutableIntStateOf(durationMinutes * 60) }
    var remainingSeconds by remember { mutableIntStateOf(durationMinutes * 60) }
    var dndGranted by remember { mutableStateOf(FocusLockController.isDndGranted(context)) }

    // Post-session completion card with 5-second auto-skip
    var showCompleteBanner by remember { mutableStateOf(false) }
    var autoSkipSeconds by remember { mutableIntStateOf(5) }
    var lastCompletedTitle by remember { mutableStateOf("") }

    fun startSession(subj: String, title: String, mins: Int, selectedMode: FocusMode) {
        val clamped = mins.coerceIn(5, 240)
        selectedSubject = subj
        taskTitle = title
        durationMinutes = clamped
        mode = selectedMode
        totalSeconds = clamped * 60
        remainingSeconds = clamped * 60
        showCompleteBanner = false
        isLocked = true
        onLockStateChanged(true)
        activity?.let { FocusLockController.enterFocusLock(it, selectedMode) }
    }

    fun stopSession(completed: Boolean) {
        isLocked = false
        onLockStateChanged(false)
        activity?.let { FocusLockController.exitFocusLock(it) }
        if (completed) {
            lastCompletedTitle = taskTitle.ifBlank { selectedSubject }
            onSessionCompleted(
                FocusSessionRecord(
                    subjectName = selectedSubject,
                    taskTitle = lastCompletedTitle,
                    mode = mode,
                    durationMinutes = durationMinutes,
                    completedAtMillis = System.currentTimeMillis(),
                    dateStr = todayDateStr()
                )
            )
            showCompleteBanner = true
            autoSkipSeconds = 5
        }
    }

    LaunchedEffect(pendingLaunch) {
        pendingLaunch?.let {
            startSession(it.subjectName, it.taskTitle, it.durationMinutes, mode)
            onClearPendingLaunch()
        }
    }

    LaunchedEffect(isLocked) {
        if (!isLocked) return@LaunchedEffect
        while (isLocked && remainingSeconds > 0) {
            delay(1000L)
            remainingSeconds--
        }
        if (isLocked && remainingSeconds <= 0) {
            stopSession(completed = true)
        }
    }

    LaunchedEffect(showCompleteBanner) {
        if (!showCompleteBanner) return@LaunchedEffect
        autoSkipSeconds = 5
        while (showCompleteBanner && autoSkipSeconds > 0) {
            delay(1000L)
            autoSkipSeconds--
        }
        if (showCompleteBanner) showCompleteBanner = false
    }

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

    BackHandler(enabled = isLocked) {
        // Keep Focus Lock active until user explicitly taps End Session
    }

    DisposableEffect(Unit) {
        onDispose {
            if (isLocked) {
                activity?.let { FocusLockController.exitFocusLock(it) }
            }
        }
    }

    // Active Full-Screen Native Focus Lock View (Pure Auto-Fullscreen in Strict/Kiosk, no manual toggle!)
    if (isLocked) {
        val progress = if (totalSeconds > 0) {
            1f - (remainingSeconds.toFloat() / totalSeconds.toFloat())
        } else 0f

        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF06080B))
                .padding(28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = "${mode.label.uppercase()} LOCK",
                    color = Color(0xFF00D68F),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 2.sp
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = selectedSubject,
                    color = Color(0xFFF3F6FA),
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold
                )
                if (taskTitle.isNotBlank()) {
                    Text(
                        text = taskTitle,
                        color = Color(0xFF8D99AA),
                        fontSize = 14.sp
                    )
                }
            }

            Box(
                modifier = Modifier.size(250.dp),
                contentAlignment = Alignment.Center
            ) {
                Canvas(modifier = Modifier.size(250.dp)) {
                    drawArc(
                        color = Color(0xFF171E29),
                        startAngle = -90f,
                        sweepAngle = 360f,
                        useCenter = false,
                        style = Stroke(width = 24f, cap = StrokeCap.Round)
                    )
                    drawArc(
                        color = Color(0xFF00D68F),
                        startAngle = -90f,
                        sweepAngle = 360f * progress,
                        useCenter = false,
                        style = Stroke(width = 24f, cap = StrokeCap.Round)
                    )
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = formatDurationSeconds(remainingSeconds.toLong()),
                        color = Color(0xFFF3F6FA),
                        fontSize = 38.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Stay locked in",
                        color = Color(0xFF8D99AA),
                        fontSize = 12.sp
                    )
                }
            }

            OutlinedButton(
                onClick = { stopSession(completed = false) },
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, Color(0x33FFFFFF)),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
            ) {
                Icon(Icons.Default.Stop, contentDescription = null, tint = Color(0xFFF3F6FA))
                Spacer(Modifier.width(8.dp))
                Text("End Session", color = Color(0xFFF3F6FA), fontWeight = FontWeight.SemiBold)
            }
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Text(
            text = "Focus Lock",
            color = colors.onBackground,
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold
        )
        Spacer(Modifier.height(10.dp))

        TabRow(selectedTabIndex = activeTab, containerColor = colors.background) {
            Tab(
                selected = activeTab == 0,
                onClick = { activeTab = 0 },
                text = { Text("Focus", fontWeight = FontWeight.SemiBold) }
            )
            Tab(
                selected = activeTab == 1,
                onClick = { activeTab = 1 },
                text = { Text("History (${state.focusSessions.size})", fontWeight = FontWeight.SemiBold) }
            )
        }

        Spacer(Modifier.height(14.dp))

        // Post-Session Completion Banner with 5s auto-skip
        if (showCompleteBanner) {
            Surface(
                color = colors.primary.copy(alpha = 0.12f),
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, colors.primary.copy(alpha = 0.4f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.CheckCircle, null, tint = colors.primary)
                            Spacer(Modifier.width(8.dp))
                            Column {
                                Text(
                                    "Session Completed",
                                    color = colors.onSurface,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp
                                )
                                Text(
                                    "$lastCompletedTitle · Relax eyes & breathe",
                                    color = colors.onSurfaceVariant,
                                    fontSize = 11.sp
                                )
                            }
                        }
                        TextButton(onClick = { showCompleteBanner = false }) {
                            Text("Done (${autoSkipSeconds}s)", fontFamily = FontFamily.Monospace)
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { autoSkipSeconds / 5f },
                        modifier = Modifier.fillMaxWidth(),
                        color = colors.primary,
                        trackColor = colors.surfaceVariant
                    )
                }
            }
        }

        if (activeTab == 0) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // DND Permission Prompt (only shown when Strict/Kiosk and not granted yet)
                if (!dndGranted && mode != FocusMode.FLEXIBLE) {
                    Surface(
                        color = AmberWarn.copy(alpha = 0.12f),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                modifier = Modifier.weight(1f),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.DoNotDisturbOn, null, tint = AmberWarn)
                                Spacer(Modifier.width(10.dp))
                                Text(
                                    "Allow Do Not Disturb access for real call/notification blocking.",
                                    fontSize = 12.sp,
                                    color = colors.onSurface
                                )
                            }
                            TextButton(onClick = {
                                FocusLockController.openDndSettings(context)
                                dndGranted = FocusLockController.isDndGranted(context)
                            }) {
                                Text("Enable", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                // Mode Picker
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Lock Mode", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onBackground)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FocusMode.entries.forEach { m ->
                            FilterChip(
                                selected = mode == m,
                                onClick = {
                                    mode = m
                                    dndGranted = FocusLockController.isDndGranted(context)
                                },
                                label = { Text(m.label) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                    Text(mode.description, fontSize = 12.sp, color = colors.onSurfaceVariant)
                }

                // Subject Picker
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Subject", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onBackground)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        state.subjects.forEach { sub ->
                            FilterChip(
                                selected = selectedSubject == sub.name,
                                onClick = { selectedSubject = sub.name },
                                label = { Text(sub.name) }
                            )
                        }
                    }
                }

                // Duration Chips
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Duration", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onBackground)
                        Text(
                            formatMinutesCompact(durationMinutes),
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            color = colors.primary
                        )
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(25, 45, 60, 90, 120).forEach { mins ->
                            FilterChip(
                                selected = durationMinutes == mins,
                                onClick = { durationMinutes = mins },
                                label = { Text(formatMinutesCompact(mins)) }
                            )
                        }
                    }
                }

                // Optional Task Title
                OutlinedTextField(
                    value = taskTitle,
                    onValueChange = { taskTitle = it },
                    label = { Text("Study topic (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Button(
                    onClick = { startSession(selectedSubject, taskTitle, durationMinutes, mode) },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = colors.primary,
                        contentColor = colors.onPrimary
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp)
                ) {
                    Icon(Icons.Default.PlayArrow, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Start ${mode.label} Session", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                }

                Spacer(Modifier.height(12.dp))
            }
        } else {
            // History Tab
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (state.focusSessions.isEmpty()) {
                    Text(
                        "No completed focus sessions yet.",
                        color = colors.onSurfaceVariant,
                        modifier = Modifier.padding(top = 24.dp)
                    )
                } else {
                    state.focusSessions.reversed().forEach { s ->
                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(s.taskTitle.ifBlank { s.subjectName }, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                                    Text(
                                        "${s.subjectName} · ${s.mode.label} · ${s.dateStr}",
                                        fontSize = 11.sp,
                                        color = colors.onSurfaceVariant
                                    )
                                }
                                Text(
                                    formatMinutesCompact(s.durationMinutes),
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.primary
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}
