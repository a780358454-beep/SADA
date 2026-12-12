package com.sada.ai.data

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import java.io.ByteArrayOutputStream
import java.util.zip.ZipInputStream

data class ExtractedPage(
    val pageNumber: Int,
    val heading: String,
    val text: String
)

data class ExtractedDocumentResult(
    val title: String,
    val pages: List<ExtractedPage>
)

/**
 * Pure on-device extractor for TXT, MD, DOCX (word/document.xml), and readable PDF text blocks.
 * Never crashes or stores garbage PDF binary markers.
 */
object PdfExtractor {
    fun extractFromUri(context: Context, uri: Uri): Result<ExtractedDocumentResult> = runCatching {
        val name = resolveFileName(context, uri)
        val ext = name.substringAfterLast('.', "txt").lowercase()
        val rawBytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            ?: error("تعذر فتح الملف المختار.")

        val rawText = when (ext) {
            "docx" -> extractDocxXml(rawBytes)
            "pdf" -> extractReadablePdfText(rawBytes)
            else -> rawBytes.toString(Charsets.UTF_8)
        }

        val cleaned = rawText.replace(Regex("\\s+"), " ").trim()
        if (cleaned.length < 20) {
            error("تعذر استخراج نص مقروء من «$name». قد يكون الملف ممسوحاً ضوئياً كصور أو مشفراً.")
        }

        val pages = splitIntoPages(rawText)
        if (pages.isEmpty()) {
            error("الملف «$name» لا يحتوي على فقرات صالحة للفهرسة.")
        }

        ExtractedDocumentResult(title = name, pages = pages)
    }

    private fun resolveFileName(context: Context, uri: Uri): String {
        context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0 && cursor.moveToFirst()) {
                val n = cursor.getString(idx)
                if (!n.isNullOrBlank()) return n
            }
        }
        return uri.lastPathSegment?.substringAfterLast('/') ?: "مستند_مضاف.txt"
    }

    private fun extractDocxXml(bytes: ByteArray): String {
        val sb = StringBuilder()
        ZipInputStream(bytes.inputStream()).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                if (entry.name == "word/document.xml") {
                    val out = ByteArrayOutputStream()
                    zis.copyTo(out)
                    val xml = out.toString(Charsets.UTF_8.name())
                    val stripped = xml
                        .replace(Regex("</w:p>"), "\n\n")
                        .replace(Regex("<[^>]+>"), " ")
                    sb.append(stripped)
                    break
                }
                entry = zis.nextEntry
            }
        }
        return sb.toString()
    }

    private fun extractReadablePdfText(bytes: ByteArray): String {
        // Extract literal text runs inside PDF text objects (Tj / TJ) when uncompressed
        val latin = bytes.toString(Charsets.ISO_8859_1)
        val matches = Regex("\\(([^()]{3,400})\\)\\s*Tj").findAll(latin)
        val extracted = matches
            .map { it.groupValues[1] }
            .filter { s -> s.any { ch -> ch.isLetter() } }
            .joinToString("\n")
        return extracted
    }

    private fun splitIntoPages(rawText: String, maxCharsPerPage: Int = 1100): List<ExtractedPage> {
        val paragraphs = rawText
            .replace("\r\n", "\n")
            .split(Regex("\n{2,}"))
            .map { it.replace(Regex("\\s+"), " ").trim() }
            .filter { it.isNotEmpty() }

        val pages = mutableListOf<ExtractedPage>()
        val buffer = StringBuilder()
        var pageNum = 1

        for (para in paragraphs) {
            if (buffer.length + para.length > maxCharsPerPage && buffer.isNotEmpty()) {
                pages += ExtractedPage(pageNum, "صفحة $pageNum", buffer.toString().trim())
                pageNum += 1
                buffer.clear()
            }
            if (buffer.isNotEmpty()) buffer.append("\n")
            buffer.append(para)
        }

        if (buffer.isNotEmpty()) {
            pages += ExtractedPage(pageNum, "صفحة $pageNum", buffer.toString().trim())
        }
        return pages
    }
}
