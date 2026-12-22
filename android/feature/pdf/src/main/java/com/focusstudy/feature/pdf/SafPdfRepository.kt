package com.focusstudy.feature.pdf

import android.content.Context
import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor

/**
 * Local-only PDF repository using Android Storage Access Framework (SAF)
 * and native android.graphics.pdf.PdfRenderer.
 */
class SafPdfRepository(private val context: Context) {

    fun openPageCount(uri: Uri): Int {
        val pfd: ParcelFileDescriptor = context.contentResolver.openFileDescriptor(uri, "r")
            ?: throw IllegalStateException("Unable to open local PDF file descriptor")
        pfd.use { descriptor ->
            PdfRenderer(descriptor).use { renderer ->
                return renderer.pageCount
            }
        }
    }

    fun renderPage(uri: Uri, pageIndex: Int, widthPx: Int): Bitmap {
        val pfd = context.contentResolver.openFileDescriptor(uri, "r")
            ?: throw IllegalStateException("Unable to open local PDF file descriptor")
        pfd.use { descriptor ->
            PdfRenderer(descriptor).use { renderer ->
                renderer.openPage(pageIndex).use { page ->
                    val heightPx = (widthPx.toFloat() / page.width * page.height).toInt()
                    val bitmap = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    return bitmap
                }
            }
        }
    }
}
