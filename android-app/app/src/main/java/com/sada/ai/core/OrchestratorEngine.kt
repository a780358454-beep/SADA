package com.sada.ai.core

import com.sada.ai.data.SadaDatabase
import com.sada.ai.model.ChatMessageItem
import com.sada.ai.model.InputMode
import com.sada.ai.model.PlatformSettings
import com.sada.ai.model.RouteCategory
import com.sada.ai.model.SourceCitation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Clean 4-Route Android Orchestrator:
 * 1. FAST: Time, Date, Etiquette, App Launch, Reminders, Sensitive Gates
 * 2. RESEARCH: Explicit Web Search intents (Wikipedia / DuckDuckGo / Live Web) — never reads local files
 * 3. KNOWLEDGE: Topic-scoped Hybrid Search (FTS5 + Bilingual Semantic) — never fabricates sources
 * 4. CONVERSATION: General Q&A
 * User-facing text contains ZERO internal technical/engine English jargon.
 */
class OrchestratorEngine(
    private val db: SadaDatabase,
    private val toolRouter: ToolRouter
) {
    private var lastDocTitle: String? = null
    private var lastDocPage: Int? = null

    suspend fun handleTurn(
        sessionId: String,
        userText: String,
        inputMode: InputMode,
        voiceDurationSec: Int? = null,
        voiceLatencyMs: Long? = null,
        topicId: String? = null,
        settings: PlatformSettings
    ): ChatMessageItem = withContext(Dispatchers.IO) {
        val t0 = System.currentTimeMillis()
        val clean = userText.trim()
        val norm = SadaDatabase.normalizeArabic(clean)
        val ts = SimpleDateFormat("HH:mm", Locale.US).format(Date())

        fun makeMsg(
            text: String,
            route: RouteCategory,
            citations: List<SourceCitation> = emptyList(),
            showKnowledgeActions: Boolean = false,
            requiresConfirm: Boolean = false,
            pendingTool: String? = null,
            pendingParams: Map<String, String> = emptyMap()
        ): ChatMessageItem {
            val totalMs = (System.currentTimeMillis() - t0).coerceAtLeast(3L)
            db.recordTelemetry(route, null, totalMs, voiceLatencyMs)
            return ChatMessageItem(
                id = "msg-${System.currentTimeMillis()}",
                sessionId = sessionId,
                userText = clean,
                inputMode = inputMode,
                voiceDurationSec = voiceDurationSec,
                assistantText = text,
                routeCategory = route,
                citations = citations,
                showKnowledgeActions = showKnowledgeActions,
                requiresConfirmation = requiresConfirm,
                pendingTool = pendingTool,
                pendingParams = pendingParams,
                timestamp = ts
            )
        }

        // ROUTE 1: FAST ENGINE (Time, Date, Greetings, Apps, Reminders, Sensitive)
        if (norm.contains("كم الساع") || norm.contains("الوقت الان") || norm.contains("what time")) {
            return@withContext makeMsg("الساعة الآن $ts.", RouteCategory.FAST)
        }

        if (norm.contains("كم التاريخ") || norm.contains("تاريخ اليوم") || norm.contains("ما هو التاريخ")) {
            val dateStr = SimpleDateFormat("EEEE dd MMMM yyyy", Locale("ar")).format(Date())
            return@withContext makeMsg("تاريخ اليوم هو $dateStr.", RouteCategory.FAST)
        }

        if (norm.contains("السلام عليكم")) {
            return@withContext makeMsg(
                "وعليكم السلام ورحمة الله وبركاته، أهلاً بك. كيف يمكنني مساعدتك اليوم؟",
                RouteCategory.FAST
            )
        }

        if (norm == "صباح الخير" || norm == "مساء الخير" || norm == "مرحبا" || norm == "اهلا") {
            return@withContext makeMsg("أهلاً بك! جاهز للمساعدة في دراستك ومهامك.", RouteCategory.FAST)
        }

        if (norm.startsWith("افتح ") || norm.startsWith("open ")) {
            val appName = clean.replace(Regex("^(افتح|open)\\s+", RegexOption.IGNORE_CASE), "").trim()
            val res = toolRouter.execute("app.open", mapOf("app_name" to appName), false, settings.requireBiometricForSensitive)
            return@withContext makeMsg(res.message, RouteCategory.FAST)
        }

        if (norm.contains("ذكرني") || norm.contains("نبهني") || norm.contains("منبه") || norm.contains("انشئ تذكيرا")) {
            val mins = Regex("(\\d+)").find(norm)?.value ?: "15"
            val title = clean
                .replace(Regex("^(ذكرني|نبهني|أنشئ تذكيراً أو مهمة|انشئ تذكيرا)\\s*"), "")
                .replace(Regex("بعد\\s+\\d+\\s*(دقيق[ةه]|دقائق|ساع[ةه])"), "")
                .trim()
                .ifBlank { "مراجعة دراسية" }
            val res = toolRouter.execute(
                "reminder.create",
                mapOf("title" to title, "minutes" to mins),
                false,
                settings.requireBiometricForSensitive
            )
            return@withContext makeMsg(res.message, RouteCategory.FAST)
        }

        if ((norm.contains("احذف") || norm.contains("امسح")) && (norm.contains("ملف") || norm.contains("محاضرات"))) {
            val params = mapOf("folder" to "المحاضرات")
            val res = toolRouter.execute("file.delete", params, false, settings.requireBiometricForSensitive)
            return@withContext makeMsg(
                res.message,
                RouteCategory.FAST,
                requiresConfirm = res.requiresBiometric,
                pendingTool = if (res.requiresBiometric) "file.delete" else null,
                pendingParams = params
            )
        }

        // ROUTE 2: RESEARCH ENGINE (Explicit Web Search — EXCLUSIVELY Online)
        val isWebIntent = norm.contains("ابحث في النت") ||
            norm.contains("ابحث في الانترنت") ||
            norm.contains("في الانترنت") ||
            norm.contains("في الويب") ||
            norm.contains("الطقس") ||
            norm.contains("اخبار") ||
            norm.contains("سعر") ||
            norm.contains("ويكيبيديا")

        if (isWebIntent) {
            if (!settings.onlineSearchEnabled) {
                db.logDiagnosticError("network", "طلب بحث إنترنت والاتصال مغلق في الإعدادات.")
                return@withContext makeMsg(
                    "البحث عبر الإنترنت معطل حالياً في الإعدادات. يمكنك تفعيله للاستعلام من الويب.",
                    RouteCategory.RESEARCH
                )
            }
            val webRes = queryWikipediaAndDuckDuckGo(clean)
            if (webRes != null) {
                return@withContext makeMsg(
                    text = webRes.first,
                    route = RouteCategory.RESEARCH,
                    citations = listOf(SourceCitation(title = webRes.second, pageRangeLabel = "مصدر ويب", origin = "web", url = webRes.third))
                )
            }
            db.logDiagnosticError("network", "تعذر جلب نتائج الويب للاستعلام: $clean")
            return@withContext makeMsg(
                "تعذر الوصول إلى نتائج الويب حالياً؛ تأكد من اتصال الإنترنت ثم حاول مجدداً.",
                RouteCategory.RESEARCH
            )
        }

        // ROUTE 3: KNOWLEDGE ENGINE (Topic-scoped Hybrid Search)
        val requestedPage = Regex("(?:صفح[ةه]|page)\\s*(\\d+)", RegexOption.IGNORE_CASE)
            .find(clean)?.groupValues?.get(1)?.toIntOrNull()

        val effectiveQuery = if ((norm.contains("تلخيص") || norm.contains("تفاصيل")) && lastDocTitle != null) {
            "$lastDocTitle $clean"
        } else clean

        val ragStart = System.currentTimeMillis()
        val hits = db.searchKnowledgeHybrid(
            query = effectiveQuery,
            topicId = topicId,
            pageFilter = requestedPage ?: if (norm.contains("تلخيص") || norm.contains("تفاصيل")) lastDocPage else null,
            limit = 3
        )
        val ragMs = (System.currentTimeMillis() - ragStart).coerceAtLeast(2L)

        if (hits.isNotEmpty()) {
            val top = hits.first()
            lastDocTitle = top.docTitle
            lastDocPage = top.pageNumber
            val range = SadaDatabase.formatPageRangeLabel(hits.map { it.pageNumber })
            val answerText = if (norm.contains("تلخيص")) {
                "ملخص مركز من «${top.docTitle}» ($range): ${top.content}"
            } else if (norm.contains("تفاصيل")) {
                hits.joinToString("\n") { "• في صفحة ${it.pageNumber}: ${it.content}" }
            } else {
                top.content
            }

            val totalMs = (System.currentTimeMillis() - t0).coerceAtLeast(3L)
            db.recordTelemetry(RouteCategory.KNOWLEDGE, ragMs, totalMs, voiceLatencyMs)

            return@withContext ChatMessageItem(
                id = "msg-${System.currentTimeMillis()}",
                sessionId = sessionId,
                userText = clean,
                inputMode = inputMode,
                voiceDurationSec = voiceDurationSec,
                assistantText = answerText,
                routeCategory = RouteCategory.KNOWLEDGE,
                citations = listOf(SourceCitation(title = top.docTitle, pageRangeLabel = range, origin = "local")),
                showKnowledgeActions = true,
                timestamp = ts
            )
        }

        // ROUTE 4: CONVERSATION ENGINE (Clean guidance without fabricated citations)
        return@withContext makeMsg(
            "لم أجد مقطعاً مطابقاً في ملفاتك لهذا السؤال. يمكنك إرفاق ملف عبر زر «+»، أو قول «ابحث في الإنترنت عن ...».",
            RouteCategory.CONVERSATION
        )
    }

    private fun queryWikipediaAndDuckDuckGo(query: String): Triple<String, String, String>? = runCatching {
        val q = query.replace(Regex("^(ابحث في الإنترنت عن|ابحث في الانترنت عن|ابحث في النت عن|ابحث في الويب عن)\\s*"), "").trim()
        val encoded = URLEncoder.encode(q, "UTF-8")
        val url = URL("https://ar.wikipedia.org/api/rest_v1/page/summary/$encoded")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 4500
            readTimeout = 4500
            setRequestProperty("User-Agent", "SADA-AI/2.0")
        }
        if (conn.responseCode == 200) {
            val body = conn.inputStream.bufferedReader().readText()
            val obj = JSONObject(body)
            val extract = obj.optString("extract")
            if (extract.isNotBlank()) {
                val pageUrl = obj.optJSONObject("content_urls")?.optJSONObject("mobile")?.optString("page")
                    ?: "https://ar.wikipedia.org"
                return@runCatching Triple(extract.take(360), obj.optString("title", "ويكيبيديا"), pageUrl)
            }
        }
        null
    }.getOrNull()
}
