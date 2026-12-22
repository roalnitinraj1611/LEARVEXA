package com.focusstudy.feature.alarm

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.focusstudy.core.database.AlarmConfigurationEntity
import com.focusstudy.core.designsystem.FocusColors

@Composable
fun SmartAlarmScreen(
    alarms: List<AlarmConfigurationEntity>,
    onToggleAlarm: (AlarmConfigurationEntity, Boolean) -> Unit
) {
    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Smart Wake-Up Alarm", style = MaterialTheme.typography.headlineMedium)
        Text(
            "Exact AlarmManager scheduling with Math, Memory, and ML Kit QR verification.",
            style = MaterialTheme.typography.bodyMedium
        )
        if (alarms.isEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    "No alarms configured yet. Add a wake-up challenge alarm.",
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(16.dp)
                )
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(alarms, key = { it.id }) { alarm ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                        border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(16.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(alarm.time, style = MaterialTheme.typography.headlineMedium)
                                Text("${alarm.label} · ${alarm.difficulty}", style = MaterialTheme.typography.bodyMedium)
                            }
                            Switch(
                                checked = alarm.enabled,
                                onCheckedChange = { onToggleAlarm(alarm, it) }
                            )
                        }
                    }
                }
            }
        }
    }
}
