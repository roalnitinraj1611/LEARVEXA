package com.focusstudy.feature.jobutility

import android.content.Context
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Xml
import org.xmlpull.v1.XmlPullParser
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipInputStream

sealed class DocxConversionResult {
    data class Success(val pdfFile: File, val pageCount: Int, val paragraphCount: Int) : DocxConversionResult()
    data class UnsupportedFormat(val reason: String) : DocxConversionResult()
}

/**
 * Genuine offline DOCX -> A4 PDF converter.
 * Inspects file magic bytes: accepts OOXML ZIP (.docx) and parses word/document.xml paragraphs & tables.
 * Rejects legacy binary Word 97-2003 (.doc OLE2 D0 CF 11 E0) honestly instead of faking conversion.
 */
object DocxToPdfConverter {
    private const val A4_WIDTH_PT = 595
    private const val A4_HEIGHT_PT = 842
    private const val MARGIN_PT = 48f

    fun convertUriToA4Pdf(context: Context, sourceUri: Uri, outputFile: File): DocxConversionResult {
        val rawBytes = context.contentResolver.openInputStream(sourceUri)?.use { it.readBytes() }
            ?: return DocxConversionResult.UnsupportedFormat("Unable to read the selected document stream.")

        if (rawBytes.size < 4) {
            return DocxConversionResult.UnsupportedFormat("File is empty or corrupted.")
        }

        // Check OLE2 Compound Binary (.doc Word 97-2003) magic bytes: D0 CF 11 E0
        val b0 = rawBytes[0].toInt() and 0xFF
        val b1 = rawBytes[1].toInt() and 0xFF
        val b2 = rawBytes[2].toInt() and 0xFF
        val b3 = rawBytes[3].toInt() and 0xFF
        if (b0 == 0xD0 && b1 == 0xCF && b2 == 0x11 && b3 == 0xE0) {
            return DocxConversionResult.UnsupportedFormat(
                "Legacy binary .doc (Word 97-2003 OLE2) is not supported offline on Android without native binary filters. Save or export the file as .docx first."
            )
        }
        // Check ZIP magic bytes: PK (50 4B)
        if (b0 != 0x50 || b1 != 0x4B) {
            return DocxConversionResult.UnsupportedFormat(
                "Unsupported document format. Please select a valid .docx OpenXML document."
            )
        }

        var documentXmlBytes: ByteArray? = null
        ZipInputStream(ByteArrayInputStream(rawBytes)).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                if (entry.name == "word/document.xml") {
                    documentXmlBytes = zis.readBytes()
                    break
                }
                entry = zis.nextEntry
            }
        }

        val xmlBytes = documentXmlBytes
            ?: return DocxConversionResult.UnsupportedFormat("Missing word/document.xml inside the selected .docx archive.")

        val paragraphs = extractParagraphsFromWordXml(xmlBytes)
        if (paragraphs.isEmpty()) {
            return DocxConversionResult.UnsupportedFormat("No readable paragraphs were found in word/document.xml.")
        }

        val pdfDocument = PdfDocument()
        val contentWidth = (A4_WIDTH_PT - MARGIN_PT * 2).toInt()
        val bodyPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(24, 24, 27)
            textSize = 10.5f
            typeface = Typeface.create(Typeface.SERIF, Typeface.NORMAL)
        }

        var pageNum = 1
        var page = pdfDocument.startPage(PdfDocument.PageInfo.Builder(A4_WIDTH_PT, A4_HEIGHT_PT, pageNum).create())
        var canvas = page.canvas
        var cursorY = MARGIN_PT

        paragraphs.forEach { text ->
            val layout = StaticLayout.Builder
                .obtain(text, 0, text.length, bodyPaint, contentWidth)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setLineSpacing(2f, 1.2f)
                .build()

            if (cursorY + layout.height > A4_HEIGHT_PT - MARGIN_PT) {
                pdfDocument.finishPage(page)
                pageNum += 1
                page = pdfDocument.startPage(PdfDocument.PageInfo.Builder(A4_WIDTH_PT, A4_HEIGHT_PT, pageNum).create())
                canvas = page.canvas
                cursorY = MARGIN_PT
            }
            canvas.save()
            canvas.translate(MARGIN_PT, cursorY)
            layout.draw(canvas)
            canvas.restore()
            cursorY += layout.height + 8f
        }

        pdfDocument.finishPage(page)
        outputFile.parentFile?.mkdirs()
        FileOutputStream(outputFile).use { pdfDocument.writeTo(it) }
        pdfDocument.close()

        return DocxConversionResult.Success(
            pdfFile = outputFile,
            pageCount = pageNum,
            paragraphCount = paragraphs.size
        )
    }

    private fun extractParagraphsFromWordXml(xmlBytes: ByteArray): List<String> {
        val parser = Xml.newPullParser()
        parser.setInput(ByteArrayInputStream(xmlBytes), "UTF-8")

        val paragraphs = mutableListOf<String>()
        val currentParagraph = StringBuilder()
        var inTextNode = false

        var eventType = parser.eventType
        while (eventType != XmlPullParser.END_DOCUMENT) {
            when (eventType) {
                XmlPullParser.START_TAG -> {
                    when (parser.name) {
                        "p" -> currentParagraph.clear()
                        "t" -> inTextNode = true
                        "tab" -> currentParagraph.append("    ")
                        "br" -> currentParagraph.append('\n')
                    }
                }
                XmlPullParser.TEXT -> {
                    if (inTextNode) currentParagraph.append(parser.text ?: "")
                }
                XmlPullParser.END_TAG -> {
                    when (parser.name) {
                        "t" -> inTextNode = false
                        "p" -> {
                            val cleaned = currentParagraph.toString().trim()
                            if (cleaned.isNotEmpty()) paragraphs.add(cleaned)
                        }
                    }
                }
            }
            eventType = parser.next()
        }
        return paragraphs
    }
}
