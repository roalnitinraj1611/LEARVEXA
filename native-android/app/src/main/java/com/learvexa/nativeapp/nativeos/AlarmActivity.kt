package com.learvexa.nativeapp.nativeos

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.ui.theme.LearvexaTheme
import kotlin.random.Random

class AlarmActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
        )
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        km?.requestDismissKeyguard(this, null)

        val alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID) ?: "alarm"
        val label = intent.getStringExtra(AlarmScheduler.EXTRA_LABEL) ?: "Wake Up"
        val mathRequired = intent.getBooleanExtra(AlarmScheduler.EXTRA_MATH, true)
        val snoozeMins = intent.getIntExtra(AlarmScheduler.EXTRA_SNOOZE_MINS, 5)

        setContent {
            LearvexaTheme(darkTheme = true) {
                AlarmRingScreen(
                    label = label,
                    mathRequired = mathRequired,
                    snoozeMinutes = snoozeMins,
                    onSnooze = {
                        sendBroadcast(Intent(this, AlarmReceiver::class.java).apply {
                            action = AlarmScheduler.ACTION_SNOOZE
                            putExtra(AlarmScheduler.EXTRA_ALARM_ID, alarmId)
                            putExtra(AlarmScheduler.EXTRA_LABEL, label)
                            putExtra(AlarmScheduler.EXTRA_MATH, mathRequired)
                            putExtra(AlarmScheduler.EXTRA_SNOOZE_MINS, snoozeMins)
                        })
                        finish()
                    },
                    onDismiss = {
                        sendBroadcast(Intent(this, AlarmReceiver::class.java).apply {
                            action = AlarmScheduler.ACTION_DISMISS
                        })
                        finish()
                    }
                )
            }
        }
    }
}

@Composable
private fun AlarmRingScreen(
    label: String,
    mathRequired: Boolean,
    snoozeMinutes: Int,
    onSnooze: () -> Unit,
    onDismiss: () -> Unit
) {
    val a = remember { Random.nextInt(12, 48) }
    val b = remember { Random.nextInt(7, 29) }
    val expected = a + b
    var answer by remember { mutableStateOf("") }
    var wrongHint by remember { mutableStateOf(false) }

    BackHandler {
        // Require Snooze or solving the Math Challenge to dismiss alarm
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF06080B))
            .padding(28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(
            imageVector = Icons.Default.NotificationsActive,
            contentDescription = null,
            tint = Color(0xFF00D68F),
            modifier = Modifier.size(64.dp)
        )
        Spacer(Modifier.height(18.dp))
        Text(
            text = "LEARVEXA ALARM",
            color = Color(0xFF00D68F),
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 2.sp
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = label,
            color = Color(0xFFF3F6FA),
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold
        )
        Spacer(Modifier.height(28.dp))

        if (mathRequired) {
            Text(
                text = "Solve to stop alarm",
                color = Color(0xFF8D99AA),
                fontSize = 13.sp
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = "$a + $b = ?",
                color = Color(0xFFF3F6FA),
                fontSize = 36.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(16.dp))
            OutlinedTextField(
                value = answer,
                onValueChange = {
                    answer = it.filter(Char::isDigit)
                    wrongHint = false
                },
                label = { Text("Your answer") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                isError = wrongHint,
                supportingText = if (wrongHint) {
                    { Text("Try again") }
                } else null,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(20.dp))
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            OutlinedButton(
                onClick = onSnooze,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(54.dp)
            ) {
                Text("Snooze ${snoozeMinutes}m")
            }

            Button(
                onClick = {
                    if (!mathRequired || answer.toIntOrNull() == expected) {
                        onDismiss()
                    } else {
                        wrongHint = true
                    }
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color(0xFF00D68F),
                    contentColor = Color(0xFF06080B)
                ),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(54.dp)
            ) {
                Text("Stop Alarm", fontWeight = FontWeight.Bold)
            }
        }
    }
}
