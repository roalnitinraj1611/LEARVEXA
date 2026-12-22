package com.focusstudy.feature.calculator

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.focusstudy.core.designsystem.FocusColors

@Composable
fun CalculatorScreen(
    onSaveHistory: (expression: String, result: String, angleMode: AngleMode) -> Unit
) {
    var expression by remember { mutableStateOf("") }
    var resultText by remember { mutableStateOf("0") }
    var errorText by remember { mutableStateOf<String?>(null) }
    var angleMode by remember { mutableStateOf(AngleMode.DEG) }
    val clipboard = LocalClipboardManager.current

    fun evaluateNow() {
        when (val res = BodmasCalculatorEngine.evaluate(expression, angleMode)) {
            is CalcResult.Success -> {
                resultText = res.formatted
                errorText = null
                onSaveHistory(expression, res.formatted, angleMode)
            }
            is CalcResult.Error -> {
                errorText = res.message
            }
        }
    }

    val keyRows = listOf(
        listOf("sin(", "cos(", "tan(", "log(", "ln("),
        listOf("(", ")", "sqrt(", "^", "!"),
        listOf("7", "8", "9", "÷", "AC"),
        listOf("4", "5", "6", "×", "DEL"),
        listOf("1", "2", "3", "-", "%"),
        listOf("0", ".", "pi", "+", "=")
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text("Scientific Calculator", style = MaterialTheme.typography.headlineMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { angleMode = if (angleMode == AngleMode.DEG) AngleMode.RAD else AngleMode.DEG }
                ) {
                    Text(angleMode.name)
                }
                OutlinedButton(onClick = { clipboard.setText(AnnotatedString(resultText)) }) {
                    Text("Copy")
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
            border = BorderStroke(1.dp, FocusColors.HairlineBorder),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                Text(
                    text = expression.ifEmpty { "0" },
                    style = MaterialTheme.typography.titleMedium,
                    textAlign = TextAlign.End,
                    modifier = Modifier.fillMaxWidth()
                )
                Text(
                    text = errorText ?: resultText,
                    style = MaterialTheme.typography.displayLarge,
                    color = if (errorText != null) FocusColors.AlertCrimson else FocusColors.EmeraldPrimary,
                    textAlign = TextAlign.End,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        keyRows.forEach { row ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                row.forEach { label ->
                    val isEquals = label == "="
                    Button(
                        onClick = {
                            errorText = null
                            when (label) {
                                "AC" -> { expression = ""; resultText = "0" }
                                "DEL" -> if (expression.isNotEmpty()) expression = expression.dropLast(1)
                                "=" -> evaluateNow()
                                else -> expression += label
                            }
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(54.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isEquals) FocusColors.EmeraldPrimary else FocusColors.SecondarySurface,
                            contentColor = if (isEquals) FocusColors.AmoledBlack else FocusColors.TextPrimary
                        )
                    ) {
                        Text(label)
                    }
                }
            }
        }
    }
}
