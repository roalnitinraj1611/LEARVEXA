package com.learvexa.nativeapp.ui.screens

import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.RotateRight
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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
import com.learvexa.nativeapp.ui.theme.DangerRed
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun ScannerScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val colors = MaterialTheme.colorScheme

    var pages by remember { mutableStateOf<List<Bitmap>>(emptyList()) }
    var filterName by remember { mutableStateOf("Magic Clean") }
    var status by remember { mutableStateOf<String?>(null) }
    var pendingPdf by remember { mutableStateOf<ByteArray?>(null) }

    val savePdfLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/pdf")
    ) { uri ->
        val bytes = pendingPdf
        if (uri != null && bytes != null) {
            val ok = MediaExportHelper.writeToUri(context, uri, bytes)
            status = if (ok) "Scanned PDF saved (${bytes.size / 1024} KB)" else "Save failed"
        }
    }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicturePreview()
    ) { bmp ->
        if (bmp != null) {
            pages = pages + bmp
            status = "Captured page ${pages.size}"
        }
    }

    val galleryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        if (uris.isNotEmpty()) {
            scope.launch {
                val loaded = withContext(Dispatchers.IO) {
                    uris.mapNotNull { MediaExportHelper.decodeSampledBitmap(context, it, 1400) }
                }
                pages = pages + loaded
                status = "Added ${loaded.size} page(s)"
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, contentDescription = "Back")
            }
            Column {
                Text(
                    "Document Scanner",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text("Scan, filter, rotate & export multi-page PDF", fontSize = 11.sp, color = colors.onSurfaceVariant)
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = { cameraLauncher.launch(null) },
                colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.CameraAlt, null)
                Text("  Camera", fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = { galleryLauncher.launch(arrayOf("image/*")) },
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.PhotoLibrary, null)
                Text("  Gallery")
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf("Magic Clean", "B&W", "Grayscale", "Original").forEach { f ->
                FilterChip(
                    selected = filterName == f,
                    onClick = { filterName = f },
                    label = { Text(f, fontSize = 11.sp) }
                )
            }
        }

        status?.let {
            Text(it, fontSize = 12.sp, color = colors.primary, fontWeight = FontWeight.SemiBold)
        }

        if (pages.isEmpty()) {
            Surface(
                color = colors.surface,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, colors.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("No scanned pages yet", fontWeight = FontWeight.Bold, color = colors.onSurface)
                    Text("Tap Camera or Gallery to scan notes & documents.", fontSize = 12.sp, color = colors.onSurfaceVariant)
                }
            }
        } else {
            pages.forEachIndexed { idx, raw ->
                val preview = remember(raw, filterName) {
                    MediaExportHelper.applyDocumentFilter(raw, filterName)
                }
                Surface(
                    color = colors.surface,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, colors.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Page ${idx + 1}", fontWeight = FontWeight.Bold, color = colors.onSurface)
                            Row {
                                IconButton(onClick = {
                                    pages = pages.toMutableList().also { list ->
                                        list[idx] = MediaExportHelper.rotateBitmap90(list[idx])
                                    }
                                }) { Icon(Icons.Default.RotateRight, contentDescription = "Rotate") }
                                IconButton(onClick = {
                                    pages = pages.filterIndexed { i, _ -> i != idx }
                                }) { Icon(Icons.Default.Delete, contentDescription = "Delete", tint = DangerRed) }
                            }
                        }
                        Image(
                            bitmap = preview.asImageBitmap(),
                            contentDescription = "Scanned page ${idx + 1}",
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }

            Button(
                onClick = {
                    scope.launch {
                        val bytes = withContext(Dispatchers.IO) {
                            val pairs = pages.map { raw -> raw to MediaExportHelper.applyDocumentFilter(raw, filterName) }
                            try {
                                MediaExportHelper.bitmapsToPdfBytes(pairs.map { it.second }, 84)
                            } finally {
                                pairs.forEach { (raw, proc) ->
                                    if (proc !== raw && !proc.isRecycled) proc.recycle()
                                }
                            }
                        }
                        pendingPdf = bytes
                        status = "PDF ready (${bytes.size / 1024} KB)"
                        savePdfLauncher.launch("LEARVEXA_Scan.pdf")
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
            ) {
                Text("Export ${pages.size} Page(s) as PDF", fontWeight = FontWeight.Bold)
            }

            pendingPdf?.let { bytes ->
                OutlinedButton(
                    onClick = { MediaExportHelper.shareBytes(context, bytes, "LEARVEXA_Scan.pdf", "application/pdf") },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.Share, null)
                    Text("  Share Scanned PDF")
                }
            }
        }
        Spacer(Modifier.height(14.dp))
    }
}
