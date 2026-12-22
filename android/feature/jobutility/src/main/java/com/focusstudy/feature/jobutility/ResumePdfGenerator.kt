package com.focusstudy.feature.jobutility

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.print.PrintAttributes
import android.print.PrintManager
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

enum class ResumeTemplateId(val displayName: String) {
    PROFESSIONAL_SIMPLE("Professional Simple"),
    MODERN_PROFESSIONAL("Modern Professional"),
    GOVERNMENT_JOB("Government Job Resume"),
    FRESHER("Fresher Resume"),
    EXPERIENCED("Experienced Candidate Resume")
}

data class EducationRow(
    val level: String = "",
    val boardOrUniversity: String = "",
    val passingYear: String = "",
    val percentageOrGrade: String = ""
)

data class ExperienceRow(
    val organization: String = "",
    val role: String = "",
    val duration: String = "",
    val summary: String = ""
)

data class ResumeDraft(
    val profileTitle: String = "",
    val template: ResumeTemplateId = ResumeTemplateId.GOVERNMENT_JOB,
    val fullName: String = "",
    val mobile: String = "",
    val email: String = "",
    val address: String = "",
    val careerObjective: String = "",
    val educations: List<EducationRow> = emptyList(),
    val computerSkills: String = "",
    val certifications: String = "",
    val experiences: List<ExperienceRow> = emptyList(),
    val languagesKnown: String = "",
    val achievements: String = "",
    val declarationText: String = "",
    val signatureName: String = "",
    val declarationDate: String = "",
    val declarationPlace: String = ""
)

/**
 * Generates clean, A4 (595x842 pt) multi-page PDFs natively on-device using android.graphics.pdf.PdfDocument.
 * Never fabricates personal details: blank fields are omitted cleanly.
 */
object ResumePdfGenerator {
    private const val A4_WIDTH_PT = 595
    private const val A4_HEIGHT_PT = 842
    private const val MARGIN_PT = 44f

