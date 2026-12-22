package com.focusstudy.feature.jobutility

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import kotlin.math.roundToInt

data class KbCompressionResult(
    val outputFile: File,
    val originalBytes: Long,
    val compressedBytes: Int,
    val qualityUsed: Int,
    val reachedTarget: Boolean,
    val warningMessage: String?
)

/**
 * Pure offline Android Bitmap / Canvas / PdfDocument processors for:
 * - Photo Resize & Crop/Rotate
 * - Binary-search Photo KB Compression (with honest target reporting)
 * - Natural Photo Enhancement (identity preserving)
 * - Signature Cleaner (white background & ink contrast)
 * - Two or More Photos onto One A4 Sheet (Vertical / Horizontal, PDF or JPG/PNG)
 */
object ImageProcessorUtils {

    fun cropRotateAndResize(
        source: Bitmap,
        cropNormalized: Boolean = false,
        cropWidthRatio: Float = 1f,
        cropHeightRatio: Float = 1f,
        rotateDegrees: Float = 0f,
        targetWidthPx: Int,
        targetHeightPx: Int
    ): Bitmap {
        val rotated = if (rotateDegrees % 360f != 0f) {
            val matrix = Matrix().apply { postRotate(rotateDegrees) }
            Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
        } else {
            source
        }

        val cropped = if (cropNormalized && (cropWidthRatio < 1f || cropHeightRatio < 1f)) {
            val cw = (rotated.width * cropWidthRatio.coerceIn(0.1f, 1f)).roundToInt()
            val ch = (rotated.height * cropHeightRatio.coerceIn(0.1f, 1f)).roundToInt()
            val x = ((rotated.width - cw) / 2).coerceAtLeast(0)
            val y = ((rotated.height - ch) / 2).coerceAtLeast(0)
            Bitmap.createBitmap(rotated, x, y, cw, ch)
        } else {
            rotated
        }

        return Bitmap.createScaledBitmap(
            cropped,
            targetWidthPx.coerceIn(16, 6000),
            targetHeightPx.coerceIn(16, 6000),
            true
        )
    }

    /**
     * Compresses [bitmap] to JPEG as close to [targetKb] as possible via binary search on quality 8..96.
     * Never silently lies if target KB cannot be achieved at current pixel dimensions.
     */
    fun compressToTargetKb(
        bitmap: Bitmap,
        originalBytes: Long,
        targetKb: Int,
        outputFile: File
    ): KbCompressionResult {
        val targetBytes = (targetKb.coerceAtLeast(1)) * 1024
        var low = 8
        var high = 96
        var bestBytes: ByteArray? = null
        var bestQuality = low

        while (low <= high) {
            val mid = (low + high) / 2
            val baos = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, mid, baos)
            val candidate = baos.toByteArray()
            if (candidate.size <= targetBytes) {
                bestBytes = candidate
                bestQuality = mid
                low = mid + 1
            } else {
                high = mid - 1
            }
        }

        val finalBytes: ByteArray
        val reached: Boolean
        val usedQuality: Int
        val warning: String?

