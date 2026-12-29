package com.learvexa.nativeapp

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Alarm
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.EventNote
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.learvexa.nativeapp.data.AlarmItem
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.AttendanceRecord
import com.learvexa.nativeapp.data.LearvexaStore
import com.learvexa.nativeapp.data.todayDateStr
import com.learvexa.nativeapp.nativeos.AlarmScheduler
import com.learvexa.nativeapp.nativeos.AppBlockerManager
import com.learvexa.nativeapp.nativeos.FocusLockController
import com.learvexa.nativeapp.ui.screens.AlarmScreen
import com.learvexa.nativeapp.ui.screens.AnalyticsScreen
import com.learvexa.nativeapp.ui.screens.AttendanceScreen
import com.learvexa.nativeapp.ui.screens.CalcSpeedScreen
import com.learvexa.nativeapp.ui.screens.CalculatorScreen
import com.learvexa.nativeapp.ui.screens.ExamOmrScreen
import com.learvexa.nativeapp.ui.screens.FocusScreen
import com.learvexa.nativeapp.ui.screens.HomeScreen
import com.learvexa.nativeapp.ui.screens.JobUtilityScreen
import com.learvexa.nativeapp.ui.screens.PdfToolsScreen
import com.learvexa.nativeapp.ui.screens.PendingFocusLaunch
import com.learvexa.nativeapp.ui.screens.ScannerScreen
import com.learvexa.nativeapp.ui.screens.StudyPlanScreen
import com.learvexa.nativeapp.ui.screens.TimetableScreen
import com.learvexa.nativeapp.ui.screens.ToolRoute
import com.learvexa.nativeapp.ui.screens.ToolsHubScreen
import com.learvexa.nativeapp.ui.screens.VitalProScreen
import com.learvexa.nativeapp.ui.theme.LearvexaTheme

private data class NavTab(
    val label: String,
    val icon: ImageVector
)

private val AppTabs = listOf(
    NavTab("Home", Icons.Default.Home),
    NavTab("Focus", Icons.Default.Shield),
    NavTab("Plan", Icons.Default.EventNote),
    NavTab("Alarm", Icons.Default.Alarm),
    NavTab("Tools", Icons.Default.Apps)
)

class MainActivity : ComponentActivity() {
    private val notifPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* optional permission handled gracefully */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        val store = LearvexaStore(applicationContext)
        val initialState = store.load()
        FocusLockController.restoreDndIfStuck(applicationContext)
        AppBlockerManager.stop(applicationContext)
        AlarmScheduler.syncAll(applicationContext, initialState.alarms)

        setContent {
            LearvexaRootApp(
                initialState = initialState,
                onPersist = { updated -> store.save(updated) },
                onSyncAlarms = { alarms -> AlarmScheduler.syncAll(applicationContext, alarms) },
                onReloadAlarms = { store.load().alarms }
            )
        }
    }
}