    fun generateA4Pdf(draft: ResumeDraft, outputFile: File): File {
        val document = PdfDocument()
        val contentWidth = (A4_WIDTH_PT - MARGIN_PT * 2).toInt()

        var pageNumber = 1
        var page = document.startPage(PdfDocument.PageInfo.Builder(A4_WIDTH_PT, A4_HEIGHT_PT, pageNumber).create())
        var canvas = page.canvas
        var cursorY = MARGIN_PT

        val accentColor = when (draft.template) {
            ResumeTemplateId.MODERN_PROFESSIONAL -> Color.rgb(16, 120, 96)
            ResumeTemplateId.GOVERNMENT_JOB -> Color.rgb(20, 45, 90)
            ResumeTemplateId.EXPERIENCED -> Color.rgb(30, 41, 59)
            else -> Color.rgb(15, 23, 42)
        }

        val namePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = accentColor
            textSize = 20f
            typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
        }
        val sectionPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = accentColor
            textSize = 11.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val bodyPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(30, 30, 30)
            textSize = 10f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val dividerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(203, 213, 225)
            strokeWidth = 1f
        }

        fun ensureSpace(neededHeight: Float) {
            if (cursorY + neededHeight > A4_HEIGHT_PT - MARGIN_PT) {
                document.finishPage(page)
                pageNumber += 1
                page = document.startPage(PdfDocument.PageInfo.Builder(A4_WIDTH_PT, A4_HEIGHT_PT, pageNumber).create())
                canvas = page.canvas
                cursorY = MARGIN_PT
            }
        }

        fun drawWrapped(text: String, paint: TextPaint, extraSpacing: Float = 6f) {
            if (text.isBlank()) return
            val layout = StaticLayout.Builder
                .obtain(text, 0, text.length, paint, contentWidth)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setLineSpacing(2f, 1.15f)
                .build()
            ensureSpace(layout.height + extraSpacing)
            canvas.save()
            canvas.translate(MARGIN_PT, cursorY)
            layout.draw(canvas)
            canvas.restore()
            cursorY += layout.height + extraSpacing
        }

        fun drawSectionHeader(title: String) {
            ensureSpace(28f)
            cursorY += 4f
            canvas.drawText(title.uppercase(), MARGIN_PT, cursorY + 11f, sectionPaint)
            cursorY += 16f
            canvas.drawLine(MARGIN_PT, cursorY, A4_WIDTH_PT - MARGIN_PT, cursorY, dividerPaint)
            cursorY += 8f
        }

        // Header block (only populated fields)
        if (draft.fullName.isNotBlank()) {
            drawWrapped(draft.fullName.trim(), namePaint, 4f)
        }
        val contactParts = listOf(draft.mobile, draft.email, draft.address)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
        if (contactParts.isNotEmpty()) {
            drawWrapped(contactParts.joinToString("  |  "), bodyPaint, 10f)
        }

        if (draft.careerObjective.isNotBlank()) {
            drawSectionHeader("Career Objective")
            drawWrapped(draft.careerObjective.trim(), bodyPaint)
        }

        val validEdu = draft.educations.filter {
            it.level.isNotBlank() || it.boardOrUniversity.isNotBlank() || it.passingYear.isNotBlank() || it.percentageOrGrade.isNotBlank()
        }
        if (validEdu.isNotEmpty()) {
            drawSectionHeader("Educational Qualifications")
            validEdu.forEach { edu ->
                val line = listOf(edu.level, edu.boardOrUniversity, edu.passingYear, edu.percentageOrGrade)
                    .map { it.trim() }
                    .filter { it.isNotEmpty() }
                    .joinToString(" — ")
                drawWrapped("• $line", bodyPaint, 4f)
            }
        }

        if (draft.computerSkills.isNotBlank() || draft.certifications.isNotBlank()) {
            drawSectionHeader("Computer Skills & Certifications")
            if (draft.computerSkills.isNotBlank()) drawWrapped("Skills: ${draft.computerSkills.trim()}", bodyPaint, 4f)
            if (draft.certifications.isNotBlank()) drawWrapped("Certifications: ${draft.certifications.trim()}", bodyPaint, 6f)
        }

        val validExp = draft.experiences.filter {
            it.organization.isNotBlank() || it.role.isNotBlank() || it.summary.isNotBlank()
        }
        if (validExp.isNotEmpty()) {
            drawSectionHeader("Work Experience")
            validExp.forEach { exp ->
                val heading = listOf(exp.role, exp.organization, exp.duration)
                    .map { it.trim() }
                    .filter { it.isNotEmpty() }
                    .joinToString(" · ")
                if (heading.isNotEmpty()) drawWrapped(heading, bodyPaint, 2f)
                if (exp.summary.isNotBlank()) drawWrapped(exp.summary.trim(), bodyPaint, 6f)
            }
        }

        if (draft.achievements.isNotBlank()) {
            drawSectionHeader("Achievements")
            drawWrapped(draft.achievements.trim(), bodyPaint)
        }

        if (draft.languagesKnown.isNotBlank()) {
            drawSectionHeader("Languages Known")
            drawWrapped(draft.languagesKnown.trim(), bodyPaint)
        }

        if (draft.declarationText.isNotBlank() || draft.signatureName.isNotBlank()) {
            drawSectionHeader("Declaration")
            if (draft.declarationText.isNotBlank()) {
                drawWrapped(draft.declarationText.trim(), bodyPaint, 10f)
            }
            val meta = listOfNotNull(
                draft.declarationPlace.takeIf { it.isNotBlank() }?.let { "Place: $it" },
                draft.declarationDate.takeIf { it.isNotBlank() }?.let { "Date: $it" }
            ).joinToString("    ")
            if (meta.isNotEmpty()) drawWrapped(meta, bodyPaint, 8f)
            if (draft.signatureName.isNotBlank()) {
                drawWrapped("Signature: ${draft.signatureName.trim()}", bodyPaint, 4f)
            }
        }

        document.finishPage(page)
        outputFile.parentFile?.mkdirs()
        FileOutputStream(outputFile).use { out ->
            document.writeTo(out)
        }
        document.close()
        return outputFile
    }

    fun printPdfFile(context: Context, pdfFile: File, jobName: String) {
        val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
        val adapter = SimplePdfFilePrintAdapter(pdfFile)
        printManager.print(jobName, adapter, PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
    }

    fun sharePdfFile(context: Context, pdfFile: File, title: String) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", pdfFile)
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, title)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Share $title"))
    }
}
