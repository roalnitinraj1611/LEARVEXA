package com.focusstudy.feature.analytics

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.focusstudy.core.database.AnalyticsRecordEntity
import com.focusstudy.core.designsystem.FocusColors

@Composable
fun AnalyticsScreen(records: List<AnalyticsRecordEntity>) {
    val totalMinutes = records.sumOf { it.studyMinutes }
    val completedSessions = records.sumOf { it.completedSessions }
    val pagesRead = records.sumOf { it.pdfPagesRead }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Study Analytics", style = MaterialTheme.typography.headlineMedium)
        if (records.isEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    "No study activity recorded yet. Real metrics populate automatically as you complete Focus sessions and PDF reading.",
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(16.dp)
                )
            }
        } else {
            Card(
                colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Total Recorded Study: ${totalMinutes / 60}h ${totalMinutes % 60}m", style = MaterialTheme.typography.titleMedium, color = FocusColors.EmeraldPrimary)
                    Text("Completed Sessions: $completedSessions", style = MaterialTheme.typography.bodyMedium)
                    Text("PDF Pages Read: $pagesRead", style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}
