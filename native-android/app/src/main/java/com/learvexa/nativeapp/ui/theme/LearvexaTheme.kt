package com.learvexa.nativeapp.ui.theme

import android.app.Activity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

val EmeraldDark = Color(0xFF00D68F)
val EmeraldLight = Color(0xFF059669)
val BlueAccent = Color(0xFF3B82F6)
val AmberWarn = Color(0xFFF59E0B)
val DangerRed = Color(0xFFEF4444)

private val LearvexaDarkColors = darkColorScheme(
    primary = EmeraldDark,
    onPrimary = Color(0xFF050607),
    secondary = BlueAccent,
    onSecondary = Color.White,
    background = Color(0xFF06080B),
    onBackground = Color(0xFFF3F6FA),
    surface = Color(0xFF10151D),
    onSurface = Color(0xFFF3F6FA),
    surfaceVariant = Color(0xFF171E29),
    onSurfaceVariant = Color(0xFF8D99AA),
    outline = Color(0x24FFFFFF),
    error = DangerRed
)

private val LearvexaLightColors = lightColorScheme(
    primary = EmeraldLight,
    onPrimary = Color.White,
    secondary = Color(0xFF2563EB),
    onSecondary = Color.White,
    background = Color(0xFFF6F8FB),
    onBackground = Color(0xFF0B1220),
    surface = Color.White,
    onSurface = Color(0xFF0B1220),
    surfaceVariant = Color(0xFFEDF1F7),
    onSurfaceVariant = Color(0xFF4B586E),
    outline = Color(0x1F0F172A),
    error = Color(0xFFDC2626)
)

@Composable
fun LearvexaTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit
) {
    val colors = if (darkTheme) LearvexaDarkColors else LearvexaLightColors
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            @Suppress("DEPRECATION")
            window.statusBarColor = colors.background.toArgb()
            @Suppress("DEPRECATION")
            window.navigationBarColor = colors.surface.toArgb()
            val ctrl = WindowCompat.getInsetsController(window, view)
            ctrl.isAppearanceLightStatusBars = !darkTheme
            ctrl.isAppearanceLightNavigationBars = !darkTheme
        }
    }

    MaterialTheme(
        colorScheme = colors,
        content = content
    )
}
