package com.learvexa.nativeapp.ui.screens

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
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
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.nativeos.MediaExportHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

@Composable
fun PdfToolsScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val colors = MaterialTheme.colorScheme

    var tab by remember { mutableIntStateOf(0) } // 0=Img->PDF, 1=Merge/Compress, 2=Viewer
    var status by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var pendingSaveBytes by remember { mutableStateOf<ByteArray?>(null) }

    // Img -> PDF
    var imageUris by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var imgQuality by remember { mutableIntStateOf(80) }

    // Merge / Compress
    var pdfUris by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var compressQuality by remember { mutableIntStateOf(65) }

    // Viewer
    var viewerUri by remember { mutableStateOf<Uri?>(null) }
    var viewerPageCount by remember { mutableIntStateOf(0) }
    var viewerPageIndex by remember { mutableIntStateOf(0) }
    var viewerBitmap by remember { mutableStateOf<Bitmap?>(null) }

    val savePdfLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/pdf")
    ) { outUri ->
        val bytes = pendingSaveBytes
        if (outUri != null && bytes != null) {
            val ok = MediaExportHelper.writeToUri(context, outUri, bytes)
            status = if (ok) "PDF saved (${bytes.size / 1024} KB)" else "Failed to save PDF"
        }
    }

    val pickImagesLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        if (uris.isNotEmpty()) {
            imageUris = uris
            status = "${uris.size} image(s) selected"
        }
    }

    val pickPdfsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        if (uris.isNotEmpty()) {
            pdfUris = uris
            status = "${uris.size} PDF(s) selected"
        }
    }

    val pickViewerPdfLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            viewerUri = uri
            viewerPageIndex = 0
            scope.launch {
                val count = withContext(Dispatchers.IO) { MediaExportHelper.getPdfPageCount(context, uri) }
                viewerPageCount = count
                viewerBitmap = if (count > 0) {
                    withContext(Dispatchers.IO) { MediaExportHelper.renderPdfPage(context, uri, 0) }
                } else null
                status = if (count > 0) "Loaded $count page(s)" else "Could not open PDF"
            }
        }
    }

    fun loadViewerPage(idx: Int) {
        val uri = viewerUri ?: return
        viewerPageIndex = idx
        scope.launch {
            viewerBitmap = withContext(Dispatchers.IO) { MediaExportHelper.renderPdfPage(context, uri, idx) }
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
                    "PDF Studio",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text("100% offline native Android PDF tools", fontSize = 11.sp, color = colors.onSurfaceVariant)
            }
        }

        Spacer(Modifier.height(8.dp))
        TabRow(selectedTabIndex = tab, containerColor = colors.background) {
            Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Img → PDF", fontSize = 12.sp) })
            Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Merge/Size", fontSize = 12.sp) })
            Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("Viewer", fontSize = 12.sp) })
        }
        Spacer(Modifier.height(12.dp))

        status?.let { msg ->
            Surface(
                color = colors.primary.copy(alpha = 0.12f),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp)
            ) {
                Text(msg, fontSize = 12.sp, color = colors.primary, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(10.dp))
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (tab) {
                0 -> {
                    OutlinedButton(
                        onClick = { pickImagesLauncher.launch(arrayOf("image/*")) },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            if (imageUris.isEmpty()) "Select Images (JPG / PNG)"
                            else "Selected ${imageUris.size} Image(s) · Change"
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Quality:", fontSize = 12.sp, color = colors.onSurfaceVariant)
                        listOf("Small" to 55, "Balanced" to 78, "High" to 92).forEach { (lbl, q) ->
                            FilterChip(
                                selected = imgQuality == q,
                                onClick = { imgQuality = q },
                                label = { Text(lbl, fontSize = 11.sp) }
                            )
                        }
                    }

                    Button(
                        onClick = {
                            if (imageUris.isEmpty() || busy) return@Button
                            busy = true
                            status = "Generating PDF…"
                            scope.launch {
                                val bytes = withContext(Dispatchers.IO) {
                                    val bmps = imageUris.mapNotNull { MediaExportHelper.decodeSampledBitmap(context, it, 1500) }
                                    try {
                                        if (bmps.isEmpty()) null else MediaExportHelper.bitmapsToPdfBytes(bmps, imgQuality)
                                    } finally {
                                        bmps.forEach { if (!it.isRecycled) it.recycle() }
                                    }
                                }
                                busy = false
                                if (bytes != null) {
                                    pendingSaveBytes = bytes
                                    status = "PDF ready (${bytes.size / 1024} KB)"
                                    savePdfLauncher.launch("LEARVEXA_Images.pdf")
                                } else {
                                    status = "Failed to build PDF"
                                }
                            }
                        },
                        enabled = imageUris.isNotEmpty() && !busy,
                        colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                    ) {
                        Text(if (busy) "Working…" else "Create & Save PDF", fontWeight = FontWeight.Bold)
                    }

                    pendingSaveBytes?.let { bytes ->
                        OutlinedButton(
                            onClick = { MediaExportHelper.shareBytes(context, bytes, "LEARVEXA_Images.pdf", "application/pdf") },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Share, null)
                            Text("  Share Generated PDF")
                        }
                    }
                }

                1 -> {
                    OutlinedButton(
                        onClick = { pickPdfsLauncher.launch(arrayOf("application/pdf")) },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            if (pdfUris.isEmpty()) "Select 1 or More PDFs"
                            else "Selected ${pdfUris.size} PDF(s) · Change"
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Size:", fontSize = 12.sp, color = colors.onSurfaceVariant)
                        listOf("Compact" to 45, "Balanced" to 65, "Clear" to 85).forEach { (lbl, q) ->
                            FilterChip(
                                selected = compressQuality == q,
                                onClick = { compressQuality = q },
                                label = { Text(lbl, fontSize = 11.sp) }
                            )
                        }
                    }

                    Button(
                        onClick = {
                            if (pdfUris.isEmpty() || busy) return@Button
                            busy = true
                            status = "Processing PDF…"
                            scope.launch {
                                val bytes = withContext(Dispatchers.IO) {
                                    MediaExportHelper.mergeOrCompressPdfs(
                                        context,
                                        pdfUris,
                                        maxDim = if (compressQuality <= 45) 850 else 1150,
                                        jpegQuality = compressQuality
                                    )
                                }
                                busy = false
                                if (bytes != null) {
                                    pendingSaveBytes = bytes
                                    status = "Done (${bytes.size / 1024} KB)"
                                    val outName = if (pdfUris.size > 1) "LEARVEXA_Merged.pdf" else "LEARVEXA_Compressed.pdf"
                                    savePdfLauncher.launch(outName)
                                } else {
                                    status = "Could not process PDF(s)"
                                }
                            }
                        },
                        enabled = pdfUris.isNotEmpty() && !busy,
                        colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                    ) {
                        Text(
                            if (busy) "Working…"
                            else if (pdfUris.size > 1) "Merge & Save PDF"
                            else "Compress & Save PDF",
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                2 -> {
                    OutlinedButton(
                        onClick = { pickViewerPdfLauncher.launch(arrayOf("application/pdf")) },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (viewerUri == null) "Open PDF File" else "Open Another PDF") }

                    val bmp = viewerBitmap
                    if (bmp != null && viewerPageCount > 0) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            IconButton(
                                onClick = { if (viewerPageIndex > 0) loadViewerPage(viewerPageIndex - 1) },
                                enabled = viewerPageIndex > 0
                            ) { Icon(Icons.Default.ChevronLeft, contentDescription = "Prev page") }
                            Text("Page ${viewerPageIndex + 1} of $viewerPageCount", fontWeight = FontWeight.Bold, color = colors.onSurface)
                            IconButton(
                                onClick = { if (viewerPageIndex < viewerPageCount - 1) loadViewerPage(viewerPageIndex + 1) },
                                enabled = viewerPageIndex < viewerPageCount - 1
                            ) { Icon(Icons.Default.ChevronRight, contentDescription = "Next page") }
                        }

                        Surface(
                            color = colors.surface,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Image(
                                bitmap = bmp.asImageBitmap(),
                                contentDescription = "PDF Page",
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(8.dp)
                            )
                        }

                        OutlinedButton(
                            onClick = {
                                val out = ByteArrayOutputStream()
                                bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
                                MediaExportHelper.shareBytes(
                                    context,
                                    out.toByteArray(),
                                    "LEARVEXA_Page_${viewerPageIndex + 1}.png",
                                    "image/png"
                                )
                            },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Share, null)
                            Text("  Share Current Page as PNG")
                        }
                    }
                }
            }
            Spacer(Modifier.height(14.dp))
        }
    }
}
