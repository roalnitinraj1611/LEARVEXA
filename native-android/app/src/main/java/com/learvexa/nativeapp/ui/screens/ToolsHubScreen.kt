package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.LocalLibrary
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Quiz
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Work
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

enum class ToolRoute {
    HUB,
    LIBRARY,
    TIMETABLE,
    CALC_SPEED,
    CALCULATOR,
    EXAM_OMR,
    ANALYTICS,
    VITAL_PRO,
    PDF_TOOLS,
    SCANNER,
    JOB_UTILITY
}

private data class ToolCardSpec(
    val route: ToolRoute,
    val title: String,
    val subtitle: String,
    val icon: ImageVector,
    val accentHex: Long
)

private val AllToolCards = listOf(
    ToolCardSpec(ToolRoute.LIBRARY, "Library & Settings", "Check-in, DND, Theme", Icons.Default.LocalLibrary, 0xFF00D68F),
    ToolCardSpec(ToolRoute.TIMETABLE, "Timetable", "Mon–Sun study slots", Icons.Default.Schedule, 0xFF3B82F6),
    ToolCardSpec(ToolRoute.CALC_SPEED, "Calc Speed", "Drills, tables, squares", Icons.Default.Speed, 0xFFF59E0B),
    ToolCardSpec(ToolRoute.CALCULATOR, "Calculator", "Scientific + history tape", Icons.Default.Calculate, 0xFF06B6D4),
    ToolCardSpec(ToolRoute.EXAM_OMR, "Exam / OMR", "Bubble sheet & scoring", Icons.Default.Quiz, 0xFFA855F7),
    ToolCardSpec(ToolRoute.ANALYTICS, "Analytics", "7-day chart & subjects", Icons.Default.BarChart, 0xFF10B981),
    ToolCardSpec(ToolRoute.VITAL_PRO, "Vital & Health", "Water, sleep, eye, BMI", Icons.Default.Favorite, 0xFFF43F5E),
    ToolCardSpec(ToolRoute.PDF_TOOLS, "PDF Studio", "Img→PDF, Merge, View", Icons.Default.PictureAsPdf, 0xFFEF4444),
    ToolCardSpec(ToolRoute.SCANNER, "Doc Scanner", "Camera, filters & PDF", Icons.Default.DocumentScanner, 0xFF6366F1),
    ToolCardSpec(ToolRoute.JOB_UTILITY, "Job Utility", "Photo KB, Age, CGPA", Icons.Default.Work, 0xFF14B8A6)
)

@Composable
fun ToolsHubScreen(
    onOpenTool: (ToolRoute) -> Unit
) {
    val colors = MaterialTheme.colorScheme

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column {
            Text(
                "All Native Tools",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = colors.onBackground
            )
            Text(
                "Complete A-to-Z offline LEARVEXA suite (Zero WebView)",
                fontSize = 12.sp,
                color = colors.onSurfaceVariant
            )
        }

        AllToolCards.chunked(2).forEach { pair ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                pair.forEach { card ->
                    val accent = Color(card.accentHex)
                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(1.dp, colors.outline),
                        onClick = { onOpenTool(card.route) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(40.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(accent.copy(alpha = 0.14f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(card.icon, contentDescription = card.title, tint = accent, modifier = Modifier.size(22.dp))
                            }
                            Column {
                                Text(
                                    card.title,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp,
                                    color = colors.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    card.subtitle,
                                    fontSize = 11.sp,
                                    color = colors.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        Spacer(Modifier.height(10.dp))
    }
}
