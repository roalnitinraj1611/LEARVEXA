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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AppState
import com.learvexa.nativeapp.data.CalcDrillRecord
import com.learvexa.nativeapp.data.todayDateStr
import kotlinx.coroutines.delay
import kotlin.random.Random

private data class MathQuestion(val prompt: String, val answer: Int)

private fun generateQuestion(category: String): MathQuestion {
    return when (category) {
        "Add" -> {
            val a = Random.nextInt(15, 250)
            val b = Random.nextInt(15, 250)
            MathQuestion("$a + $b", a + b)
        }
        "Sub" -> {
            val a = Random.nextInt(60, 350)
            val b = Random.nextInt(12, a - 5)
            MathQuestion("$a − $b", a - b)
        }
        "Mul" -> {
            val a = Random.nextInt(11, 29)
            val b = Random.nextInt(3, 19)
            MathQuestion("$a × $b", a * b)
        }
        "Squares" -> {
            val a = Random.nextInt(11, 41)
            MathQuestion("$a²", a * a)
        }
        "Cubes" -> {
            val a = Random.nextInt(2, 21)
            MathQuestion("$a³", a * a * a)
        }
        else -> generateQuestion(listOf("Add", "Sub", "Mul", "Squares", "Cubes").random())
    }
}

private val FractionChart = listOf(
    "1/2" to "50%", "1/3" to "33.33%", "1/4" to "25%", "1/5" to "20%",
    "1/6" to "16.67%", "1/7" to "14.28%", "1/8" to "12.5%", "1/9" to "11.11%",
    "1/10" to "10%", "1/11" to "9.09%", "1/12" to "8.33%", "1/13" to "7.69%",
    "1/14" to "7.14%", "1/15" to "6.67%", "1/16" to "6.25%", "1/20" to "5%",
    "2/3" to "66.67%", "3/4" to "75%", "3/8" to "37.5%", "5/8" to "62.5%"
)

