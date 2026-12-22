package com.focusstudy.core.designsystem

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object FocusColors {
    val AmoledBlack = Color(0xFF050607)
    val SecondarySurface = Color(0xFF0D1012)
    val CardSurface = Color(0xFF121719)
    val ElevatedSurface = Color(0xFF171D20)
    val EmeraldPrimary = Color(0xFF00D68F)
    val ElectricBlue = Color(0xFF438BFF)
    val TextPrimary = Color(0xFFF5F7F7)
    val TextSecondary = Color(0xFF929B9B)
    val HairlineBorder = Color(0x14F5F7F7)
    val WarningAmber = Color(0xFFF59E0B)
    val AlertCrimson = Color(0xFFEF4444)
}

private val FocusDarkColorScheme = darkColorScheme(
    primary = FocusColors.EmeraldPrimary,
    onPrimary = FocusColors.AmoledBlack,
    secondary = FocusColors.ElectricBlue,
    onSecondary = FocusColors.TextPrimary,
    background = FocusColors.AmoledBlack,
    onBackground = FocusColors.TextPrimary,
    surface = FocusColors.CardSurface,
    onSurface = FocusColors.TextPrimary,
    surfaceVariant = FocusColors.SecondarySurface,
    onSurfaceVariant = FocusColors.TextSecondary,
    outline = FocusColors.HairlineBorder,
    error = FocusColors.AlertCrimson
)

val FocusTypography = Typography(
    displayLarge = TextStyle(
        fontSize = 44.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.5).sp,
        color = FocusColors.TextPrimary
    ),
    headlineMedium = TextStyle(
        fontSize = 24.sp,
        fontWeight = FontWeight.SemiBold,
        color = FocusColors.TextPrimary
    ),
    titleMedium = TextStyle(
        fontSize = 16.sp,
        fontWeight = FontWeight.SemiBold,
        color = FocusColors.TextPrimary
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        fontWeight = FontWeight.Normal,
        color = FocusColors.TextSecondary
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        color = FocusColors.TextSecondary
    )
)

@Composable
fun FocusStudyTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = FocusDarkColorScheme,
        typography = FocusTypography,
        content = content
    )
}
