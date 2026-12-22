package com.focusstudy.feature.calculator

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.E
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

enum class AngleMode { DEG, RAD }

sealed class CalcResult {
    data class Success(val value: Double, val formatted: String) : CalcResult()
    data class Error(val message: String) : CalcResult()
}

/**
 * 100% offline recursive-descent BODMAS + scientific expression evaluator.
 * Supports: +, -, *, /, %, ^, (), sqrt, sin, cos, tan, log, ln, factorial (!), pi, e, implicit multiplication.
 */
object BodmasCalculatorEngine {
    private sealed class Token {
        data class Num(val value: Double) : Token()
        data class Op(val symbol: Char) : Token()
        data class Func(val name: String) : Token()
        data class Const(val name: String) : Token()
        data object LParen : Token()
        data object RParen : Token()
        data object Factorial : Token()
    }

    fun evaluate(rawInput: String, angleMode: AngleMode = AngleMode.DEG): CalcResult {
        val cleaned = rawInput
            .replace("×", "*")
            .replace("÷", "/")
            .replace("−", "-")
            .replace("√", "sqrt")
            .replace("π", "pi")
            .replace(" ", "")
            .trim()

        if (cleaned.isEmpty()) return CalcResult.Error("Enter an expression")

        return try {
            val tokens = tokenize(cleaned)
            val withImplicit = insertImplicitMultiplication(tokens)
            var pos = 0

            fun peek(): Token? = withImplicit.getOrNull(pos)
            fun consume(): Token = withImplicit[pos++]

            lateinit var parseExpression: () -> Double
            lateinit var parseTerm: () -> Double
            lateinit var parsePower: () -> Double
            lateinit var parseUnary: () -> Double
            lateinit var parsePostfix: () -> Double
            lateinit var parsePrimary: () -> Double

            parseExpression = {
                var value = parseTerm()
                while (peek() is Token.Op && ((peek() as Token.Op).symbol == '+' || (peek() as Token.Op).symbol == '-')) {
                    val op = (consume() as Token.Op).symbol
                    val rhs = parseTerm()
                    value = if (op == '+') value + rhs else value - rhs
                }
                value
            }

            parseTerm = {
                var value = parsePower()
                while (peek() is Token.Op && ((peek() as Token.Op).symbol == '*' || (peek() as Token.Op).symbol == '/' || (peek() as Token.Op).symbol == '%')) {
                    val op = (consume() as Token.Op).symbol
                    val rhs = parsePower()
                    when (op) {
                        '*' -> value *= rhs
                        '/' -> {
                            if (abs(rhs) < 1e-15) throw ArithmeticException("Division by zero")
                            value /= rhs
                        }
                        '%' -> {
                            if (abs(rhs) < 1e-15) throw ArithmeticException("Modulo by zero")
                            value %= rhs
                        }
                    }
                }
                value
            }

            parsePower = {
                val base = parseUnary()
                if (peek() is Token.Op && (peek() as Token.Op).symbol == '^') {
                    consume()
                    val exp = parsePower() // Right-associative
                    base.pow(exp)
                } else {
                    base
                }
            }

            parseUnary = {
                if (peek() is Token.Op && ((peek() as Token.Op).symbol == '+' || (peek() as Token.Op).symbol == '-')) {
                    val op = (consume() as Token.Op).symbol
                    val inner = parseUnary()
                    if (op == '-') -inner else inner
                } else {
                    parsePostfix()
                }
            }

            parsePostfix = {
                var value = parsePrimary()
                while (peek() is Token.Factorial) {
                    consume()
                    value = factorial(value)
                }
                value
            }

            parsePrimary = {
                when (val t = peek() ?: throw IllegalArgumentException("Unexpected end of expression")) {
                    is Token.Num -> {
                        consume()
                        t.value
                    }
                    is Token.Const -> {
                        consume()
                        if (t.name == "pi") PI else E
                    }
                    is Token.LParen -> {
                        consume()
                        val inner = parseExpression()
                        if (peek() !is Token.RParen) throw IllegalArgumentException("Missing closing bracket )")
                        consume()
                        inner
                    }
                    is Token.Func -> {
                        consume()
                        val arg = if (peek() is Token.LParen) {
                            consume()
                            val inner = parseExpression()
                            if (peek() !is Token.RParen) throw IllegalArgumentException("Missing ) after ${t.name}")
                            consume()
                            inner
                        } else {
                            parseUnary()
                        }
                        applyFunction(t.name, arg, angleMode)
                    }
                    else -> throw IllegalArgumentException("Invalid syntax near token")
                }
            }

            val result = parseExpression()
            if (pos < withImplicit.size) {
                throw IllegalArgumentException("Unexpected trailing token")
            }
            if (result.isNaN() || result.isInfinite()) {
                return CalcResult.Error("Math error (undefined or infinite)")
            }
            CalcResult.Success(result, formatNumber(result))
        } catch (e: Exception) {
            CalcResult.Error(e.message ?: "Invalid expression")
        }
    }

