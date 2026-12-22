package com.focusstudy.feature.jobutility

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.focusstudy.core.database.ApplicationChecklistEntity
import com.focusstudy.core.database.GovtPhotoPresetEntity
import com.focusstudy.core.database.JobDocumentEntity
import com.focusstudy.core.database.ResumeProfileEntity
import com.focusstudy.core.designsystem.FocusColors

enum class JobUtilitySection(val title: String, val subtitle: String) {
    HUB("Government Job Utility Center", "12 offline document, photo, resume & PDF preparation tools"),
    RESUME("Professional Resume Builder", "5 A4 templates · multi-profile · zero fabricated info"),
    PHOTO_RESIZE("Photo Resize Tool", "Crop, rotate, custom pixel dimensions & JPG export"),
    PHOTO_COMPRESS("Photo KB Compressor", "10 / 20 / 30 / 50 / 100 / 200 KB & custom target"),
    PHOTO_ENHANCE("Photo Enhancer", "Brightness, contrast, sharpness & identity preservation"),
    SIGNATURE("Signature Resizer", "White background cleaner, crop, pixel resize & target KB"),
    PRESETS("Govt Photo & Signature Presets", "Editable per-notice pixel & KB requirements"),
    A4_SHEET("Two Photos to One A4 Sheet", "2+ images on one A4 page · vertical/horizontal · PDF/JPG"),
    DOCX_TO_PDF("DOCX to PDF Converter", "Offline A4 OpenXML conversion (honest .doc guard)"),
    IMAGE_TO_PDF("Image to PDF Converter", "Multi-image reorder, A4 portrait/landscape & margins"),
    PDF_TOOLS("PDF Utility Tools", "Merge, split, extract, reorder, rotate & pages to JPG"),
    VAULT_CHECKLIST("Job Documents & Checklist", "9 private categories · zero uploads · two-step delete")
}

