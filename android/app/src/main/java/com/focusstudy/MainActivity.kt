package com.focusstudy

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Calculate
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.LockClock
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.focusstudy.core.common.AppSettingsSnapshot
import com.focusstudy.core.designsystem.FocusColors
import com.focusstudy.core.designsystem.FocusStudyTheme
import com.focusstudy.feature.alarm.SmartAlarmScreen
import com.focusstudy.feature.analytics.AnalyticsScreen
import com.focusstudy.feature.attendance.LibraryAttendanceScreen
import com.focusstudy.feature.calculator.CalculatorScreen
import com.focusstudy.feature.dashboard.DashboardScreen
import com.focusstudy.feature.dashboard.DashboardUiState
import com.focusstudy.feature.focus.FocusLockScreen
import com.focusstudy.feature.focus.KioskDevicePolicyManager
import com.focusstudy.feature.jobutility.JobUtilityHubScreen
import com.focusstudy.feature.pdf.PdfLibraryScreen
import com.focusstudy.feature.settings.SettingsScreen
import com.focusstudy.feature.timetable.TimetableScreen
import dagger.hilt.android.AndroidEntryPoint

enum class FocusDestination(val route: String, val label: String) {
    Dashboard("dashboard", "Home"),
    FocusLock("focus", "Focus"),
    Attendance("attendance", "Library"),
    Calculator("calculator", "Calc"),
    PdfLibrary("pdf", "PDFs"),
    Timetable("timetable", "Timetable"),
    SmartAlarm("alarm", "Alarm"),
    Analytics("analytics", "Analytics"),
    JobUtility("jobutility", "Job Hub"),
    Settings("settings", "Settings")
}

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            FocusStudyTheme {
                FocusStudyAppShell()
            }
        }
    }
}

@Composable
fun FocusStudyAppShell() {
    val navController = rememberNavController()
    val context = LocalContext.current
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route

    val bottomItems = listOf(
        FocusDestination.Dashboard to Icons.Rounded.Dashboard,
        FocusDestination.FocusLock to Icons.Rounded.LockClock,
        FocusDestination.Attendance to Icons.Rounded.CalendarMonth,
        FocusDestination.Calculator to Icons.Rounded.Calculate,
        FocusDestination.PdfLibrary to Icons.Rounded.PictureAsPdf
    )

    Scaffold(
        containerColor = FocusColors.AmoledBlack,
        bottomBar = {
            NavigationBar(containerColor = FocusColors.SecondarySurface) {
                bottomItems.forEach { (dest, icon) ->
                    NavigationBarItem(
                        selected = currentRoute == dest.route,
                        onClick = {
                            navController.navigate(dest.route) {
                                popUpTo(FocusDestination.Dashboard.route) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(icon, contentDescription = dest.label) },
                        label = { Text(dest.label) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = FocusColors.EmeraldPrimary,
                            selectedTextColor = FocusColors.EmeraldPrimary,
                            unselectedIconColor = FocusColors.TextSecondary,
                            unselectedTextColor = FocusColors.TextSecondary,
                            indicatorColor = FocusColors.CardSurface
                        )
                    )
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = FocusDestination.Dashboard.route,
            modifier = Modifier.padding(innerPadding)
        ) {
            composable(FocusDestination.Dashboard.route) {
                DashboardScreen(
                    state = DashboardUiState(),
                    onOpenFocus = { navController.navigate(FocusDestination.FocusLock.route) },
                    onOpenCalculator = { navController.navigate(FocusDestination.Calculator.route) },
                    onOpenPdfLibrary = { navController.navigate(FocusDestination.PdfLibrary.route) },
                    onOpenJobUtility = { navController.navigate(FocusDestination.JobUtility.route) },
                    onOpenTimetable = { navController.navigate(FocusDestination.Timetable.route) },
                    onOpenAlarm = { navController.navigate(FocusDestination.SmartAlarm.route) },
                    onOpenAnalytics = { navController.navigate(FocusDestination.Analytics.route) },
                    onOpenSettings = { navController.navigate(FocusDestination.Settings.route) },
                    onCheckIn = { navController.navigate(FocusDestination.Attendance.route) },
                    onCheckOut = { navController.navigate(FocusDestination.Attendance.route) }
                )
            }
            composable(FocusDestination.FocusLock.route) {
                val compatibility = KioskDevicePolicyManager(context).inspectCompatibility()
                FocusLockScreen(
                    compatibility = compatibility,
                    onSaveCompletedSession = { _, _, _ -> }
                )
            }
            composable(FocusDestination.Attendance.route) {
                LibraryAttendanceScreen(
                    todayRecord = null,
                    allRecords = emptyList(),
                    currentStreak = 0,
                    longestStreak = 0,
                    liveElapsedFormatted = "00:00:00",
                    onCheckIn = {},
                    onCheckOut = {},
                    onExportCsv = {}
                )
            }
            composable(FocusDestination.Calculator.route) {
                CalculatorScreen(onSaveHistory = { _, _, _ -> })
            }
            composable(FocusDestination.PdfLibrary.route) {
                PdfLibraryScreen(
                    documents = emptyList(),
                    onImportPdfFromDevice = {},
                    onOpenDocument = {}
                )
            }
            composable(FocusDestination.Timetable.route) {
                TimetableScreen(entries = emptyList())
            }
            composable(FocusDestination.SmartAlarm.route) {
                SmartAlarmScreen(alarms = emptyList(), onToggleAlarm = { _, _ -> })
            }
            composable(FocusDestination.Analytics.route) {
                AnalyticsScreen(records = emptyList())
            }
            composable(FocusDestination.JobUtility.route) {
                JobUtilityHubScreen(
                    resumes = emptyList(),
                    presets = emptyList(),
                    documents = emptyList(),
                    checklist = emptyList(),
                    onOpenPdfReader = { navController.navigate(FocusDestination.PdfLibrary.route) },
                    onSaveResume = {},
                    onUpsertPreset = {},
                    onToggleChecklist = {},
                    onDeleteDocumentConfirmed = {}
                )
            }
            composable(FocusDestination.Settings.route) {
                SettingsScreen(
                    settings = AppSettingsSnapshot(),
                    onToggleNotifications = {},
                    onClearAllDataConfirmed = {}
                )
            }
        }
    }
}
