package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.DefaultVitalHabits
import com.learvexa.nativeapp.data.VitalDayLog
import com.learvexa.nativeapp.data.todayDateStr
import kotlinx.coroutines.delay

@Composable
fun VitalProScreen(
    state: AppState,
    onBack: () -> Unit,
    onUpdateVitalLog: (VitalDayLog) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val today = remember { todayDateStr() }
    val todayLog = state.vitalLogs.firstOrNull { it.dateStr == today } ?: VitalDayLog(dateStr = today)

    var eyeTimerRunning by remember { mutableStateOf(false) }
    var eyeSeconds by remember { mutableIntStateOf(20) }

    var heightCm by remember { mutableStateOf("170") }
    var weightKg by remember { mutableStateOf("65") }

    LaunchedEffect(eyeTimerRunning) {
        if (!eyeTimerRunning) return@LaunchedEffect
        while (eyeTimerRunning && eyeSeconds > 0) {
            delay(1000L)
            eyeSeconds--
        }
        if (eyeSeconds == 0) eyeTimerRunning = false
    }

    val waterPct = (todayLog.waterMl.toFloat() / state.waterGoalMl.coerceAtLeast(500)).coerceIn(0f, 1f)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, contentDescription = "Back")
            }
            Column {
                Text(
                    "Vital & Health",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text("Water, sleep, eye care, habits & BMI", fontSize = 12.sp, color = colors.onSurfaceVariant)
            }
        }

        // Water Tracker
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Daily Water Intake", fontWeight = FontWeight.Bold, color = colors.onSurface)
                    Text(
                        "${todayLog.waterMl} / ${state.waterGoalMl} ml",
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        color = colors.primary
                    )
                }
                LinearProgressIndicator(
                    progress = { waterPct },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(6.dp)),
                    color = colors.primary,
                    trackColor = colors.surfaceVariant
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = {
                            onUpdateVitalLog(todayLog.copy(waterMl = (todayLog.waterMl - 250).coerceAtLeast(0)))
                        },
                        modifier = Modifier.weight(1f)
                    ) { Text("−250ml") }
                    Button(
                        onClick = { onUpdateVitalLog(todayLog.copy(waterMl = todayLog.waterMl + 250)) },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                        modifier = Modifier.weight(1f)
                    ) { Text("+250ml") }
                    Button(
                        onClick = { onUpdateVitalLog(todayLog.copy(waterMl = todayLog.waterMl + 500)) },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.secondary, contentColor = colors.onSecondary),
                        modifier = Modifier.weight(1f)
                    ) { Text("+500ml") }
                }
            }
        }

        // Sleep + 20-20-20 Eye Break
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Surface(
                color = colors.surface,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, colors.outline),
                modifier = Modifier.weight(1f)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Sleep", fontSize = 12.sp, color = colors.onSurfaceVariant)
                    Text(
                        "${String.format("%.1f", todayLog.sleepHours)} hrs",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = colors.onSurface
                    )
                    Row {
                        TextButton(onClick = {
                            onUpdateVitalLog(todayLog.copy(sleepHours = (todayLog.sleepHours - 0.5f).coerceAtLeast(2f)))
                        }) { Text("−0.5") }
                        TextButton(onClick = {
                            onUpdateVitalLog(todayLog.copy(sleepHours = (todayLog.sleepHours + 0.5f).coerceAtMost(14f)))
                        }) { Text("+0.5") }
                    }
                }
            }

            Surface(
                color = colors.surface,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, colors.outline),
                modifier = Modifier.weight(1f)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Eye Rest (20s)", fontSize = 12.sp, color = colors.onSurfaceVariant)
                    Text(
                        "${eyeSeconds}s",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = colors.primary
                    )
                    OutlinedButton(
                        onClick = {
                            if (eyeTimerRunning) {
                                eyeTimerRunning = false
                            } else {
                                eyeSeconds = 20
                                eyeTimerRunning = true
                            }
                        },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (eyeTimerRunning) "Stop" else "Start", fontSize = 12.sp) }
                }
            }
        }

        // Daily Health Habits
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Daily Habits (${todayLog.habitsDone.size}/${DefaultVitalHabits.size})", fontWeight = FontWeight.Bold, color = colors.onSurface)
                DefaultVitalHabits.forEach { habit ->
                    val checked = habit in todayLog.habitsDone
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(
                            checked = checked,
                            onCheckedChange = {
                                val next = if (checked) todayLog.habitsDone - habit else todayLog.habitsDone + habit
                                onUpdateVitalLog(todayLog.copy(habitsDone = next))
                            },
                            colors = CheckboxDefaults.colors(checkedColor = colors.primary)
                        )
                        Text(habit, color = colors.onSurface, fontSize = 13.sp)
                    }
                }
            }
        }

        // BMI Calculator
        val hM = (heightCm.toDoubleOrNull() ?: 0.0) / 100.0
        val w = weightKg.toDoubleOrNull() ?: 0.0
        val bmi = if (hM > 0.3 && w > 10.0) w / (hM * hM) else 0.0
        val bmiLabel = when {
            bmi <= 0.0 -> "Enter height & weight"
            bmi < 18.5 -> "Underweight"
            bmi < 25.0 -> "Normal"
            bmi < 30.0 -> "Overweight"
            else -> "Obese"
        }

        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("BMI Calculator", fontWeight = FontWeight.Bold, color = colors.onSurface)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = heightCm,
                        onValueChange = { heightCm = it.filter { c -> c.isDigit() || c == '.' } },
                        label = { Text("Height (cm)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = weightKg,
                        onValueChange = { weightKg = it.filter { c -> c.isDigit() || c == '.' } },
                        label = { Text("Weight (kg)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }
                Text(
                    if (bmi > 0) "BMI: ${String.format("%.1f", bmi)} · $bmiLabel" else bmiLabel,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    color = colors.primary
                )
            }
        }
        Spacer(Modifier.height(14.dp))
    }
}
