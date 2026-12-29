package com.learvexa.nativeapp.nativeos

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.ByteArrayOutputStream
import java.io.File

object MediaExportHelper {
    fun decodeSampledBitmap(context: Context, uri: Uri, maxDim: Int = 1400): Bitmap? {
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, bounds)
            }
            var sample = 1
            while (bounds.outWidth / sample > maxDim || bounds.outHeight / sample > maxDim) {
                sample *= 2
            }
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, opts)
            }
        } catch (_: Exception) {
            null
        }
    }

    fun rotateBitmap90(src: Bitmap): Bitmap {
        val m = Matrix().apply { postRotate(90f) }
        return Bitmap.createBitmap(src, 0, 0, src.width, src.height, m, true)
    }

    fun applyDocumentFilter(src: Bitmap, filter: String): Bitmap {
        if (filter == "Original") return src
        val out = Bitmap.createBitmap(src.width, src.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val cm = when (filter) {
            "Grayscale" -> ColorMatrix().apply { setSaturation(0f) }
            "Magic Clean" -> ColorMatrix(
                floatArrayOf(
                    1.25f, 0f, 0f, 0f, -20f,
                    0f, 1.25f, 0f, 0f, -20f,
                    0f, 0f, 1.25f, 0f, -20f,
                    0f, 0f, 0f, 1f, 0f
                )
            )
            "B&W" -> {
                val gray = ColorMatrix().apply { setSaturation(0f) }
                val contrast = ColorMatrix(
                    floatArrayOf(
                        2.0f, 0f, 0f, 0f, -120f,
                        0f, 2.0f, 0f, 0f, -120f,
                        0f, 0f, 2.0f, 0f, -120f,
                        0f, 0f, 0f, 1f, 0f
                    )
                )
                gray.postConcat(contrast)
                gray
            }
            else -> ColorMatrix()
        }
        paint.colorFilter = ColorMatrixColorFilter(cm)
        canvas.drawBitmap(src, 0f, 0f, paint)
        return out
    }

    fun bitmapsToPdfBytes(bitmaps: List<Bitmap>, jpegQuality: Int = 82): ByteArray {
        val doc = PdfDocument()
        try {
            val a4W = 595
            val a4H = 842
            bitmaps.forEachIndexed { idx, raw ->
                val scaledBytes = ByteArrayOutputStream()
                raw.compress(Bitmap.CompressFormat.JPEG, jpegQuality.coerceIn(25, 95), scaledBytes)
                val decoded = BitmapFactory.decodeByteArray(scaledBytes.toByteArray(), 0, scaledBytes.size()) ?: raw

                val pageInfo = PdfDocument.PageInfo.Builder(a4W, a4H, idx + 1).create()
                val page = doc.startPage(pageInfo)
                val canvas = page.canvas
                canvas.drawColor(Color.WHITE)

                val margin = 20
                val availW = a4W - margin * 2
                val availH = a4H - margin * 2
                val ratio = minOf(
                    availW.toFloat() / decoded.width.coerceAtLeast(1),
                    availH.toFloat() / decoded.height.coerceAtLeast(1)
                )
                val drawW = (decoded.width * ratio).toInt()
                val drawH = (decoded.height * ratio).toInt()
                val left = (a4W - drawW) / 2
                val top = (a4H - drawH) / 2
                canvas.drawBitmap(decoded, null, Rect(left, top, left + drawW, top + drawH), null)

                doc.finishPage(page)
                if (decoded !== raw) decoded.recycle()
            }
            val out = ByteArrayOutputStream()
            doc.writeTo(out)
            return out.toByteArray()
        } finally {
            doc.close()
        }
    }

    fun getPdfPageCount(context: Context, uri: Uri): Int {
        return try {
            context.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
                PdfRenderer(pfd).use { renderer -> renderer.pageCount }
            } ?: 0
        } catch (_: Exception) {
            0
        }
    }

    fun renderPdfPage(context: Context, uri: Uri, pageIndex: Int, maxDim: Int = 1200): Bitmap? {
        return try {
            context.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
                PdfRenderer(pfd).use { renderer ->
                    if (pageIndex < 0 || pageIndex >= renderer.pageCount) return null
                    renderer.openPage(pageIndex).use { page ->
                        val ratio = minOf(
                            maxDim.toFloat() / page.width.coerceAtLeast(1),
                            maxDim.toFloat() / page.height.coerceAtLeast(1)
                        )
                        val w = (page.width * ratio).toInt().coerceAtLeast(1)
                        val h = (page.height * ratio).toInt().coerceAtLeast(1)
                        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(Color.WHITE)
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        bmp
                    }
                }
            }
        } catch (_: Exception) {
            null
        }
    }

    fun mergeOrCompressPdfs(
        context: Context,
        uris: List<Uri>,
        maxDim: Int = 1100,
        jpegQuality: Int = 72
    ): ByteArray? {
        val doc = PdfDocument()
        var pageNum = 1
        return try {
            uris.forEach { uri ->
                context.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
                    PdfRenderer(pfd).use { renderer ->
                        for (i in 0 until renderer.pageCount) {
                            renderer.openPage(i).use { page ->
                                val ratio = minOf(
                                    maxDim.toFloat() / page.width.coerceAtLeast(1),
                                    maxDim.toFloat() / page.height.coerceAtLeast(1)
                                )
                                val rw = (page.width * ratio).toInt().coerceAtLeast(1)
                                val rh = (page.height * ratio).toInt().coerceAtLeast(1)
                                val bmp = Bitmap.createBitmap(rw, rh, Bitmap.Config.ARGB_8888)
                                bmp.eraseColor(Color.WHITE)
                                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)

                                val buf = ByteArrayOutputStream()
                                bmp.compress(Bitmap.CompressFormat.JPEG, jpegQuality.coerceIn(20, 95), buf)
                                bmp.recycle()
                                val compressed = BitmapFactory.decodeByteArray(buf.toByteArray(), 0, buf.size())

                                val info = PdfDocument.PageInfo.Builder(page.width, page.height, pageNum++).create()
                                val outPage = doc.startPage(info)
                                outPage.canvas.drawColor(Color.WHITE)
                                if (compressed != null) {
                                    outPage.canvas.drawBitmap(compressed, null, Rect(0, 0, page.width, page.height), null)
                                    compressed.recycle()
                                }
                                doc.finishPage(outPage)
                            }
                        }
                    }
                }
            }
            if (pageNum == 1) return null
            val out = ByteArrayOutputStream()
            doc.writeTo(out)
            out.toByteArray()
        } catch (_: Exception) {
            null
        } finally {
            doc.close()
        }
    }

    fun compressImageToTargetKb(
        src: Bitmap,
        targetW: Int,
        targetH: Int,
        maxKb: Int
    ): ByteArray {
        val scaled = Bitmap.createScaledBitmap(src, targetW.coerceAtLeast(50), targetH.coerceAtLeast(50), true)
        val maxBytes = maxKb.coerceAtLeast(5) * 1024
        var low = 10
        var high = 95
        var best = ByteArray(0)
        while (low <= high) {
            val mid = (low + high) / 2
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, mid, out)
            val bytes = out.toByteArray()
            if (bytes.size <= maxBytes) {
                best = bytes
                low = mid + 1
            } else {
                high = mid - 1
            }
        }
        if (best.isEmpty()) {
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 10, out)
            best = out.toByteArray()
        }
        if (scaled !== src) scaled.recycle()
        return best
    }

    fun writeToUri(context: Context, uri: Uri, bytes: ByteArray): Boolean {
        return try {
            context.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
            true
        } catch (_: Exception) {
            false
        }
    }

    fun shareBytes(context: Context, bytes: ByteArray, fileName: String, mimeType: String) {
        try {
            val dir = File(context.cacheDir, "exports").apply { mkdirs() }
            val file = File(dir, fileName)
            file.writeBytes(bytes)
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = mimeType
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(intent, "Share $fileName").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chooser)
        } catch (_: Exception) {
        }
    }
}