@Composable
private fun LearvexaRootApp(
    initialState: AppState,
    onPersist: (AppState) -> Unit,
    onSyncAlarms: (List<AlarmItem>) -> Unit,
    onReloadAlarms: () -> List<AlarmItem>
) {
    var state by remember { mutableStateOf(initialState) }
    var activeTab by remember { mutableIntStateOf(0) }
    var activeTool by remember { mutableStateOf(ToolRoute.HUB) }
    var isFocusLocked by remember { mutableStateOf(false) }
    var pendingFocusLaunch by remember { mutableStateOf<PendingFocusLaunch?>(null) }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                val latestAlarms = onReloadAlarms()
                if (latestAlarms != state.alarms) {
                    state = state.copy(alarms = latestAlarms)
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    fun updateState(transform: (AppState) -> AppState) {
        val next = transform(state)
        state = next
        onPersist(next)
    }

    fun checkInToday() {
        val today = todayDateStr()
        val now = System.currentTimeMillis()
        updateState { cur ->
            val existing = cur.attendance.firstOrNull { it.dateStr == today }
            val nextAtt = if (existing == null) {
                cur.attendance + AttendanceRecord(dateStr = today, checkInMillis = now, checkOutMillis = null)
            } else {
                cur.attendance.map {
                    if (it.dateStr == today) it.copy(checkOutMillis = null) else it
                }
            }
            cur.copy(attendance = nextAtt)
        }
    }

    fun checkOutToday() {
        val today = todayDateStr()
        val now = System.currentTimeMillis()
        updateState { cur ->
            cur.copy(
                attendance = cur.attendance.map {
                    if (it.dateStr == today && it.checkOutMillis == null) it.copy(checkOutMillis = now)
                    else it
                }
            )
        }
    }

    fun launchFocus(subjectName: String, taskTitle: String, durationMinutes: Int) {
        pendingFocusLaunch = PendingFocusLaunch(
            subjectName = subjectName,
            taskTitle = taskTitle,
            durationMinutes = durationMinutes
        )
        activeTab = 1
    }

    BackHandler(enabled = activeTab == 4 && activeTool != ToolRoute.HUB && !isFocusLocked) {
        activeTool = ToolRoute.HUB
    }

    LearvexaTheme(darkTheme = state.darkMode) {
        val colors = MaterialTheme.colorScheme
        Scaffold(
            containerColor = colors.background,
            bottomBar = {
                if (!isFocusLocked) {
                    NavigationBar(containerColor = colors.surface) {
                        AppTabs.forEachIndexed { idx, tab ->
                            val selected = activeTab == idx
                            NavigationBarItem(
                                selected = selected,
                                onClick = {
                                    activeTab = idx
                                    if (idx == 4 && selected) {
                                        activeTool = ToolRoute.HUB
                                    }
                                },
                                icon = { Icon(tab.icon, contentDescription = tab.label) },
                                label = {
                                    Text(
                                        tab.label,
                                        fontSize = 11.sp,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
                                    )
                                },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = colors.primary,
                                    selectedTextColor = colors.primary,
                                    indicatorColor = colors.primary.copy(alpha = 0.14f),
                                    unselectedIconColor = colors.onSurfaceVariant,
                                    unselectedTextColor = colors.onSurfaceVariant
                                )
                            )
                        }
                    }
                }
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(if (isFocusLocked) PaddingValues(0.dp) else innerPadding)
            ) {
                when (activeTab) {
                    0 -> HomeScreen(
                        state = state,
                        onToggleTheme = { updateState { it.copy(darkMode = !it.darkMode) } },
                        onStartFocus = { activeTab = 1 },
                        onOpenPlan = { activeTab = 2 },
                        onOpenAlarm = { activeTab = 3 },
                        onCheckIn = { checkInToday() },
                        onCheckOut = { checkOutToday() }
                    )

                    1 -> FocusScreen(
                        state = state,
                        pendingLaunch = pendingFocusLaunch,
                        onClearPendingLaunch = { pendingFocusLaunch = null },
                        onLockStateChanged = { locked -> isFocusLocked = locked },
                        onSessionCompleted = { record ->
                            updateState { cur ->
                                cur.copy(focusSessions = cur.focusSessions + record)
                            }
                        },
                        onUpdateWallpaper = { wallpaperId, customPath ->
                            updateState { cur ->
                                cur.copy(
                                    focusWallpaperId = wallpaperId,
                                    focusCustomWallpaperPath = customPath
                                )
                            }
                        },
                        onUpdateBlockedApps = { enabled, packages ->
                            updateState { cur ->
                                cur.copy(
                                    appBlockerEnabled = enabled,
                                    blockedAppPackages = packages
                                )
                            }
                        }
                    )

                    2 -> StudyPlanScreen(
                        state = state,
                        onUpdatePlan = { plan ->
                            updateState { it.copy(activePlan = plan) }
                        },
                        onAddGlobalSubject = { sub ->
                            updateState { cur ->
                                if (cur.subjects.any { it.name.equals(sub.name, ignoreCase = true) }) cur
                                else cur.copy(subjects = cur.subjects + sub)
                            }
                        },
                        onStartFocusTask = { subjectName, taskTitle, durationMinutes ->
                            launchFocus(subjectName, taskTitle, durationMinutes)
                        }
                    )

                    3 -> AlarmScreen(
                        state = state,
                        onAlarmsChanged = { alarms ->
                            updateState { it.copy(alarms = alarms) }
                            onSyncAlarms(alarms)
                        }
                    )

                    4 -> when (activeTool) {
                        ToolRoute.HUB -> ToolsHubScreen(onOpenTool = { activeTool = it })

                        ToolRoute.LIBRARY -> AttendanceScreen(
                            state = state,
                            onCheckIn = { checkInToday() },
                            onCheckOut = { checkOutToday() },
                            onToggleTheme = { updateState { it.copy(darkMode = !it.darkMode) } },
                            onChangeDailyGoal = { mins ->
                                updateState { it.copy(dailyTargetMinutes = mins) }
                            },
                            onBack = { activeTool = ToolRoute.HUB }
                        )

                        ToolRoute.TIMETABLE -> TimetableScreen(
                            state = state,
                            onBack = { activeTool = ToolRoute.HUB },
                            onUpdateTimetable = { slots -> updateState { it.copy(timetable = slots) } },
                            onStartFocusTask = { s, t, m -> launchFocus(s, t, m) }
                        )

                        ToolRoute.CALC_SPEED -> CalcSpeedScreen(
                            state = state,
                            onBack = { activeTool = ToolRoute.HUB },
                            onSaveDrill = { rec ->
                                updateState { cur -> cur.copy(calcHistory = cur.calcHistory + rec) }
                            }
                        )

                        ToolRoute.CALCULATOR -> CalculatorScreen(
                            state = state,
                            onBack = { activeTool = ToolRoute.HUB },
                            onAddTapeEntry = { entry ->
                                updateState { cur -> cur.copy(calcTape = (cur.calcTape + entry).takeLast(30)) }
                            },
                            onClearTape = { updateState { it.copy(calcTape = emptyList()) } }
                        )

                        ToolRoute.EXAM_OMR -> ExamOmrScreen(
                            state = state,
                            onBack = { activeTool = ToolRoute.HUB },
                            onSaveExam = { rec ->
                                updateState { cur -> cur.copy(examHistory = cur.examHistory + rec) }
                            }
                        )

                        ToolRoute.ANALYTICS -> AnalyticsScreen(
                            state = state,
                            onBack = { activeTool = ToolRoute.HUB }
                        )

                        ToolRoute.VITAL_PRO -> VitalProScreen(
                            state = state,
                            onBack = { activeTool = ToolRoute.HUB },
                            onUpdateVitalLog = { log ->
                                updateState { cur ->
                                    val filtered = cur.vitalLogs.filterNot { it.dateStr == log.dateStr }
                                    cur.copy(vitalLogs = filtered + log)
                                }
                            }
                        )

                        ToolRoute.PDF_TOOLS -> PdfToolsScreen(onBack = { activeTool = ToolRoute.HUB })

                        ToolRoute.SCANNER -> ScannerScreen(onBack = { activeTool = ToolRoute.HUB })

                        ToolRoute.JOB_UTILITY -> JobUtilityScreen(onBack = { activeTool = ToolRoute.HUB })
                    }
                }
            }
        }
    }
}
