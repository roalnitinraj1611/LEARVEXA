package com.focusstudy.feature.pdf

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.focusstudy.core.database.PdfDocumentEntity
import com.focusstudy.core.designsystem.FocusColors

@Composable
fun PdfLibraryScreen(
    documents: List<PdfDocumentEntity>,
    onImportPdfFromDevice: () -> Unit,
    onOpenDocument: (PdfDocumentEntity) -> Unit
) {
    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Offline PDF Study Library", style = MaterialTheme.typography.headlineMedium)
        Button(
            onClick = onImportPdfFromDevice,
            colors = ButtonDefaults.buttonColors(
                containerColor = FocusColors.EmeraldPrimary,
                contentColor = FocusColors.AmoledBlack
            )
        ) {
            Text("Import PDF via Android File Picker")
        }

        if (documents.isEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    "No local PDFs imported yet. Select study material from device storage.",
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(16.dp)
                )
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(documents, key = { it.id }) { doc ->
                    Card(
                        onClick = { onOpenDocument(doc) },
                        colors = CardDefaults.cardColors(containerColor = FocusColors.CardSurface),
                        border = BorderStroke(1.dp, FocusColors.HairlineBorder),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(doc.title, style = MaterialTheme.typography.titleMedium)
                            Text("${doc.totalPages} pages · Offline SAF URI", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }
    }
}
