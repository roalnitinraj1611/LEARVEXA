package com.focusstudy.feature.timetable

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.focusstudy.core.database.TimetableEntryEntity
import com.focusstudy.core.designsystem.FocusColors

@Composable
fun TimetableScreen(entries: List<TimetableEntryEntity>) {
    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Study Timetable", style = MaterialTheme.typography.headlineMedium)
        if (entries.isEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "No timetable sessions yet. Add your daily or weekly study schedule.",
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(16.dp)
                )
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(entries, key = { it.id }) { item ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                        border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Text("${item.dayOfWeek} · ${item.startTime} - ${item.endTime}", style = MaterialTheme.typography.labelMedium, color = FocusColors.EmeraldPrimary)
                            Text(item.title, style = MaterialTheme.typography.titleMedium)
                            Text("Target: ${item.studyTarget}", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }
    }
}