@Composable
fun JobUtilityHubScreen(
    resumes: List<ResumeProfileEntity>,
    presets: List<GovtPhotoPresetEntity>,
    documents: List<JobDocumentEntity>,
    checklist: List<ApplicationChecklistEntity>,
    onOpenPdfReader: () -> Unit,
    onSaveResume: (ResumeProfileEntity) -> Unit,
    onUpsertPreset: (GovtPhotoPresetEntity) -> Unit,
    onToggleChecklist: (ApplicationChecklistEntity) -> Unit,
    onDeleteDocumentConfirmed: (String) -> Unit
) {
    var activeSection by remember { mutableStateOf(JobUtilitySection.HUB) }
    var pendingDeleteDoc by remember { mutableStateOf<JobDocumentEntity?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (activeSection != JobUtilitySection.HUB) {
            OutlinedButton(onClick = { activeSection = JobUtilitySection.HUB }) {
                Text("Back to Utility Hub")
            }
        }

        Text(
            text = activeSection.title,
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold
        )
        Text(
            text = activeSection.subtitle,
            style = MaterialTheme.typography.bodyMedium,
            color = FocusColors.TextSecondary
        )

        when (activeSection) {
            JobUtilitySection.HUB -> {
                val cards = listOf(
                    JobUtilitySection.RESUME,
                    JobUtilitySection.PHOTO_RESIZE,
                    JobUtilitySection.PHOTO_COMPRESS,
                    JobUtilitySection.PHOTO_ENHANCE,
                    JobUtilitySection.SIGNATURE,
                    JobUtilitySection.PRESETS,
                    JobUtilitySection.A4_SHEET,
                    JobUtilitySection.DOCX_TO_PDF,
                    JobUtilitySection.IMAGE_TO_PDF,
                    JobUtilitySection.PDF_TOOLS,
                    JobUtilitySection.VAULT_CHECKLIST
                )
                cards.forEach { section ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                        border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { activeSection = section }
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(section.title, style = MaterialTheme.typography.titleMedium, color = FocusColors.EmeraldPrimary)
                            Text(section.subtitle, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
                Card(
                    colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                    border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenPdfReader() }
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Offline PDF Reader", style = MaterialTheme.typography.titleMedium, color = FocusColors.ElectricBlue)
                        Text("Open existing PDF Library with search, bookmarks, rename, print & share", style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }

            JobUtilitySection.RESUME -> {
                var fullName by remember { mutableStateOf("") }
                var mobile by remember { mutableStateOf("") }
                var email by remember { mutableStateOf("") }
                var objective by remember { mutableStateOf("") }
                var selectedTemplate by remember { mutableStateOf(ResumeTemplateId.GOVERNMENT_JOB) }

                Card(
                    colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                    border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Saved Profiles: ${resumes.size}", style = MaterialTheme.typography.labelMedium, color = FocusColors.EmeraldPrimary)
                        OutlinedTextField(value = fullName, onValueChange = { fullName = it }, label = { Text("Full Name (blank if unused)") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile Number") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email Address") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = objective, onValueChange = { objective = it }, label = { Text("Career Objective") }, modifier = Modifier.fillMaxWidth())
                        Text("Template: ${selectedTemplate.displayName}", style = MaterialTheme.typography.labelMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    onSaveResume(
                                        ResumeProfileEntity(
                                            id = "resume_${System.currentTimeMillis()}",
                                            profileTitle = fullName.ifBlank { "Untitled Resume" },
                                            templateId = selectedTemplate.name,
                                            payloadJson = """{"fullName":"$fullName","mobile":"$mobile","email":"$email","objective":"$objective"}""",
                                            updatedAtIso = System.currentTimeMillis().toString()
                                        )
                                    )
                                },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = FocusColors.EmeraldPrimary,
                                    contentColor = FocusColors.AmoledBlack
                                )
                            ) {
                                Text("Save Profile Locally")
                            }
                        }
                    }
                }
            }

            JobUtilitySection.PRESETS -> {
                Text("Verify all dimensions & KB targets against your recruitment notification before applying.", style = MaterialTheme.typography.bodyMedium)
                presets.forEach { preset ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                        border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(preset.name, style = MaterialTheme.typography.titleMedium, color = FocusColors.EmeraldPrimary)
                            Text("${preset.kind} · ${preset.widthPx}×${preset.heightPx} px · Target ≤ ${preset.targetKb} KB", style = MaterialTheme.typography.bodyMedium)
                            if (preset.notes.isNotBlank()) Text(preset.notes, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
                Button(
                    onClick = {
                        onUpsertPreset(
                            GovtPhotoPresetEntity(
                                id = "preset_${System.currentTimeMillis()}",
                                name = "Custom Notice Preset",
                                kind = "PHOTO",
                                widthPx = 200,
                                heightPx = 230,
                                targetKb = 50,
                                notes = "Edit exact px & KB from official recruitment notice"
                            )
                        )
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = FocusColors.EmeraldPrimary,
                        contentColor = FocusColors.AmoledBlack
                    )
                ) {
                    Text("Add Editable Preset")
                }
            }

            JobUtilitySection.VAULT_CHECKLIST -> {
                Text("Private Vault (${documents.size} local files — never uploaded)", style = MaterialTheme.typography.titleMedium, color = FocusColors.EmeraldPrimary)
                documents.forEach { doc ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                        border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(doc.title, style = MaterialTheme.typography.titleMedium)
                                Text("${doc.category} · ${(doc.sizeBytes / 1024)} KB", style = MaterialTheme.typography.bodyMedium)
                            }
                            TextButton(onClick = { pendingDeleteDoc = doc }) {
                                Text("Delete", color = FocusColors.AlertCrimson)
                            }
                        }
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text("Application Readiness Checklist", style = MaterialTheme.typography.titleMedium, color = FocusColors.ElectricBlue)
                checklist.forEach { item ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                        border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onToggleChecklist(item) }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Checkbox(checked = item.completed, onCheckedChange = { onToggleChecklist(item) })
                            Column {
                                Text(item.title, style = MaterialTheme.typography.titleMedium)
                                Text(item.category, style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }
            }

            else -> {
                Card(
                    colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                    border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(activeSection.title, style = MaterialTheme.typography.titleMedium, color = FocusColors.EmeraldPrimary)
                        Text(
                            "Backed natively offline by ImageProcessorUtils, DocxToPdfConverter, and PdfUtilitiesNative (Bitmap, Canvas, PdfDocument, PdfRenderer, and pdfbox-android). Attach SAF file picker URI in MainActivity or ViewModel to run on local device storage without internet.",
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                }
            }
        }
    }

    pendingDeleteDoc?.let { doc ->
        AlertDialog(
            onDismissRequest = { pendingDeleteDoc = null },
            title = { Text("Delete Job Document?") },
            text = { Text("Remove \"${doc.title}\" from your local Job Documents Manager? This cannot be undone.") },
            confirmButton = {
                TextButton(onClick = {
                    onDeleteDocumentConfirmed(doc.id)
                    pendingDeleteDoc = null
                }) {
                    Text("Delete", color = FocusColors.AlertCrimson)
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeleteDoc = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}