        if (bestBytes != null) {
            finalBytes = bestBytes
            usedQuality = bestQuality
            reached = true
            warning = null
        } else {
            val minBaos = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 8, minBaos)
            finalBytes = minBaos.toByteArray()
            usedQuality = 8
            reached = finalBytes.size <= targetBytes
            warning = if (!reached) {
                "Even at minimum JPEG quality (8%), output is ${finalBytes.size / 1024} KB vs target $targetKb KB. Reduce pixel dimensions first."
            } else null
        }

        outputFile.parentFile?.mkdirs()
        FileOutputStream(outputFile).use { it.write(finalBytes) }

        return KbCompressionResult(
            outputFile = outputFile,
            originalBytes = originalBytes,
            compressedBytes = finalBytes.size,
            qualityUsed = usedQuality,
            reachedTarget = reached,
            warningMessage = warning
        )
    }

    /**
     * Identity-preserving brightness, contrast, clarity, and natural saturation tuning.
     */
    fun enhanceNaturalPhoto(
        source: Bitmap,
        brightnessOffset: Float, // -80f .. +80f
        contrastFactor: Float,   // 0.6f .. 1.6f
        saturationFactor: Float  // 0.7f .. 1.3f
    ): Bitmap {
        val output = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val satMatrix = ColorMatrix().apply { setSaturation(saturationFactor) }
        val translate = brightnessOffset + (1f - contrastFactor) * 128f
        val bcMatrix = ColorMatrix(
            floatArrayOf(
                contrastFactor, 0f, 0f, 0f, translate,
                0f, contrastFactor, 0f, 0f, translate,
                0f, 0f, contrastFactor, 0f, translate,
                0f, 0f, 0f, 1f, 0f
            )
        )
        satMatrix.postConcat(bcMatrix)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            colorFilter = ColorMatrixColorFilter(satMatrix)
        }
        canvas.drawBitmap(source, 0f, 0f, paint)
        return output
    }

    /**
     * Cleans scanned signature onto pure white background while preserving dark ink strokes.
     */
    fun processSignatureOnWhite(
        source: Bitmap,
        targetWidthPx: Int,
        targetHeightPx: Int,
        pureWhiteBackground: Boolean,
        whiteThreshold: Int = 185
    ): Bitmap {
        val scaled = Bitmap.createScaledBitmap(
            source,
            targetWidthPx.coerceIn(32, 3000),
            targetHeightPx.coerceIn(16, 3000),
            true
        )
        if (!pureWhiteBackground) return scaled

        val width = scaled.width
        val height = scaled.height
        val pixels = IntArray(width * height)
        scaled.getPixels(pixels, 0, width, 0, 0, width, height)

        for (i in pixels.indices) {
            val c = pixels[i]
            val lum = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000
            pixels[i] = if (lum >= whiteThreshold) {
                Color.WHITE
            } else {
                val darkened = (lum * 0.72f).toInt().coerceIn(0, 255)
                Color.rgb(darkened, darkened, (darkened + 12).coerceAtMost(255))
            }
        }
        val clean = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        clean.setPixels(pixels, 0, width, 0, 0, width, height)
        return clean
    }

    /**
     * Combines 2 or more photos onto one crisp white A4 sheet (595x842 pt for portrait or 842x595 for landscape).
     */
    fun combinePhotosOnOneA4Pdf(
        photos: List<Bitmap>,
        verticalLayout: Boolean,
        portraitOrientation: Boolean,
        marginPt: Float,
        spacingPt: Float,
        imageScale: Float,
        outputFile: File
    ): File {
        require(photos.isNotEmpty()) { "Select at least one photo for the A4 sheet." }
        val pageWidth = if (portraitOrientation) 595 else 842
        val pageHeight = if (portraitOrientation) 842 else 595

        val document = PdfDocument()
        val page = document.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, 1).create())
        val canvas = page.canvas
        canvas.drawColor(Color.WHITE)

        val count = photos.size
        val usableW = (pageWidth - marginPt * 2).coerceAtLeast(40f)
        val usableH = (pageHeight - marginPt * 2).coerceAtLeast(40f)
        val scale = imageScale.coerceIn(0.3f, 1f)

        photos.forEachIndexed { idx, bmp ->
            val cellW: Float
            val cellH: Float
            val cellLeft: Float
            val cellTop: Float

            if (verticalLayout) {
                cellW = usableW
                cellH = (usableH - spacingPt * (count - 1)) / count
                cellLeft = marginPt
                cellTop = marginPt + idx * (cellH + spacingPt)
            } else {
                cellW = (usableW - spacingPt * (count - 1)) / count
                cellH = usableH
                cellLeft = marginPt + idx * (cellW + spacingPt)
                cellTop = marginPt
            }

            val ratio = minOf((cellW * scale) / bmp.width, (cellH * scale) / bmp.height)
            val drawW = (bmp.width * ratio).roundToInt()
            val drawH = (bmp.height * ratio).roundToInt()
            val left = (cellLeft + (cellW - drawW) / 2f).roundToInt()
            val top = (cellTop + (cellH - drawH) / 2f).roundToInt()

            val destRect = Rect(left, top, left + drawW, top + drawH)
            canvas.drawBitmap(bmp, null, destRect, Paint(Paint.FILTER_BITMAP_FLAG))
        }

        document.finishPage(page)
        outputFile.parentFile?.mkdirs()
        FileOutputStream(outputFile).use { document.writeTo(it) }
        document.close()
        return outputFile
    }
}
