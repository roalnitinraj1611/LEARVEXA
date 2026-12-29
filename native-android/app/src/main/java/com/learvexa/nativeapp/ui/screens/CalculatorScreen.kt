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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.data.AppState
import java.util.Locale
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

private class ExprParser(private val expr: String) {
    private var pos = -1
    private var ch = 0

    private fun nextChar() {
        pos++
        ch = if (pos < expr.length) expr[pos].code else -1
    }

    private fun eat(charToEat: Int): Boolean {
        while (ch == ' '.code) nextChar()
        if (ch == charToEat) {
            nextChar()
            return true
        }
        return false
    }

    fun parse(): Double {
        nextChar()
        val value = parseExpression()
        return if (pos < expr.length) Double.NaN else value
    }

    private fun parseExpression(): Double {
        var x = parseTerm()
        while (true) {
            x = when {
                eat('+'.code) -> x + parseTerm()
                eat('-'.code) -> x - parseTerm()
                else -> return x
            }
        }
    }

    private fun parseTerm(): Double {
        var x = parseFactor()
        while (true) {
            x = when {
                eat('*'.code) -> x * parseFactor()
                eat('/'.code) -> {
                    val d = parseFactor()
                    if (d == 0.0) Double.NaN else x / d
                }
                eat('%'.code) -> x / 100.0
                else -> return x
            }
        }
    }

    private fun parseFactor(): Double {
        if (eat('+'.code)) return parseFactor()
        if (eat('-'.code)) return -parseFactor()
        var x: Double
        val startPos = pos
        if (eat('('.code)) {
            x = parseExpression()
            eat(')'.code)
        } else if ((ch in '0'.code..'9'.code) || ch == '.'.code) {
            while ((ch in '0'.code..'9'.code) || ch == '.'.code) nextChar()
            x = expr.substring(startPos, pos).toDoubleOrNull() ?: Double.NaN
        } else if (ch in 'a'.code..'z'.code) {
            while (ch in 'a'.code..'z'.code) nextChar()
            val func = expr.substring(startPos, pos)
            val arg = parseFactor()
            x = when (func) {
                "sqrt" -> sqrt(arg)
                "sin" -> sin(Math.toRadians(arg))
                "cos" -> cos(Math.toRadians(arg))
                "tan" -> tan(Math.toRadians(arg))
                "log" -> log10(arg)
                "ln" -> ln(arg)
                else -> Double.NaN
            }
        } else {
            x = Double.NaN
        }
        if (eat('^'.code)) x = x.pow(parseFactor())
        return x
    }
}

private fun evalMathExpr(raw: String): Double {
    val expr = raw
        .replace("×", "*")
        .replace("÷", "/")
        .replace("−", "-")
        .replace("π", PI.toString())
        .replace(" ", "")
    if (expr.isEmpty()) return 0.0
    return ExprParser(expr).parse()
}

private fun formatCalcResult(value: Double): String {
    if (value.isNaN() || value.isInfinite()) return "Error"
    return if (value == value.toLong().toDouble() && kotlin.math.abs(value) < 1e12) {
        value.toLong().toString()
    } else {
        String.format(Locale.US, "%.6f", value).trimEnd('0').trimEnd('.')
    }
}

@Composable
fun CalculatorScreen(
    state: AppState,
    onBack: () -> Unit,
    onAddTapeEntry: (String) -> Unit,
    onClearTape: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    var expr by remember { mutableStateOf("") }
    var result by remember { mutableStateOf("0") }

    fun press(token: String) {
        when (token) {
            "C" -> {
                expr = ""
                result = "0"
            }
            "⌫" -> {
                if (expr.isNotEmpty()) expr = expr.dropLast(1)
            }
            "=" -> {
                if (expr.isNotBlank()) {
                    val v = runCatching { evalMathExpr(expr) }.getOrDefault(Double.NaN)
                    val formatted = formatCalcResult(v)
                    result = formatted
                    onAddTapeEntry("$expr = $formatted")
                }
            }
            else -> expr += token
        }
    }

    val rows = listOf(
        listOf("sin(", "cos(", "tan(", "sqrt("),
        listOf("log(", "ln(", "π", "^"),
        listOf("(", ")", "%", "÷"),
        listOf("7", "8", "9", "×"),
        listOf("4", "5", "6", "−"),
        listOf("1", "2", "3", "+"),
        listOf("C", "0", ".", "⌫")
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                }
                Text(
                    "Scientific Calculator",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
            }
            if (state.calcTape.isNotEmpty()) {
                TextButton(onClick = onClearTape) { Text("Clear Tape") }
            }
        }

        // Display
        Surface(
            color = colors.surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, colors.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                horizontalAlignment = Alignment.End
            ) {
                Text(
                    expr.ifEmpty { " " },
                    fontFamily = FontFamily.Monospace,
                    fontSize = 18.sp,
                    color = colors.onSurfaceVariant,
                    textAlign = TextAlign.End,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    result,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 34.sp,
                    fontWeight = FontWeight.Bold,
                    color = colors.primary,
                    textAlign = TextAlign.End,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        // Keypad
        rows.forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { key ->
                    OutlinedButton(
                        onClick = { press(key) },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                    ) {
                        Text(
                            key,
                            fontSize = if (key.length > 2) 12.sp else 16.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        Button(
            onClick = { press("=") },
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = colors.primary,
                contentColor = colors.onPrimary
            ),
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
        ) {
            Text("=", fontSize = 24.sp, fontWeight = FontWeight.Bold)
        }

        if (state.calcTape.isNotEmpty()) {
            Spacer(Modifier.height(4.dp))
            Text("History Tape", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = colors.onBackground)
            state.calcTape.reversed().take(10).forEach { entry ->
                Surface(
                    color = colors.surface,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, colors.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        entry,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                        color = colors.onSurfaceVariant,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}
