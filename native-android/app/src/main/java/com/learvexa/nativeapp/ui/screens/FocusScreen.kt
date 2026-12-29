package com.learvexa.nativeapp.ui.screens

import android.app.Activity
import android.content.res.Configuration
import android.os.SystemClock
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddPhotoAlternate
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DoNotDisturbOn
import androidx.compose.material.icons.filled.HideImage
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.FocusMode
import com.learvexa.nativeapp.data.FocusSessionRecord
import com.learvexa.nativeapp.data.PopularBlockableApps
import com.learvexa.nativeapp.data.formatDurationSeconds
import com.learvexa.nativeapp.data.formatMinutesCompact
import com.learvexa.nativeapp.data.todayDateStr
import com.learvexa.nativeapp.nativeos.AlarmScheduler
import com.learvexa.nativeapp.nativeos.AppBlockerManager
import com.learvexa.nativeapp.nativeos.CUSTOM_WALLPAPER_ID
import com.learvexa.nativeapp.nativeos.DEFAULT_WALLPAPER_ID
import com.learvexa.nativeapp.nativeos.NO_WALLPAPER_ID
import com.learvexa.nativeapp.nativeos.FocusLockController
import com.learvexa.nativeapp.nativeos.FocusWallpaperManager
import com.learvexa.nativeapp.nativeos.FocusWallpaperPreset
import com.learvexa.nativeapp.ui.theme.AmberWarn
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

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
    onSessionCompleted: (FocusSessionRecord) -> Unit,
    onUpdateWallpaper: (String, String?) -> Unit,
    onUpdateBlockedApps: (Boolean, Set<String>) -> Unit
) {
    val context = LocalContext.current
    val activity = context as? Activity
    val colors = MaterialTheme.colorScheme
    val scope = rememberCoroutineScope()

    var activeTab by remember { mutableIntStateOf(0) } // 0 = Focus, 1 = History
    var mode by remember { mutableStateOf(FocusMode.STRICT) }
    var selectedSubject by remember { mutableStateOf(state.subjects.firstOrNull()?.name ?: "Maths") }
    var taskTitle by remember { mutableStateOf("") }
    var durationMinutes by remember { mutableIntStateOf(45) }

    var isLocked by remember { mutableStateOf(false) }
    var isPaused by remember { mutableStateOf(false) }
    var totalSeconds by remember { mutableIntStateOf(durationMinutes * 60) }
    var remainingSeconds by remember { mutableIntStateOf(durationMinutes * 60) }
    var sessionEndElapsedMs by remember { mutableLongStateOf(0L) }
    var showEndConfirmDialog by remember { mutableStateOf(false) }
    var dndGranted by remember { mutableStateOf(FocusLockController.isDndGranted(context)) }
    var usageGranted by remember { mutableStateOf(AppBlockerManager.hasUsageAccess(context)) }
    var overlayGranted by remember { mutableStateOf(AppBlockerManager.hasOverlayPermission(context)) }
    var ignoringBattery by remember { mutableStateOf(AlarmScheduler.isIgnoringBatteryOptimizations(context)) }
    var showAppPickerDialog by remember { mutableStateOf(false) }

    // Post-session completion card with 5-second auto-skip
    var showCompleteBanner by remember { mutableStateOf(false) }
    var autoSkipSeconds by remember { mutableIntStateOf(5) }
    var lastCompletedTitle by remember { mutableStateOf("") }

    // Wallpaper state: keep previous decoded ImageBitmap on screen until next finishes decoding (zero flash)
    var displayWallpaper by remember {
        mutableStateOf<ImageBitmap?>(
            FocusWallpaperManager.getCachedFullSync(
                state.focusWallpaperId,
                state.focusCustomWallpaperPath
            )
        )
    }
    var customThumb by remember {
        mutableStateOf<ImageBitmap?>(
            state.focusCustomWallpaperPath?.let { path ->
                FocusWallpaperManager.getCachedThumbSync(
                    FocusWallpaperManager.cacheKeyFor(CUSTOM_WALLPAPER_ID, path)
                )
            }
        )
    }
    var isUploadingWallpaper by remember { mutableStateOf(false) }
    var wallpaperError by remember { mutableStateOf<String?>(null) }

    // Preload active full-res wallpaper whenever selection changes (never re-decodes on orientation change)
    LaunchedEffect(state.focusWallpaperId, state.focusCustomWallpaperPath) {
        if (state.focusWallpaperId == NO_WALLPAPER_ID) {
            displayWallpaper = null
            return@LaunchedEffect
        }
        val loaded = FocusWallpaperManager.loadFullWallpaper(
            context = context,
            wallpaperId = state.focusWallpaperId,
            customPath = state.focusCustomWallpaperPath
        )
        if (loaded != null) {
            displayWallpaper = loaded
        }
    }

    // Load custom wallpaper thumbnail cleanly when present
    LaunchedEffect(state.focusCustomWallpaperPath) {
        customThumb = FocusWallpaperManager.loadCustomThumbnail(state.focusCustomWallpaperPath)
    }

    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        wallpaperError = null
        isUploadingWallpaper = true
        scope.launch {
            val savedPath = FocusWallpaperManager.saveCustomWallpaper(context, uri)
            isUploadingWallpaper = false
            if (savedPath != null) {
                val newKey = FocusWallpaperManager.cacheKeyFor(CUSTOM_WALLPAPER_ID, savedPath)
                FocusWallpaperManager.getCachedFullSync(CUSTOM_WALLPAPER_ID, savedPath)?.let {
                    displayWallpaper = it
                }
                FocusWallpaperManager.getCachedThumbSync(newKey)?.let {
                    customThumb = it
                }
                onUpdateWallpaper(CUSTOM_WALLPAPER_ID, savedPath)
            } else {
                wallpaperError = "Could not load selected image."
            }
        }
    }

    fun startSession(subj: String, title: String, mins: Int, selectedMode: FocusMode) {
        val clamped = mins.coerceIn(5, 240)
        selectedSubject = subj
        taskTitle = title
        durationMinutes = clamped
        mode = selectedMode
        totalSeconds = clamped * 60
        remainingSeconds = clamped * 60
        sessionEndElapsedMs = SystemClock.elapsedRealtime() + totalSeconds * 1000L
        isPaused = false
        showEndConfirmDialog = false
        showCompleteBanner = false
        isLocked = true
        onLockStateChanged(true)
        activity?.let { FocusLockController.enterFocusLock(it, selectedMode) }
        if (selectedMode == FocusMode.FLEXIBLE &&
            state.appBlockerEnabled &&
            state.blockedAppPackages.isNotEmpty() &&
            AppBlockerManager.canBlockApps(context)
        ) {
            AppBlockerManager.start(
                context = context,
                blockedPackages = state.blockedAppPackages,
                endElapsedMs = sessionEndElapsedMs,
                subjectLabel = taskTitle.ifBlank { selectedSubject }
            )
        }
    }

    fun togglePause() {
        if (mode != FocusMode.FLEXIBLE || !isLocked) return
        if (!isPaused) {
            val leftMs = (sessionEndElapsedMs - SystemClock.elapsedRealtime()).coerceAtLeast(0L)
            remainingSeconds = ((leftMs + 999L) / 1000L).toInt()
            isPaused = true
            AppBlockerManager.setPaused(context, paused = true)
        } else {
            val newEnd = SystemClock.elapsedRealtime() + remainingSeconds * 1000L
            sessionEndElapsedMs = newEnd
            isPaused = false
            AppBlockerManager.setPaused(context, paused = false, newEndElapsedMs = newEnd)
        }
    }

    fun stopSession(completed: Boolean) {
        isLocked = false
        isPaused = false
        showEndConfirmDialog = false
        sessionEndElapsedMs = 0L
        onLockStateChanged(false)
        AppBlockerManager.stop(context)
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

    // Monotonic elapsed-realtime countdown (zero drift across calls, lock screen, or rotation)
    LaunchedEffect(isLocked, isPaused, sessionEndElapsedMs) {
        if (!isLocked || isPaused || sessionEndElapsedMs <= 0L) return@LaunchedEffect
        while (isLocked && !isPaused) {
            val leftMs = (sessionEndElapsedMs - SystemClock.elapsedRealtime()).coerceAtLeast(0L)
            val leftSecs = ((leftMs + 999L) / 1000L).toInt()
            if (leftSecs != remainingSeconds) {
                remainingSeconds = leftSecs
            }
            if (leftMs <= 0L) {
                stopSession(completed = true)
                break
            }
            delay(400L)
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
    DisposableEffect(lifecycleOwner, isLocked, isPaused, mode, sessionEndElapsedMs) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                dndGranted = FocusLockController.isDndGranted(context)
                usageGranted = AppBlockerManager.hasUsageAccess(context)
                overlayGranted = AppBlockerManager.hasOverlayPermission(context)
                ignoringBattery = AlarmScheduler.isIgnoringBatteryOptimizations(context)
                if (isLocked) {
                    activity?.let { FocusLockController.reapplyImmersiveBars(it, mode) }
                    if (!isPaused && sessionEndElapsedMs > 0L) {
                        val leftMs = (sessionEndElapsedMs - SystemClock.elapsedRealtime()).coerceAtLeast(0L)
                        remainingSeconds = ((leftMs + 999L) / 1000L).toInt()
                        if (leftMs <= 0L) {
                            stopSession(completed = true)
                        }
                    }
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    BackHandler(enabled = isLocked) {
        // Keep Focus Lock active until user explicitly confirms End Session
    }

    DisposableEffect(Unit) {
        onDispose {
            if (isLocked) {
                onLockStateChanged(false)
                AppBlockerManager.stop(context)
                activity?.let { FocusLockController.exitFocusLock(it) }
            }
        }
    }

    // Active Full-Screen Native Focus Lock View with instant Portrait/Landscape layout & cached WebP wallpaper
    if (isLocked) {
        val progress = if (totalSeconds > 0) {
            1f - (remainingSeconds.toFloat() / totalSeconds.toFloat())
        } else 0f
        val configuration = LocalConfiguration.current
        val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        LaunchedEffect(isLandscape, isLocked, mode) {
            if (isLocked && mode != FocusMode.FLEXIBLE) {
                activity?.let { FocusLockController.reapplyImmersiveBars(it, mode) }
            }
        }
        val preset = remember(state.focusWallpaperId) {
            FocusWallpaperManager.findPreset(state.focusWallpaperId)
        }
        val biasY = if (state.focusWallpaperId == CUSTOM_WALLPAPER_ID) {
            if (isLandscape) -0.10f else 0f
        } else {
            if (isLandscape) preset.landscapeBiasY else preset.portraitBiasY
        }

        FocusLockActiveView(
            mode = mode,
            subjectName = selectedSubject,
            taskTitle = taskTitle,
            remainingSeconds = remainingSeconds,
            progress = progress,
            isPaused = isPaused,
            wallpaper = displayWallpaper,
            wallpaperBiasY = biasY,
            isLandscape = isLandscape,
            onTogglePause = { togglePause() },
            onRequestEndSession = {
                if (mode == FocusMode.FLEXIBLE) {
                    stopSession(completed = false)
                } else {
                    showEndConfirmDialog = true
                }
            }
        )

        if (showEndConfirmDialog) {
            AlertDialog(
                onDismissRequest = { showEndConfirmDialog = false },
                title = { Text("End Focus Session?", fontWeight = FontWeight.Bold) },
                text = {
                    Text("You still have ${formatDurationSeconds(remainingSeconds.toLong())} left in this ${mode.label} session.")
                },
                confirmButton = {
                    Button(
                        onClick = { stopSession(completed = false) },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.error,
                            contentColor = MaterialTheme.colorScheme.onError
                        )
                    ) {
                        Text("End Early", fontWeight = FontWeight.Bold)
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showEndConfirmDialog = false }) {
                        Text("Keep Focusing")
                    }
                }
            )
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
                        listOf(15, 25, 45, 60, 90, 120).forEach { mins ->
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

                // Flexible Mode: Selected Distracting Apps Blocker
                if (mode == FocusMode.FLEXIBLE) {
                    FlexibleAppBlockerCard(
                        enabled = state.appBlockerEnabled,
                        blockedPackages = state.blockedAppPackages,
                        usageGranted = usageGranted,
                        overlayGranted = overlayGranted,
                        ignoringBattery = ignoringBattery,
                        onToggleEnabled = { checked ->
                            onUpdateBlockedApps(checked, state.blockedAppPackages)
                        },
                        onTogglePackage = { pkg ->
                            val next = if (pkg in state.blockedAppPackages) {
                                state.blockedAppPackages - pkg
                            } else {
                                state.blockedAppPackages + pkg
                            }
                            onUpdateBlockedApps(state.appBlockerEnabled, next)
                        },
                        onOpenUsageSettings = { AppBlockerManager.openUsageAccessSettings(context) },
                        onOpenOverlaySettings = { AppBlockerManager.openOverlaySettings(context) },
                        onOpenBatterySettings = { AlarmScheduler.openBatteryOptimizationSettings(context) },
                        onOpenMoreApps = { showAppPickerDialog = true }
                    )
                }

                // Focus Wallpaper Gallery & Custom Upload
                FocusWallpaperSection(
                    selectedId = state.focusWallpaperId,
                    customPath = state.focusCustomWallpaperPath,
                    customThumb = customThumb,
                    isUploading = isUploadingWallpaper,
                    errorText = wallpaperError,
                    onSelectPreset = { preset ->
                        wallpaperError = null
                        FocusWallpaperManager.getCachedFullSync(preset.id, null)?.let {
                            displayWallpaper = it
                        }
                        onUpdateWallpaper(preset.id, state.focusCustomWallpaperPath)
                    },
                    onSelectNone = {
                        wallpaperError = null
                        displayWallpaper = null
                        onUpdateWallpaper(NO_WALLPAPER_ID, state.focusCustomWallpaperPath)
                    },
                    onSelectCustom = {
                        wallpaperError = null
                        if (!state.focusCustomWallpaperPath.isNullOrBlank()) {
                            onUpdateWallpaper(CUSTOM_WALLPAPER_ID, state.focusCustomWallpaperPath)
                        }
                    },
                    onUploadCustom = {
                        wallpaperError = null
                        photoPickerLauncher.launch(
                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                        )
                    },
                    onRemoveCustom = {
                        wallpaperError = null
                        FocusWallpaperManager.clearCustomWallpaper(context, state.focusCustomWallpaperPath)
                        customThumb = null
                        val nextId = if (state.focusWallpaperId == CUSTOM_WALLPAPER_ID) {
                            DEFAULT_WALLPAPER_ID
                        } else {
                            state.focusWallpaperId
                        }
                        onUpdateWallpaper(nextId, null)
                    }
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

    if (showAppPickerDialog) {
        BlockedAppsPickerDialog(
            selectedPackages = state.blockedAppPackages,
            onDismiss = { showAppPickerDialog = false },
            onSave = { updated ->
                onUpdateBlockedApps(state.appBlockerEnabled, updated)
                showAppPickerDialog = false
            }
        )
    }
}

@Composable
private fun FocusLockActiveView(
    mode: FocusMode,
    subjectName: String,
    taskTitle: String,
    remainingSeconds: Int,
    progress: Float,
    isPaused: Boolean,
    wallpaper: ImageBitmap?,
    wallpaperBiasY: Float,
    isLandscape: Boolean,
    onTogglePause: () -> Unit,
    onRequestEndSession: () -> Unit
) {
    var hideBgImage by remember { mutableStateOf(false) }
    var hideUiForWallpaper by remember { mutableStateOf(false) }
    val showWallpaper = wallpaper != null && !hideBgImage

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF06080B))
            .clickable(enabled = hideUiForWallpaper) { hideUiForWallpaper = false }
    ) {
        // Cached WebP/custom wallpaper: zero re-decode & zero stretch on Portrait <-> Landscape rotation
        if (showWallpaper && wallpaper != null) {
            Image(
                bitmap = wallpaper,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                alignment = BiasAlignment(0f, wallpaperBiasY),
                modifier = Modifier.fillMaxSize()
            )
        }

        // Balanced readability scrim so controls stay crisp over both light and dark wallpapers
        if (!hideUiForWallpaper) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(
                                Color(0xAA06080B),
                                Color(0x7806080B),
                                Color(0xB806080B)
                            )
                        )
                    )
            )
        }

        // Quick top-right buttons to hide background image or hide timer UI for full wallpaper view
        if (wallpaper != null && !hideUiForWallpaper) {
            Row(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .safeDrawingPadding()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    onClick = {
                        hideBgImage = !hideBgImage
                        if (hideBgImage) hideUiForWallpaper = false
                    },
                    shape = CircleShape,
                    color = if (hideBgImage) Color(0x9900D68F) else Color(0x7306080B),
                    border = BorderStroke(1.dp, if (hideBgImage) Color(0xFF00D68F) else Color(0x38FFFFFF)),
                    modifier = Modifier.size(40.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (hideBgImage) Icons.Default.Image else Icons.Default.HideImage,
                            contentDescription = if (hideBgImage) "Show wallpaper" else "Hide wallpaper",
                            tint = if (hideBgImage) Color(0xFF06080B) else Color(0xFFF3F6FA),
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
                if (!hideBgImage) {
                    Surface(
                        onClick = { hideUiForWallpaper = true },
                        shape = CircleShape,
                        color = Color(0x7306080B),
                        border = BorderStroke(1.dp, Color(0x38FFFFFF)),
                        modifier = Modifier.size(40.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Default.VisibilityOff,
                                contentDescription = "Hide timer controls",
                                tint = Color(0xFFF3F6FA),
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }
        }

        if (hideUiForWallpaper) {
            Surface(
                onClick = { hideUiForWallpaper = false },
                shape = RoundedCornerShape(99.dp),
                color = Color(0x8A06080B),
                border = BorderStroke(1.dp, Color(0x38FFFFFF)),
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .safeDrawingPadding()
                    .padding(bottom = 22.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Visibility,
                        contentDescription = "Show timer",
                        tint = Color(0xFF00D68F),
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = "Tap anywhere to show timer",
                        color = Color(0xFFF3F6FA),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }

        if (!hideUiForWallpaper && isLandscape) {
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxSize()
                    .safeDrawingPadding()
                    .padding(horizontal = 28.dp, vertical = 18.dp)
            ) {
                val ringSize = maxHeight
                    .coerceAtMost(maxWidth * 0.42f)
                    .coerceAtMost(220.dp)
                    .coerceAtLeast(148.dp)

                Row(
                    modifier = Modifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight(),
                        contentAlignment = Alignment.Center
                    ) {
                        FocusTimerRing(
                            ringSize = ringSize,
                            remainingSeconds = remainingSeconds,
                            progress = progress,
                            isPaused = isPaused
                        )
                    }

                    Spacer(Modifier.width(24.dp))

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .widthIn(max = 320.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = "${mode.label.uppercase()} LOCK",
                            color = Color(0xFF00D68F),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 2.sp
                        )
                        Text(
                            text = subjectName,
                            color = Color(0xFFF3F6FA),
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            textAlign = TextAlign.Center
                        )
                        if (taskTitle.isNotBlank()) {
                            Text(
                                text = taskTitle,
                                color = Color(0xFFC5D0DE),
                                fontSize = 14.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                textAlign = TextAlign.Center
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .widthIn(max = 300.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            if (mode == FocusMode.FLEXIBLE) {
                                Button(
                                    onClick = onTogglePause,
                                    shape = RoundedCornerShape(14.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Color(0xFF00D68F),
                                        contentColor = Color(0xFF06080B)
                                    ),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp)
                                ) {
                                    Icon(
                                        if (isPaused) Icons.Default.PlayArrow else Icons.Default.Pause,
                                        contentDescription = null
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    Text(if (isPaused) "Resume" else "Pause", fontWeight = FontWeight.Bold)
                                }
                            }
                            OutlinedButton(
                                onClick = onRequestEndSession,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, Color(0x4DFFFFFF)),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                            ) {
                                Icon(Icons.Default.Stop, contentDescription = null, tint = Color(0xFFF3F6FA))
                                Spacer(Modifier.width(6.dp))
                                Text("End", color = Color(0xFFF3F6FA), fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            }
        } else if (!hideUiForWallpaper) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .safeDrawingPadding()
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
                        text = subjectName,
                        color = Color(0xFFF3F6FA),
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center
                    )
                    if (taskTitle.isNotBlank()) {
                        Text(
                            text = taskTitle,
                            color = Color(0xFFC5D0DE),
                            fontSize = 14.sp,
                            textAlign = TextAlign.Center,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                FocusTimerRing(
                    ringSize = 250.dp,
                    remainingSeconds = remainingSeconds,
                    progress = progress,
                    isPaused = isPaused
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (mode == FocusMode.FLEXIBLE) {
                        Button(
                            onClick = onTogglePause,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF00D68F),
                                contentColor = Color(0xFF06080B)
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .height(50.dp)
                        ) {
                            Icon(
                                if (isPaused) Icons.Default.PlayArrow else Icons.Default.Pause,
                                contentDescription = null
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(if (isPaused) "Resume" else "Pause", fontWeight = FontWeight.Bold)
                        }
                    }
                    OutlinedButton(
                        onClick = onRequestEndSession,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, Color(0x4DFFFFFF)),
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                    ) {
                        Icon(Icons.Default.Stop, contentDescription = null, tint = Color(0xFFF3F6FA))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            if (mode == FocusMode.FLEXIBLE) "End" else "End Session",
                            color = Color(0xFFF3F6FA),
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun FocusTimerRing(
    ringSize: Dp,
    remainingSeconds: Int,
    progress: Float,
    isPaused: Boolean
) {
    val timeFontSize = if (ringSize < 190.dp) 28.sp else 38.sp
    Box(
        modifier = Modifier.size(ringSize),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val strokePx = if (ringSize < 190.dp) 18f else 24f
            drawArc(
                color = Color(0x55171E29),
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                style = Stroke(width = strokePx, cap = StrokeCap.Round)
            )
            drawArc(
                color = if (isPaused) Color(0xFFF59E0B) else Color(0xFF00D68F),
                startAngle = -90f,
                sweepAngle = 360f * progress.coerceIn(0f, 1f),
                useCenter = false,
                style = Stroke(width = strokePx, cap = StrokeCap.Round)
            )
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = formatDurationSeconds(remainingSeconds.toLong()),
                color = Color(0xFFF3F6FA),
                fontSize = timeFontSize,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = if (isPaused) "Paused" else "Stay locked in",
                color = if (isPaused) Color(0xFFF59E0B) else Color(0xFFC5D0DE),
                fontSize = 12.sp
            )
        }
    }
}

@Composable
private fun FocusWallpaperSection(
    selectedId: String,
    customPath: String?,
    customThumb: ImageBitmap?,
    isUploading: Boolean,
    errorText: String?,
    onSelectPreset: (FocusWallpaperPreset) -> Unit,
    onSelectNone: () -> Unit,
    onSelectCustom: () -> Unit,
    onUploadCustom: () -> Unit,
    onRemoveCustom: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val hasCustom = !customPath.isNullOrBlank() && customThumb != null

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                "Focus Wallpaper",
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp,
                color = colors.onBackground
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (hasCustom) {
                    TextButton(onClick = onRemoveCustom) {
                        Icon(
                            Icons.Default.Delete,
                            contentDescription = "Remove custom wallpaper",
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.width(4.dp))
                        Text("Remove", fontSize = 12.sp)
                    }
                }
                TextButton(
                    onClick = onUploadCustom,
                    enabled = !isUploading
                ) {
                    if (isUploading) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(14.dp),
                            strokeWidth = 2.dp
                        )
                    } else {
                        Icon(
                            Icons.Default.AddPhotoAlternate,
                            contentDescription = "Upload photo",
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    Spacer(Modifier.width(4.dp))
                    Text(if (hasCustom) "Change Photo" else "Upload Photo", fontSize = 12.sp)
                }
            }
        }

        if (!errorText.isNullOrBlank()) {
            Text(
                text = errorText,
                color = MaterialTheme.colorScheme.error,
                fontSize = 11.sp
            )
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Hide / No Image option (pure matte dark background)
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier
                    .width(86.dp)
                    .clickable(onClick = onSelectNone)
            ) {
                val noneSelected = selectedId == NO_WALLPAPER_ID
                Box(
                    modifier = Modifier
                        .size(width = 86.dp, height = 56.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color(0xFF0A0D12))
                        .border(
                            if (noneSelected) 2.dp else 1.dp,
                            if (noneSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline.copy(alpha = 0.6f),
                            RoundedCornerShape(10.dp)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.HideImage,
                        contentDescription = "Hide wallpaper",
                        tint = if (noneSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp)
                    )
                    if (noneSelected) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(4.dp)
                                .size(18.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.primary),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.Check,
                                contentDescription = "Selected",
                                tint = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(12.dp)
                            )
                        }
                    }
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Hide / None",
                    fontSize = 11.sp,
                    color = if (noneSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = if (noneSelected) FontWeight.SemiBold else FontWeight.Normal,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            if (hasCustom && customThumb != null) {
                WallpaperTile(
                    label = "Custom",
                    bitmap = customThumb,
                    selected = selectedId == CUSTOM_WALLPAPER_ID,
                    onClick = onSelectCustom
                )
            }

            FocusWallpaperManager.Presets.forEach { preset ->
                PresetWallpaperTile(
                    preset = preset,
                    selected = selectedId == preset.id,
                    onClick = { onSelectPreset(preset) }
                )
            }
        }
    }
}

@Composable
private fun PresetWallpaperTile(
    preset: FocusWallpaperPreset,
    selected: Boolean,
    onClick: () -> Unit
) {
    val context = LocalContext.current
    var thumb by remember(preset.id) {
        mutableStateOf(FocusWallpaperManager.getCachedThumbSync("preset:${preset.id}"))
    }
    LaunchedEffect(preset.id) {
        if (thumb == null) {
            thumb = FocusWallpaperManager.loadPresetThumbnail(context, preset)
        }
    }
    WallpaperTile(
        label = preset.label,
        bitmap = thumb,
        selected = selected,
        onClick = onClick
    )
}

@Composable
private fun WallpaperTile(
    label: String,
    bitmap: ImageBitmap?,
    selected: Boolean,
    onClick: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val borderColor = if (selected) colors.primary else colors.outline.copy(alpha = 0.6f)
    val borderWidth = if (selected) 2.dp else 1.dp

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .width(86.dp)
            .clickable(onClick = onClick)
    ) {
        Box(
            modifier = Modifier
                .size(width = 86.dp, height = 56.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(Color(0xFF141920))
                .border(borderWidth, borderColor, RoundedCornerShape(10.dp))
        ) {
            if (bitmap != null) {
                Image(
                    bitmap = bitmap,
                    contentDescription = label,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
            }
            if (selected) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(4.dp)
                        .size(18.dp)
                        .clip(CircleShape)
                        .background(colors.primary),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Default.Check,
                        contentDescription = "Selected",
                        tint = colors.onPrimary,
                        modifier = Modifier.size(12.dp)
                    )
                }
            }
        }
        Spacer(Modifier.height(4.dp))
        Text(
            text = label,
            fontSize = 11.sp,
            color = if (selected) colors.primary else colors.onSurfaceVariant,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun FlexibleAppBlockerCard(
    enabled: Boolean,
    blockedPackages: Set<String>,
    usageGranted: Boolean,
    overlayGranted: Boolean,
    ignoringBattery: Boolean,
    onToggleEnabled: (Boolean) -> Unit,
    onTogglePackage: (String) -> Unit,
    onOpenUsageSettings: () -> Unit,
    onOpenOverlaySettings: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onOpenMoreApps: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val quickApps = remember { PopularBlockableApps.take(8) }

    Surface(
        color = colors.surface,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(
            1.dp,
            if (enabled && blockedPackages.isNotEmpty()) colors.primary.copy(alpha = 0.4f) else colors.outline
        ),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        Icons.Default.Block,
                        contentDescription = null,
                        tint = if (enabled) colors.primary else colors.onSurfaceVariant,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text(
                            "Block Distracting Apps",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp,
                            color = colors.onSurface
                        )
                        Text(
                            if (blockedPackages.isEmpty()) "No apps selected"
                            else "${blockedPackages.size} selected · Notes & PDFs stay open",
                            fontSize = 11.sp,
                            color = colors.onSurfaceVariant
                        )
                    }
                }
                Switch(checked = enabled, onCheckedChange = onToggleEnabled)
            }

            if (enabled) {
                if (!usageGranted) {
                    Surface(
                        color = AmberWarn.copy(alpha = 0.12f),
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                "Usage Access needed to detect blocked apps.",
                                fontSize = 11.sp,
                                color = colors.onSurface,
                                modifier = Modifier.weight(1f)
                            )
                            TextButton(onClick = onOpenUsageSettings) {
                                Text("Enable", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                }

                if (!overlayGranted) {
                    Surface(
                        color = AmberWarn.copy(alpha = 0.12f),
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                "Display over apps needed for block screen.",
                                fontSize = 11.sp,
                                color = colors.onSurface,
                                modifier = Modifier.weight(1f)
                            )
                            TextButton(onClick = onOpenOverlaySettings) {
                                Text("Allow", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                }

                if (!ignoringBattery) {
                    Surface(
                        color = AmberWarn.copy(alpha = 0.12f),
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                "Turn off Battery Optimization so blocker stays active.",
                                fontSize = 11.sp,
                                color = colors.onSurface,
                                modifier = Modifier.weight(1f)
                            )
                            TextButton(onClick = onOpenBatterySettings) {
                                Text("Fix", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    quickApps.forEach { app ->
                        FilterChip(
                            selected = app.packageName in blockedPackages,
                            onClick = { onTogglePackage(app.packageName) },
                            label = { Text(app.label, fontSize = 12.sp) }
                        )
                    }
                }

                OutlinedButton(
                    onClick = onOpenMoreApps,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.Apps, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Select More Apps (${blockedPackages.size} blocked)", fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun BlockedAppsPickerDialog(
    selectedPackages: Set<String>,
    onDismiss: () -> Unit,
    onSave: (Set<String>) -> Unit
) {
    val context = LocalContext.current
    val allApps = remember { AppBlockerManager.loadSelectableApps(context) }
    var search by remember { mutableStateOf("") }
    var draft by remember { mutableStateOf(selectedPackages) }

    val filtered = remember(allApps, search) {
        val q = search.trim()
        if (q.isEmpty()) allApps
        else allApps.filter {
            it.label.contains(q, ignoreCase = true) ||
                it.packageName.contains(q, ignoreCase = true) ||
                it.category.contains(q, ignoreCase = true)
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Blocked Apps (${draft.size})", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search Instagram, games…") },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 320.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    if (filtered.isEmpty()) {
                        Text(
                            "No matching apps found.",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(vertical = 12.dp)
                        )
                    } else {
                        filtered.forEach { app ->
                            val checked = app.packageName in draft
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        draft = if (checked) draft - app.packageName
                                        else draft + app.packageName
                                    }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Checkbox(
                                    checked = checked,
                                    onCheckedChange = {
                                        draft = if (it) draft + app.packageName
                                        else draft - app.packageName
                                    }
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        app.label,
                                        fontWeight = FontWeight.Medium,
                                        fontSize = 13.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        app.category,
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(draft) },
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary
                )
            ) {
                Text("Save", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