    private fun tokenize(input: String): List<Token> {
        val list = mutableListOf<Token>()
        var i = 0
        while (i < input.length) {
            val c = input[i]
            when {
                c.isDigit() || c == '.' -> {
                    val start = i
                    var dots = 0
                    while (i < input.length && (input[i].isDigit() || input[i] == '.')) {
                        if (input[i] == '.') dots++
                        if (dots > 1) throw IllegalArgumentException("Invalid decimal format")
                        i++
                    }
                    val num = input.substring(start, i).toDoubleOrNull()
                        ?: throw IllegalArgumentException("Invalid number")
                    list.add(Token.Num(num))
                }
                c.isLetter() -> {
                    val start = i
                    while (i < input.length && input[i].isLetter()) i++
                    val word = input.substring(start, i).lowercase()
                    when (word) {
                        "pi" -> list.add(Token.Const("pi"))
                        "e" -> list.add(Token.Const("e"))
                        "sin", "cos", "tan", "log", "ln", "sqrt" -> list.add(Token.Func(word))
                        else -> throw IllegalArgumentException("Unknown function: $word")
                    }
                }
                c == '(' -> { list.add(Token.LParen); i++ }
                c == ')' -> { list.add(Token.RParen); i++ }
                c == '!' -> { list.add(Token.Factorial); i++ }
                c in listOf('+', '-', '*', '/', '%', '^') -> { list.add(Token.Op(c)); i++ }
                else -> throw IllegalArgumentException("Unsupported symbol: $c")
            }
        }
        return list
    }

    private fun insertImplicitMultiplication(tokens: List<Token>): List<Token> {
        val out = mutableListOf<Token>()
        for (idx in tokens.indices) {
            val cur = tokens[idx]
            if (out.isNotEmpty()) {
                val prev = out.last()
                val prevEndsValue = prev is Token.Num || prev is Token.Const || prev is Token.RParen || prev is Token.Factorial
                val curStartsValue = cur is Token.Num || cur is Token.Const || cur is Token.LParen || cur is Token.Func
                if (prevEndsValue && curStartsValue) {
                    out.add(Token.Op('*'))
                }
            }
            out.add(cur)
        }
        return out
    }

    private fun applyFunction(name: String, arg: Double, angleMode: AngleMode): Double {
        val rad = if (angleMode == AngleMode.DEG) arg * PI / 180.0 else arg
        return when (name) {
            "sin" -> cleanTrigZero(sin(rad))
            "cos" -> cleanTrigZero(cos(rad))
            "tan" -> {
                val c = cos(rad)
                if (abs(c) < 1e-12) throw ArithmeticException("tan undefined at this angle")
                cleanTrigZero(tan(rad))
            }
            "log" -> {
                if (arg <= 0.0) throw ArithmeticException("log domain error (x <= 0)")
                log10(arg)
            }
            "ln" -> {
                if (arg <= 0.0) throw ArithmeticException("ln domain error (x <= 0)")
                ln(arg)
            }
            "sqrt" -> {
                if (arg < 0.0) throw ArithmeticException("Square root of negative number")
                sqrt(arg)
            }
            else -> throw IllegalArgumentException("Unknown function $name")
        }
    }

    private fun cleanTrigZero(v: Double): Double = if (abs(v) < 1e-12) 0.0 else v

    private fun factorial(n: Double): Double {
        if (n < 0 || floor(n) != n) throw ArithmeticException("Factorial requires non-negative integer")
        if (n > 170) throw ArithmeticException("Factorial overflow")
        var acc = 1.0
        for (k in 2..n.toInt()) acc *= k
        return acc
    }

    fun formatNumber(value: Double): String {
        val rounded = (value * 1e10).let { kotlin.math.round(it) } / 1e10
        return if (rounded == floor(rounded) && abs(rounded) < 1e15) {
            rounded.toLong().toString()
        } else {
            rounded.toString()
        }
    }
}
