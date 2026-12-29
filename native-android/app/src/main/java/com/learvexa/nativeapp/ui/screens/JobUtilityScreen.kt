package com.learvexa.nativeapp.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.learvexa.nativeapp.nativeos.MediaExportHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.Period
import java.time.temporal.ChronoUnit

private data class PhotoPreset(val name: String, val w: Int, val h: Int, val maxKb: Int)

private val ExamPhotoPresets = listOf(
    PhotoPreset("SSC Photo", 350, 450, 50),
    PhotoPreset("SSC Sign", 400, 200, 20),
    PhotoPreset("UPSC Photo", 550, 550, 300),
    PhotoPreset("IBPS Photo", 200, 230, 50),
    PhotoPreset("Railway Photo", 320, 400, 70)
)

@Composable
fun JobUtilityScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val colors = MaterialTheme.colorScheme
    var tab by remember { mutableIntStateOf(0) } // 0=Photo Resizer, 1=Age Calc, 2=CGPA/%

    // Photo Resizer state
    var preset by remember { mutableStateOf(ExamPhotoPresets[0]) }
    var sourceBmp by remember { mutableStateOf<Bitmap?>(null) }
    var resultBytes by remember { mutableStateOf<ByteArray?>(null) }
    var status by remember { mutableStateOf<String?>(null) }

    val saveLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("image/jpeg")
    ) { uri ->
        val bytes = resultBytes
        if (uri != null && bytes != null) {
            val ok = MediaExportHelper.writeToUri(context, uri, bytes)
            status = if (ok) "Saved JPEG (${bytes.size / 1024} KB)" else "Save failed"
        }
    }

    val pickPhotoLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            status = "Processing image…"
            val activePreset = preset
            scope.launch {
                val res = withContext(Dispatchers.IO) {
                    val bmp = MediaExportHelper.decodeSampledBitmap(context, uri, 1600) ?: return@withContext null
                    val out = MediaExportHelper.compressImageToTargetKb(bmp, activePreset.w, activePreset.h, activePreset.maxKb)
                    bmp to out
                }
                if (res != null) {
                    sourceBmp = res.first
                    resultBytes = res.second
                    status = "Resized to ${activePreset.w}×${activePreset.h} · ${res.second.size / 1024} KB (limit ${activePreset.maxKb} KB)"
                } else {
                    status = "Could not open image"
                }
            }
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
                    "Job & Exam Utilities",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onBackground
                )
                Text("Photo/Sign KB resizer, Age & CGPA calculators", fontSize = 11.sp, color = colors.onSurfaceVariant)
            }
        }

        Spacer(Modifier.height(8.dp))
        TabRow(selectedTabIndex = tab, containerColor = colors.background) {
            Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Photo KB") })
            Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Age Calc") })
            Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("CGPA / %") })
        }
        Spacer(Modifier.height(12.dp))

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (tab) {
                0 -> {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ExamPhotoPresets.forEach { p ->
                            FilterChip(
                                selected = preset == p,
                                onClick = {
                                    preset = p
                                    sourceBmp?.let { bmp ->
                                        status = "Resizing for ${p.name}…"
                                        scope.launch {
                                            val out = withContext(Dispatchers.IO) {
                                                MediaExportHelper.compressImageToTargetKb(bmp, p.w, p.h, p.maxKb)
                                            }
                                            resultBytes = out
                                            status = "Resized to ${p.w}×${p.h} · ${out.size / 1024} KB (limit ${p.maxKb} KB)"
                                        }
                                    }
                                },
                                label = { Text("${p.name} (≤${p.maxKb}KB)", fontSize = 11.sp) }
                            )
                        }
                    }

                    Button(
                        onClick = { pickPhotoLauncher.launch(arrayOf("image/*")) },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (sourceBmp == null) "Pick Photo / Signature" else "Pick Another Image", fontWeight = FontWeight.Bold) }

                    status?.let { Text(it, fontSize = 12.sp, color = colors.primary, fontWeight = FontWeight.SemiBold) }

                    resultBytes?.let { bytes ->
                        val preview = remember(bytes) { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }
                        if (preview != null) {
                            Surface(
                                color = colors.surface,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, colors.outline),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Image(
                                    bitmap = preview.asImageBitmap(),
                                    contentDescription = "Resized preview",
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp)
                                )
                            }
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { saveLauncher.launch("${preset.name.replace(" ", "_")}.jpg") },
                                colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                                modifier = Modifier.weight(1f)
                            ) { Text("Save JPG", fontWeight = FontWeight.Bold) }
                            OutlinedButton(
                                onClick = {
                                    MediaExportHelper.shareBytes(context, bytes, "${preset.name.replace(" ", "_")}.jpg", "image/jpeg")
                                },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.Share, null)
                                Text("  Share")
                            }
                        }
                    }
                }

                1 -> {
                    var dobStr by remember { mutableStateOf("2001-06-16") }
                    var asOnStr by remember { mutableStateOf(LocalDate.now().toString()) }
                    val resultText = remember(dobStr, asOnStr) {
                        runCatching {
                            val d1 = LocalDate.parse(dobStr.trim())
                            val d2 = LocalDate.parse(asOnStr.trim())
                            if (d2.isBefore(d1)) "As-on date must be after DOB"
                            else {
                                val p = Period.between(d1, d2)
                                val days = ChronoUnit.DAYS.between(d1, d2)
                                "${p.years} Years, ${p.months} Months, ${p.days} Days\n(Total: $days days)"
                            }
                        }.getOrElse { "Use YYYY-MM-DD format" }
                    }

                    OutlinedTextField(
                        value = dobStr,
                        onValueChange = { dobStr = it },
                        label = { Text("Date of Birth (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = asOnStr,
                        onValueChange = { asOnStr = it },
                        label = { Text("As-on Date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, colors.primary.copy(alpha = 0.45f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            resultText,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            color = colors.primary,
                            modifier = Modifier.padding(16.dp)
                        )
                    }
                }

                2 -> {
                    var cgpa by remember { mutableStateOf("8.4") }
                    var factor by remember { mutableStateOf(9.5) }
                    var obtained by remember { mutableStateOf("425") }
                    var total by remember { mutableStateOf("500") }

                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, colors.outline),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("CGPA → Percentage", fontWeight = FontWeight.Bold, color = colors.onSurface)
                            OutlinedTextField(
                                value = cgpa,
                                onValueChange = { cgpa = it.filter { c -> c.isDigit() || c == '.' } },
                                label = { Text("CGPA") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(selected = factor == 9.5, onClick = { factor = 9.5 }, label = { Text("× 9.5 (CBSE)") })
                                FilterChip(selected = factor == 10.0, onClick = { factor = 10.0 }, label = { Text("× 10") })
                            }
                            val pct = (cgpa.toDoubleOrNull() ?: 0.0) * factor
                            Text(
                                "Percentage: ${String.format("%.2f", pct)}%",
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                                color = colors.primary
                            )
                        }
                    }

                    Surface(
                        color = colors.surface,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, colors.outline),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Marks Percentage", fontWeight = FontWeight.Bold, color = colors.onSurface)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = obtained,
                                    onValueChange = { obtained = it.filter { c -> c.isDigit() || c == '.' } },
                                    label = { Text("Obtained") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = total,
                                    onValueChange = { total = it.filter { c -> c.isDigit() || c == '.' } },
                                    label = { Text("Total") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            val mPct = if ((total.toDoubleOrNull() ?: 0.0) > 0) {
                                ((obtained.toDoubleOrNull() ?: 0.0) / (total.toDoubleOrNull() ?: 1.0)) * 100.0
                            } else 0.0
                            Text(
                                "Result: ${String.format("%.2f", mPct)}%",
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                                color = colors.primary
                            )
                        }
                    }
                }
            }
            Spacer(Modifier.height(14.dp))
        }
    }
}
