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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.ui.theme.LearvexaTheme
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.random.Random

private data class ActiveAlarmPayload(
    val alarmId: String,
    val label: String,
    val mathRequired: Boolean,
    val snoozeMinutes: Int,
    val nonce: Long
)

class AlarmActivity : ComponentActivity() {
    private var payloadState by mutableStateOf(
        ActiveAlarmPayload("alarm", "Wake Up", true, 5, 0L)
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        applyLockScreenFlags()
        payloadState = readPayload(intent)

        setContent {
            val payload = payloadState
            LearvexaTheme(darkTheme = true) {
                AlarmRingScreen(
                    payload = payload,
                    onSnooze = {
                        sendBroadcast(Intent(this, AlarmReceiver::class.java).apply {
                            action = AlarmScheduler.ACTION_SNOOZE
                            putExtra(AlarmScheduler.EXTRA_ALARM_ID, payload.alarmId)
                            putExtra(AlarmScheduler.EXTRA_LABEL, payload.label)
                            putExtra(AlarmScheduler.EXTRA_MATH, payload.mathRequired)
                            putExtra(AlarmScheduler.EXTRA_SNOOZE_MINS, payload.snoozeMinutes)
                        })
                        finish()
                    },
                    onDismiss = {
                        sendBroadcast(Intent(this, AlarmReceiver::class.java).apply {
                            action = AlarmScheduler.ACTION_DISMISS
                            putExtra(AlarmScheduler.EXTRA_ALARM_ID, payload.alarmId)
                        })
                        finish()
                    }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyLockScreenFlags()
        payloadState = readPayload(intent)
    }

    private fun readPayload(source: Intent): ActiveAlarmPayload {
        return ActiveAlarmPayload(
            alarmId = source.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID) ?: "alarm",
            label = source.getStringExtra(AlarmScheduler.EXTRA_LABEL) ?: "Wake Up",
            mathRequired = source.getBooleanExtra(AlarmScheduler.EXTRA_MATH, true),
            snoozeMinutes = source.getIntExtra(AlarmScheduler.EXTRA_SNOOZE_MINS, 5).coerceIn(1, 60),
            nonce = source.getLongExtra(AlarmService.EXTRA_TRIGGER_NONCE, System.nanoTime())
        )
    }

    private fun applyLockScreenFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            )
        }
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        km?.requestDismissKeyguard(this, null)
    }
}

@Composable
private fun AlarmRingScreen(
    payload: ActiveAlarmPayload,
    onSnooze: () -> Unit,
    onDismiss: () -> Unit
) {
    val a = remember(payload.alarmId, payload.nonce) { Random.nextInt(12, 48) }
    val b = remember(payload.alarmId, payload.nonce) { Random.nextInt(7, 29) }
    val expected = a + b
    var answer by remember(payload.alarmId, payload.nonce) { mutableStateOf("") }
    var wrongHint by remember(payload.alarmId, payload.nonce) { mutableStateOf(false) }

    var clockText by remember {
        mutableStateOf(SimpleDateFormat("h:mm a", Locale.US).format(Date()))
    }
    LaunchedEffect(Unit) {
        while (true) {
            clockText = SimpleDateFormat("h:mm a", Locale.US).format(Date())
            delay(15_000L)
        }
    }

    fun tryDismiss() {
        if (!payload.mathRequired || answer.toIntOrNull() == expected) {
            onDismiss()
        } else {
            wrongHint = true
        }
    }

    BackHandler {
        // Require Snooze or solving the Math Challenge to dismiss alarm
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF06080B))
            .safeDrawingPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(
            imageVector = Icons.Default.NotificationsActive,
            contentDescription = null,
            tint = Color(0xFF00D68F),
            modifier = Modifier.size(60.dp)
        )
        Spacer(Modifier.height(14.dp))
        Text(
            text = clockText,
            color = Color(0xFFF3F6FA),
            fontSize = 40.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = "LEARVEXA ALARM",
            color = Color(0xFF00D68F),
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 2.sp
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = payload.label,
            color = Color(0xFFF3F6FA),
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(24.dp))

        if (payload.mathRequired) {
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
                    answer = it.filter(Char::isDigit).take(4)
                    wrongHint = false
                },
                label = { Text("Your answer") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Number,
                    imeAction = ImeAction.Done
                ),
                keyboardActions = KeyboardActions(onDone = { tryDismiss() }),
                isError = wrongHint,
                supportingText = if (wrongHint) {
                    { Text("Wrong answer, try again") }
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
                Text("Snooze ${payload.snoozeMinutes}m")
            }

            Button(
                onClick = { tryDismiss() },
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