@Composable
fun CalcSpeedScreen(
    state: AppState,
    onBack: () -> Unit,
    onSaveDrill: (CalcDrillRecord) -> Unit
) {
    val colors = MaterialTheme.colorScheme
    var tab by remember { mutableIntStateOf(0) } // 0 = Drill, 1 = Charts, 2 = History
    var category by remember { mutableStateOf("Mixed") }
    var targetQuestions by remember { mutableIntStateOf(10) }

    var running by remember { mutableStateOf(false) }
    var question by remember { mutableStateOf(generateQuestion("Mixed")) }
    var answerInput by remember { mutableStateOf("") }
    var qIndex by remember { mutableIntStateOf(0) }
    var correctCount by remember { mutableIntStateOf(0) }
    var elapsedSeconds by remember { mutableIntStateOf(0) }
    var feedback by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(running) {
        while (running) {
            delay(1000L)
            elapsedSeconds++
        }
    }

    fun startDrill() {
        qIndex = 0
        correctCount = 0
        elapsedSeconds = 0
        answerInput = ""
        feedback = null
        question = generateQuestion(category)
        running = true
    }

    fun submitAnswer() {
        val guess = answerInput.trim().toIntOrNull()
        val isCorrect = guess == question.answer
        if (isCorrect) correctCount++
        feedback = if (isCorrect) "Correct! ${question.prompt} = ${question.answer}"
        else "Wrong (${question.prompt} = ${question.answer})"
        qIndex++
        answerInput = ""
        if (qIndex >= targetQuestions) {
            running = false
            onSaveDrill(
                CalcDrillRecord(
                    category = category,
                    correct = correctCount,
                    total = targetQuestions,
                    durationSeconds = elapsedSeconds.coerceAtLeast(1),
                    dateStr = todayDateStr()
                )
            )
        } else {
            question = generateQuestion(category)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, contentDescription = "Back")
            }
            Column {
                Text(
                    "Calc Speed & Charts",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text("Fast mental math drills & reference tables", fontSize = 11.sp, color = colors.onSurfaceVariant)
            }
        }

        Spacer(Modifier.height(8.dp))
        TabRow(selectedTabIndex = tab, containerColor = colors.background) {
            Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Drill") })
            Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Charts") })
            Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("History") })
        }
        Spacer(Modifier.height(12.dp))

        when (tab) {
            0 -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (!running) {
                        Text("Category", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onBackground)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf("Mixed", "Add", "Sub", "Mul", "Squares", "Cubes").forEach { c ->
                                FilterChip(
                                    selected = category == c,
                                    onClick = { category = c },
                                    label = { Text(c) }
                                )
                            }
                        }

                        Text("Questions", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = colors.onBackground)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(10, 20, 30).forEach { n ->
                                FilterChip(
                                    selected = targetQuestions == n,
                                    onClick = { targetQuestions = n },
                                    label = { Text("$n Qs") }
                                )
                            }
                        }

                        Button(
                            onClick = { startDrill() },
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = colors.primary,
                                contentColor = colors.onPrimary
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp)
                        ) {
                            Text("Start Speed Drill", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        }

                        feedback?.let { msg ->
                            Surface(
                                color = colors.surface,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, colors.primary.copy(alpha = 0.4f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Text("Last Drill Complete", fontWeight = FontWeight.Bold, color = colors.primary)
                                    Text(
                                        "Score: $correctCount / $targetQuestions in ${elapsedSeconds}s",
                                        fontFamily = FontFamily.Monospace,
                                        color = colors.onSurface
                                    )
                                    Text(msg, fontSize = 11.sp, color = colors.onSurfaceVariant)
                                }
                            }
                        }
                    } else {
                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(18.dp),
                            border = BorderStroke(1.dp, colors.primary.copy(alpha = 0.5f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(22.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("Q ${qIndex + 1}/$targetQuestions", fontWeight = FontWeight.Bold, color = colors.primary)
                                    Text("${elapsedSeconds}s", fontFamily = FontFamily.Monospace, color = colors.onSurfaceVariant)
                                }
                                Text(
                                    question.prompt,
                                    fontSize = 36.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.onSurface
                                )
                                OutlinedTextField(
                                    value = answerInput,
                                    onValueChange = { answerInput = it.filter { ch -> ch.isDigit() || ch == '-' } },
                                    label = { Text("Your answer") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    OutlinedButton(
                                        onClick = { running = false },
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.weight(1f)
                                    ) { Text("Quit") }
                                    Button(
                                        onClick = { submitAnswer() },
                                        enabled = answerInput.isNotBlank(),
                                        shape = RoundedCornerShape(12.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = colors.primary,
                                            contentColor = colors.onPrimary
                                        ),
                                        modifier = Modifier.weight(1.5f)
                                    ) { Text("Submit", fontWeight = FontWeight.Bold) }
                                }
                                feedback?.let {
                                    Text(it, fontSize = 12.sp, color = colors.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }

            1 -> {
                var chartMode by remember { mutableIntStateOf(0) } // 0=Squares, 1=Cubes, 2=Fractions, 3=Tables
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf("Squares 1–50", "Cubes 1–25", "Fractions %", "Tables").forEachIndexed { idx, lbl ->
                            FilterChip(
                                selected = chartMode == idx,
                                onClick = { chartMode = idx },
                                label = { Text(lbl, fontSize = 11.sp) }
                            )
                        }
                    }

                    when (chartMode) {
                        0 -> (1..50).chunked(2).forEach { pair ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                pair.forEach { n ->
                                    ChartTile("$n²", "${n * n}", Modifier.weight(1f))
                                }
                            }
                        }
                        1 -> (1..25).toList().chunked(2).forEach { pair ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                pair.forEach { n ->
                                    ChartTile("$n³", "${n * n * n}", Modifier.weight(1f))
                                }
                                if (pair.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                        2 -> FractionChart.chunked(2).forEach { pair ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                pair.forEach { (f, pct) ->
                                    ChartTile(f, pct, Modifier.weight(1f))
                                }
                                if (pair.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                        3 -> {
                            var tableNum by remember { mutableIntStateOf(13) }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                (2..30).forEach { n ->
                                    FilterChip(
                                        selected = tableNum == n,
                                        onClick = { tableNum = n },
                                        label = { Text("$n", fontSize = 11.sp) }
                                    )
                                }
                            }
                            (1..10).forEach { m ->
                                ChartTile("$tableNum × $m", "${tableNum * m}", Modifier.fillMaxWidth())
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
                    if (state.calcHistory.isEmpty()) {
                        Text("No speed drills completed yet.", color = colors.onSurfaceVariant, modifier = Modifier.padding(top = 20.dp))
                    } else {
                        state.calcHistory.reversed().forEach { rec ->
                            Surface(
                                color = colors.surface,
                                shape = RoundedCornerShape(12.dp),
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
                                    Column {
                                        Text(rec.category, fontWeight = FontWeight.Bold, color = colors.onSurface)
                                        Text("${rec.dateStr} · ${rec.durationSeconds}s", fontSize = 11.sp, color = colors.onSurfaceVariant)
                                    }
                                    Text(
                                        "${rec.correct}/${rec.total}",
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

@Composable
private fun ChartTile(left: String, right: String, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    Surface(
        color = colors.surface,
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, colors.outline),
        modifier = modifier
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(left, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Medium, color = colors.onSurfaceVariant)
            Text(right, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = colors.primary)
        }
    }
}
