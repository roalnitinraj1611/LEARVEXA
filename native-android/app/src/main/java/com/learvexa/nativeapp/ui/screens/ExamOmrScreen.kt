package com.learvexa.nativeapp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.ExamRecord
import com.learvexa.nativeapp.data.formatDurationSeconds
import com.learvexa.nativeapp.data.todayDateStr
import com.learvexa.nativeapp.ui.theme.DangerRed
import kotlinx.coroutines.delay

@Composable
fun ExamOmrScreen(
    state: AppState,
    onBack: () -> Unit,
    onSaveExam: (ExamRecord) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    var tab by remember { mutableIntStateOf(0) } // 0=Sheet, 1=Key & Score, 2=History
    var title by remember { mutableStateOf("Mock Test 1") }
    var totalQuestions by remember { mutableIntStateOf(20) }
    var posMarks by remember { mutableDoubleStateOf(1.0) }
    var negMarks by remember { mutableDoubleStateOf(0.25) }

    val answers = remember { mutableStateMapOf<Int, String>() }
    val answerKey = remember { mutableStateMapOf<Int, String>() }
    var timerRunning by remember { mutableStateOf(false) }
    var elapsedSeconds by remember { mutableIntStateOf(0) }
    var savedBanner by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(timerRunning) {
        while (timerRunning) {
            delay(1000L)
            elapsedSeconds++
        }
    }

    val rightCount = (1..totalQuestions).count { q ->
        val a = answers[q]
        val k = answerKey[q]
        a != null && k != null && a == k
    }
    val wrongCount = (1..totalQuestions).count { q ->
        val a = answers[q]
        val k = answerKey[q]
        a != null && k != null && a != k
    }
    val attemptedCount = (1..totalQuestions).count { answers[it] != null }
    val unattemptedCount = totalQuestions - attemptedCount
    val score = rightCount * posMarks - wrongCount * negMarks
    val maxScore = totalQuestions * posMarks

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                }
                Column {
                    Text(
                        "Exam OMR Sheet",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = colors.onBackground
                    )
                    Text(
                        "Bubble sheet, timer & auto-negative marking",
                        fontSize = 11.sp,
                        color = colors.onSurfaceVariant
                    )
                }
            }
            Text(
                formatDurationSeconds(elapsedSeconds.toLong()),
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = if (timerRunning) colors.primary else colors.onSurfaceVariant
            )
        }

        Spacer(Modifier.height(8.dp))
        TabRow(selectedTabIndex = tab, containerColor = colors.background) {
            Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("OMR") })
            Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Key & Score") })
            Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("History") })
        }
        Spacer(Modifier.height(10.dp))

        when (tab) {
            0 -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Exam / Mock Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf(10, 20, 25, 30, 50, 100).forEach { n ->
                            FilterChip(
                                selected = totalQuestions == n,
                                onClick = { totalQuestions = n },
                                label = { Text("$n Q", fontSize = 11.sp) }
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = { timerRunning = !timerRunning },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = colors.primary,
                                contentColor = colors.onPrimary
                            ),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (timerRunning) "Pause Timer" else "Start Timer", fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = {
                                answers.clear()
                                answerKey.clear()
                                elapsedSeconds = 0
                                timerRunning = false
                                savedBanner = null
                            },
                            shape = RoundedCornerShape(12.dp)
                        ) { Text("Reset") }
                    }

                    Text(
                        "Marked: $attemptedCount / $totalQuestions · Unattempted: $unattemptedCount",
                        fontSize = 12.sp,
                        color = colors.onSurfaceVariant
                    )

                    (1..totalQuestions).forEach { q ->
                        val picked = answers[q]
                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    "Q$q",
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.onSurface,
                                    modifier = Modifier.width(42.dp)
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf("A", "B", "C", "D").forEach { opt ->
                                        FilterChip(
                                            selected = picked == opt,
                                            onClick = {
                                                if (picked == opt) answers.remove(q) else answers[q] = opt
                                            },
                                            label = { Text(opt, fontWeight = FontWeight.Bold) }
                                        )
                                    }
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                }
            }

            1 -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Marking Scheme", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onBackground)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf(
                            Triple("+1 / -0.25", 1.0, 0.25),
                            Triple("+2 / -0.5", 2.0, 0.5),
                            Triple("+4 / -1", 4.0, 1.0),
                            Triple("+1 / 0", 1.0, 0.0)
                        ).forEach { (lbl, p, n) ->
                            FilterChip(
                                selected = posMarks == p && negMarks == n,
                                onClick = {
                                    posMarks = p
                                    negMarks = n
                                },
                                label = { Text(lbl, fontSize = 11.sp) }
                            )
                        }
                    }

                    // Live Score Summary
                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(1.dp, colors.primary.copy(alpha = 0.5f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                "Score: ${String.format("%.2f", score)} / ${String.format("%.1f", maxScore)}",
                                fontFamily = FontFamily.Monospace,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Bold,
                                color = colors.primary
                            )
                            Text(
                                "Right: $rightCount  ·  Wrong: $wrongCount  ·  Blank: $unattemptedCount",
                                fontSize = 12.sp,
                                color = colors.onSurface
                            )
                            Button(
                                onClick = {
                                    timerRunning = false
                                    val rec = ExamRecord(
                                        title = title.trim().ifEmpty { "Mock Test" },
                                        totalQuestions = totalQuestions,
                                        rightCount = rightCount,
                                        wrongCount = wrongCount,
                                        unattemptedCount = unattemptedCount,
                                        score = score,
                                        maxScore = maxScore,
                                        durationSeconds = elapsedSeconds,
                                        dateStr = todayDateStr()
                                    )
                                    onSaveExam(rec)
                                    savedBanner = "Saved \"${rec.title}\" to History!"
                                },
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = colors.primary,
                                    contentColor = colors.onPrimary
                                ),
                                modifier = Modifier.fillMaxWidth()
                            ) { Text("Save Result to History", fontWeight = FontWeight.Bold) }
                            savedBanner?.let {
                                Text(it, fontSize = 12.sp, color = colors.primary, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }

                    Text("Enter Answer Key", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onBackground)
                    (1..totalQuestions).forEach { q ->
                        val k = answerKey[q]
                        val a = answers[q]
                        val statusColor = when {
                            a == null || k == null -> colors.onSurfaceVariant
                            a == k -> colors.primary
                            else -> DangerRed
                        }
                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    "Q$q (${a ?: "-"})",
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = statusColor,
                                    fontSize = 12.sp
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf("A", "B", "C", "D").forEach { opt ->
                                        FilterChip(
                                            selected = k == opt,
                                            onClick = {
                                                if (k == opt) answerKey.remove(q) else answerKey[q] = opt
                                            },
                                            label = { Text(opt, fontWeight = FontWeight.Bold) }
                                        )
                                    }
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                }
            }

            2 -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (state.examHistory.isEmpty()) {
                        Text("No saved OMR results yet.", color = colors.onSurfaceVariant, modifier = Modifier.padding(top = 20.dp))
                    } else {
                        state.examHistory.reversed().forEach { rec ->
                            Surface(
                                color = colors.surface,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, colors.outline),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(rec.title, fontWeight = FontWeight.Bold, color = colors.onSurface)
                                        Text(
                                            "${rec.dateStr} · R:${rec.rightCount} W:${rec.wrongCount} B:${rec.unattemptedCount}",
                                            fontSize = 11.sp,
                                            color = colors.onSurfaceVariant
                                        )
                                    }
                                    Text(
                                        "${String.format("%.1f", rec.score)}/${String.format("%.0f", rec.maxScore)}",
                                        fontFamily = FontFamily.Monospace,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 16.sp,
                                        color = colors.primary
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
