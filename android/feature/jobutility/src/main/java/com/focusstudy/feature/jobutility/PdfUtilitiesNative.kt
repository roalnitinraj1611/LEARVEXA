package com.focusstudy.feature.jobutility

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.multipdf.PDFMergerUtility
import com.tom_roush.pdfbox.pdmodel.PDDocument
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import kotlin.math.roundToInt

/**
 * Offline Image -> Multi-page A4 PDF and PDF Utility operations (Merge, Split, Extract, Reorder, Rotate, Compress, Pages to JPG)
 * powered by native Android PdfDocument/PdfRenderer and TomRoush pdfbox-android.
 */
object PdfUtilitiesNative {

    fun ensurePdfBoxInitialized(context: Context) {
        PDFBoxResourceLoader.init(context.applicationContext)
    }

    fun imagesToA4Pdf(
        images: List<Bitmap>,
        portraitOrientation: Boolean,
        marginPt: Float,
        fitContain: Boolean,
        outputFile: File
    ): File {
        require(images.isNotEmpty()) { "Select at least one image." }
        val pageWidth = if (portraitOrientation) 595 else 842
        val pageHeight = if (portraitOrientation) 842 else 595

        val document = PdfDocument()
        images.forEachIndexed { idx, bmp ->
            val page = document.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, idx + 1).create())
            val canvas = page.canvas
            canvas.drawColor(Color.WHITE)

            val usableW = (pageWidth - marginPt * 2).coerceAtLeast(24f)
            val usableH = (pageHeight - marginPt * 2).coerceAtLeast(24f)
            val ratio = if (fitContain) {
                minOf(usableW / bmp.width, usableH / bmp.height)
            } else {
                maxOf(usableW / bmp.width, usableH / bmp.height)
            }

            val drawW = (bmp.width * ratio).roundToInt()
            val drawH = (bmp.height * ratio).roundToInt()
            val left = ((pageWidth - drawW) / 2f).roundToInt()
            val top = ((pageHeight - drawH) / 2f).roundToInt()
            canvas.drawBitmap(bmp, null, Rect(left, top, left + drawW, top + drawH), Paint(Paint.FILTER_BITMAP_FLAG))
            document.finishPage(page)
        }

        outputFile.parentFile?.mkdirs()
        FileOutputStream(outputFile).use { document.writeTo(it) }
        document.close()
        return outputFile
    }

    fun mergePdfs(context: Context, inputUris: List<Uri>, outputFile: File): File {
        ensurePdfBoxInitialized(context)
        require(inputUris.size >= 2) { "Select at least 2 PDF files to merge." }
        outputFile.parentFile?.mkdirs()
        val merger = PDFMergerUtility()
        merger.destinationFileName = outputFile.absolutePath
        inputUris.forEach { uri ->
            context.contentResolver.openInputStream(uri)?.let { merger.addSource(it) }
        }
        merger.mergeDocuments(MemoryUsageSetting.setupTempFileOnly())
        return outputFile
    }

    /**
     * Extracts and/or reorders 1-based page indices (e.g., [3, 1, 2]) into a new offline PDF.
     */
    fun extractOrReorderPages(
        context: Context,
        sourceUri: Uri,
        oneBasedPages: List<Int>,
        outputFile: File
    ): File {
        ensurePdfBoxInitialized(context)
        context.contentResolver.openInputStream(sourceUri)?.use { stream ->
            PDDocument.load(stream).use { src ->
                PDDocument().use { dst ->
                    oneBasedPages.forEach { pageNum ->
                        val idx = pageNum - 1
                        if (idx in 0 until src.numberOfPages) {
                            dst.importPage(src.getPage(idx))
                        }
                    }
                    outputFile.parentFile?.mkdirs()
                    dst.save(outputFile)
                }
            }
        }
        return outputFile
    }

    fun rotatePages(
        context: Context,
        sourceUri: Uri,
        targetOneBasedPages: Set<Int>,
        deltaDegrees: Int,
        outputFile: File
    ): File {
        ensurePdfBoxInitialized(context)
        context.contentResolver.openInputStream(sourceUri)?.use { stream ->
            PDDocument.load(stream).use { doc ->
                for (idx in 0 until doc.numberOfPages) {
                    if (targetOneBasedPages.isEmpty() || (idx + 1) in targetOneBasedPages) {
                        val page = doc.getPage(idx)
                        page.rotation = (page.rotation + deltaDegrees) % 360
                    }
                }
                outputFile.parentFile?.mkdirs()
                doc.save(outputFile)
            }
        }
        return outputFile
    }

    /**
     * Renders every PDF page to JPEG images locally using native Android PdfRenderer.
     */
    fun pdfPagesToJpegFiles(
        context: Context,
        sourceUri: Uri,
        outputDir: File,
        scaleWidthPx: Int = 1440,
        jpegQuality: Int = 88
    ): List<File> {
        val resultFiles = mutableListOf<File>()
        outputDir.mkdirs()

        context.contentResolver.openFileDescriptor(sourceUri, "r")?.use { pfd ->
            PdfRenderer(pfd).use { renderer ->
                for (i in 0 until renderer.pageCount) {
                    renderer.openPage(i).use { page ->
                        val height = ((scaleWidthPx.toFloat() / page.width) * page.height).roundToInt().coerceAtLeast(1)
                        val bitmap = Bitmap.createBitmap(scaleWidthPx, height, Bitmap.Config.ARGB_8888)
                        val canvas = android.graphics.Canvas(bitmap)
                        canvas.drawColor(Color.WHITE)
                        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

                        val outFile = File(outputDir, "page_${i + 1}.jpg")
                        FileOutputStream(outFile).use { fos ->
                            bitmap.compress(Bitmap.CompressFormat.JPEG, jpegQuality.coerceIn(20, 95), fos)
                        }
                        bitmap.recycle()
                        resultFiles.add(outFile)
                    }
                }
            }
        }
        return resultFiles
    }
}

class SimplePdfFilePrintAdapter(private val pdfFile: File) : PrintDocumentAdapter() {
    override fun onLayout(
        oldAttributes: PrintAttributes?,
        newAttributes: PrintAttributes?,
        cancellationSignal: CancellationSignal?,
        callback: LayoutResultCallback?,
        extras: Bundle?
    ) {
        if (cancellationSignal?.isCanceled == true) {
            callback?.onLayoutCancelled()
            return
        }
        val info = PrintDocumentInfo.Builder(pdfFile.name)
            .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
            .build()
        callback?.onLayoutFinished(info, true)
    }

    override fun onWrite(
        pages: Array<out PageRange>?,
        destination: ParcelFileDescriptor?,
        cancellationSignal: CancellationSignal?,
        callback: WriteResultCallback?
    ) {
        if (destination == null) {
            callback?.onWriteFailed("Missing print destination file descriptor")
            return
        }
        try {
            FileInputStream(pdfFile).use { input ->
                FileOutputStream(destination.fileDescriptor).use { output ->
                    input.copyTo(output)
                }
            }
            callback?.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
        } catch (e: Exception) {
            callback?.onWriteFailed(e.message)
        }
    }
}
