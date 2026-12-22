package com.focusstudy.feature.focus

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.focusstudy.core.designsystem.FocusColors
import kotlinx.coroutines.delay

@Composable
fun FocusLockScreen(
    compatibility: KioskCompatibilityState,
    onSaveCompletedSession: (plannedMinutes: Int, actualMinutes: Int, mode: String) -> Unit
) {
    var plannedMinutes by remember { mutableIntStateOf(45) }
    var breakMinutes by remember { mutableIntStateOf(10) }
    var isBreakPhase by remember { mutableStateOf(false) }
    var isRunning by remember { mutableStateOf(false) }
    var remainingSeconds by remember { mutableIntStateOf(plannedMinutes * 60) }

    LaunchedEffect(isRunning, remainingSeconds) {
        if (isRunning && remainingSeconds > 0) {
            delay(1000L)
            remainingSeconds -= 1
        } else if (isRunning && remainingSeconds == 0) {
            isRunning = false
            if (!isBreakPhase) {
                onSaveCompletedSession(plannedMinutes, plannedMinutes, "Normal")
            }
        }
    }

    val mm = remainingSeconds / 60
    val ss = remainingSeconds % 60

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Focus Study Timer & Lock", style = MaterialTheme.typography.headlineMedium)

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(20.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = if (isBreakPhase) "Break Timer" else "Deep Study Session",
                    style = MaterialTheme.typography.labelMedium,
                    color = if (isBreakPhase) FocusColors.ElectricBlue else FocusColors.EmeraldPrimary
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "%02d:%02d".format(mm, ss),
                    style = MaterialTheme.typography.displayLarge
                )
                Spacer(Modifier.height(16.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = { isRunning = !isRunning },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = FocusColors.EmeraldPrimary,
                            contentColor = FocusColors.AmoledBlack
                        )
                    ) {
                        Text(if (isRunning) "Pause" else "Start")
                    }
                    OutlinedButton(
                        onClick = {
                            isRunning = false
                            isBreakPhase = false
                            remainingSeconds = plannedMinutes * 60
                        }
                    ) {
                        Text("Reset")
                    }
                    OutlinedButton(
                        onClick = {
                            isBreakPhase = true
                            isRunning = true
                            remainingSeconds = breakMinutes * 60
                        }
                    ) {
                        Text("Break (${breakMinutes}m)")
                    }
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.SecondarySurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Device Kiosk Compatibility", style = MaterialTheme.typography.titleMedium)
                Text(compatibility.statusExplanation, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}
