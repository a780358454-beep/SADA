package com.sada.ai.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.sada.ai.model.AuditItem
import com.sada.ai.model.ChatMessageItem
import com.sada.ai.model.ChatSessionItem
import com.sada.ai.model.DiagnosticsErrorItem
import com.sada.ai.model.DiagnosticsSnapshot
import com.sada.ai.model.DocumentChunk
import com.sada.ai.model.InputMode
import com.sada.ai.model.RiskLevel
import com.sada.ai.model.RouteCategory
import com.sada.ai.model.SourceCitation
import com.sada.ai.model.TaskItem
import com.sada.ai.model.TopicItem
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class SadaDatabase(private val context: Context) :
    SQLiteOpenHelper(context, "sada_ai_v2.db", null, 2) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE topics (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE doc_chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                doc_id TEXT NOT NULL,
                doc_title TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                folder TEXT NOT NULL,
                subject TEXT NOT NULL,
                page_number INTEGER NOT NULL,
                heading TEXT NOT NULL,
                content TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE VIRTUAL TABLE doc_chunks_fts USING fts5(
                doc_title,
                subject,
                heading,
                content,
                content='doc_chunks',
                content_rowid='id'
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE chat_sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                topic_id TEXT,
                updated_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE chat_messages (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                user_text TEXT NOT NULL,
                input_mode TEXT NOT NULL,
                voice_duration_sec INTEGER,
                assistant_text TEXT NOT NULL,
                route_category TEXT NOT NULL,
                citations_json TEXT NOT NULL,
                show_knowledge_actions INTEGER NOT NULL,
                timestamp TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE tasks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                type TEXT NOT NULL,
                due_at INTEGER NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE audit_log (
                id TEXT PRIMARY KEY,
                timestamp TEXT NOT NULL,
                tool_name TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                biometric_verified INTEGER NOT NULL,
                status TEXT NOT NULL,
                detail TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE diagnostics_errors (
                id TEXT PRIMARY KEY,
                timestamp TEXT NOT NULL,
                category TEXT NOT NULL,
                message TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE telemetry_counters (
                key TEXT PRIMARY KEY,
                val INTEGER NOT NULL DEFAULT 0
            )
            """.trimIndent()
        )

        seedInitialData(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS doc_chunks_fts")
        db.execSQL("DROP TABLE IF EXISTS doc_chunks")
        db.execSQL("DROP TABLE IF EXISTS topics")
        db.execSQL("DROP TABLE IF EXISTS chat_messages")
        db.execSQL("DROP TABLE IF EXISTS chat_sessions")
        db.execSQL("DROP TABLE IF EXISTS tasks")
        db.execSQL("DROP TABLE IF EXISTS audit_log")
        db.execSQL("DROP TABLE IF EXISTS diagnostics_errors")
        db.execSQL("DROP TABLE IF EXISTS telemetry_counters")
        onCreate(db)
    }

    private fun seedInitialData(db: SQLiteDatabase) {
        val topics = listOf(
            TopicItem("topic-dbms", "مادة قواعد البيانات", "فهارس B-Tree، التطبيع وخصائص ACID", "2026-12-10"),
            TopicItem("topic-os", "نظم التشغيل والشبكات", "جدولة المعالج، الجمود وTCP/UDP", "2026-12-11"),
            TopicItem("topic-general", "ملفات وملاحظات عامة", "ملاحظات شخصية وملفات مضافة", "2026-12-09")
        )
        for (t in topics) {
            db.insert("topics", null, ContentValues().apply {
                put("id", t.id)
                put("name", t.name)
                put("description", t.description)
                put("created_at", t.createdAt)
            })
        }

        insertChunk(
            db,
            "doc-dbms",
            "Database_Management_System.pdf",
            "topic-dbms",
            "المحاضرات",
            "قواعد البيانات",
            4,
            "DBMS & ACID Properties",
            "قواعد البيانات (Database Management System) هي مجموعة منظمة من البيانات المخزنة بطريقة تسهل إدارتها والبحث فيها عبر الجداول والمفاتيح، وتضمن خصائص ACID موثوقية المعاملات."
        )
        insertChunk(
            db,
            "doc-dbms",
            "Database_Management_System.pdf",
            "topic-dbms",
            "المحاضرات",
            "قواعد البيانات",
            12,
            "B-Tree Indexing & Normalization",
            "تحفظ فهارس B-Tree مفاتيح البحث مرتبة لتسريع استعلامات SELECT وتجنب المسح الكامل للجدول. التطبيع 1NF و2NF و3NF يزيل الاعتماد الجزئي والمتعدي."
        )
        insertChunk(
            db,
            "doc-os",
            "محاضرات_نظم_التشغيل.pdf",
            "topic-os",
            "المحاضرات",
            "نظم التشغيل",
            8,
            "الجمود Deadlock",
            "يحدث الجمود (Deadlock) عند تحقق شروط كوفمان الأربعة: الاستبعاد المتبادل، الحجز والانتظار، عدم الانتزاع، والانتظار الدائري (Circular Wait)."
        )
        insertChunk(
            db,
            "doc-net",
            "ملخص_شبكات_الحاسب.docx",
            "topic-os",
            "المذاكرة",
            "شبكات الحاسب",
            3,
            "الفرق بين TCP و UDP",
            "بروتوكول TCP موثوق يضمن ترتيب الحزم عبر المصافحة الثلاثية، بينما بروتوكول UDP أسرع ويناسب البث المباشر والمكالمات الصوتية."
        )

        db.insert("chat_sessions", null, ContentValues().apply {
            put("id", "sess-default")
            put("title", "المحادثة الرئيسية")
            putNull("topic_id")
            put("updated_at", nowTime())
        })
    }

    private fun insertChunk(
        db: SQLiteDatabase,
        docId: String,
        docTitle: String,
        topicId: String,
        folder: String,
        subject: String,
        pageNumber: Int,
        heading: String,
        content: String
    ) {
        val cv = ContentValues().apply {
            put("doc_id", docId)
            put("doc_title", docTitle)
            put("topic_id", topicId)
            put("folder", folder)
            put("subject", subject)
            put("page_number", pageNumber)
            put("heading", heading)
            put("content", content)
        }
        val rowId = db.insert("doc_chunks", null, cv)
        if (rowId > 0) {
            db.execSQL(
                "INSERT INTO doc_chunks_fts(rowid, doc_title, subject, heading, content) VALUES (?, ?, ?, ?, ?)",
                arrayOf<Any>(rowId, docTitle, subject, heading, content)
            )
        }
    }

    // ---- Topics ----
    fun listTopics(): List<TopicItem> {
        val out = mutableListOf<TopicItem>()
        readableDatabase.rawQuery(
            "SELECT id, name, description, created_at FROM topics ORDER BY rowid DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                out += TopicItem(c.getString(0), c.getString(1), c.getString(2), c.getString(3))
            }
        }
        return out
    }

    fun addTopic(name: String, description: String): TopicItem {
        val id = "topic-${System.currentTimeMillis()}"
        val date = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val item = TopicItem(id, name, description, date)
        writableDatabase.insert("topics", null, ContentValues().apply {
            put("id", item.id)
            put("name", item.name)
            put("description", item.description)
            put("created_at", item.createdAt)
        })
        return item
    }

    fun deleteTopic(topicId: String) {
        if (topicId == "topic-general") return
        writableDatabase.beginTransaction()
        try {
            val cv = ContentValues().apply { put("topic_id", "topic-general") }
            writableDatabase.update("doc_chunks", cv, "topic_id = ?", arrayOf(topicId))
            writableDatabase.delete("topics", "id = ?", arrayOf(topicId))
            writableDatabase.setTransactionSuccessful()
        } finally {
            writableDatabase.endTransaction()
        }
    }

    // ---- Documents & Hybrid Search ----
    fun addDocumentWithPages(
        title: String,
        topicId: String,
        folder: String,
        subject: String,
        pages: List<ExtractedPage>
    ) {
        val docId = "doc-${System.currentTimeMillis()}"
        writableDatabase.beginTransaction()
        try {
            for (p in pages) {
                insertChunk(
                    writableDatabase,
                    docId,
                    title,
                    topicId,
                    folder,
                    subject,
                    p.pageNumber,
                    p.heading,
                    p.text
                )
            }
            writableDatabase.setTransactionSuccessful()
        } finally {
            writableDatabase.endTransaction()
        }
    }

    fun listChunks(topicId: String? = null): List<DocumentChunk> {
        val out = mutableListOf<DocumentChunk>()
        val sql = if (topicId == null) {
            "SELECT id, doc_id, doc_title, topic_id, folder, subject, page_number, heading, content FROM doc_chunks ORDER BY id DESC"
        } else {
            "SELECT id, doc_id, doc_title, topic_id, folder, subject, page_number, heading, content FROM doc_chunks WHERE topic_id = ? ORDER BY id DESC"
        }
        val args = if (topicId == null) null else arrayOf(topicId)
        readableDatabase.rawQuery(sql, args).use { c ->
            while (c.moveToNext()) {
                out += DocumentChunk(
                    id = c.getLong(0),
                    docId = c.getString(1),
                    docTitle = c.getString(2),
                    topicId = c.getString(3),
                    folder = c.getString(4),
                    subject = c.getString(5),
                    pageNumber = c.getInt(6),
                    heading = c.getString(7),
                    content = c.getString(8)
                )
            }
        }
        return out
    }

    fun searchKnowledgeHybrid(
        query: String,
        topicId: String? = null,
        pageFilter: Int? = null,
        limit: Int = 3
    ): List<DocumentChunk> {
        val candidates = listChunks(topicId)
        val tokens = expandArabicEnglishTokens(normalizeArabic(query))

        return candidates.map { chunk ->
            val blob = normalizeArabic("${chunk.docTitle} ${chunk.subject} ${chunk.heading} ${chunk.content}")
            val matchCount = tokens.count { tok -> tok.length >= 2 && blob.contains(tok) }
            val lexical = if (tokens.isEmpty()) 0.0 else matchCount.toDouble() / tokens.size.toDouble()
            val titleBoost = if (tokens.any { normalizeArabic(chunk.docTitle).contains(it) }) 0.15 else 0.0
            val pageBoost = if (pageFilter != null && chunk.pageNumber == pageFilter) 0.45 else 0.0
            chunk.copy(score = (lexical + titleBoost + pageBoost).coerceAtMost(1.0))
        }.filter {
            (pageFilter != null && it.pageNumber == pageFilter) || it.score >= 0.24
        }.sortedByDescending { it.score }.take(limit)
    }

    fun deleteDocumentsByFolder(folder: String): Int {
        val rows = writableDatabase.delete("doc_chunks", "folder = ?", arrayOf(folder))
        writableDatabase.execSQL("INSERT INTO doc_chunks_fts(doc_chunks_fts) VALUES('rebuild')")
        return rows
    }

    // ---- Chat Sessions & Messages ----
    fun listSessions(): List<ChatSessionItem> {
        val out = mutableListOf<ChatSessionItem>()
        readableDatabase.rawQuery(
            "SELECT id, title, topic_id, updated_at FROM chat_sessions ORDER BY rowid DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                out += ChatSessionItem(
                    id = c.getString(0),
                    title = c.getString(1),
                    topicId = if (c.isNull(2)) null else c.getString(2),
                    updatedAt = c.getString(3)
                )
            }
        }
        return out
    }

    fun createSession(title: String = "محادثة جديدة", topicId: String? = null): ChatSessionItem {
        val item = ChatSessionItem("sess-${System.currentTimeMillis()}", title, topicId, nowTime())
        writableDatabase.insert("chat_sessions", null, ContentValues().apply {
            put("id", item.id)
            put("title", item.title)
            if (topicId == null) putNull("topic_id") else put("topic_id", topicId)
            put("updated_at", item.updatedAt)
        })
        return item
    }

    fun deleteSession(sessionId: String) {
        writableDatabase.delete("chat_messages", "session_id = ?", arrayOf(sessionId))
        writableDatabase.delete("chat_sessions", "id = ?", arrayOf(sessionId))
    }

    fun updateSessionTopic(sessionId: String, topicId: String?) {
        val cv = ContentValues().apply {
            if (topicId == null) putNull("topic_id") else put("topic_id", topicId)
        }
        writableDatabase.update("chat_sessions", cv, "id = ?", arrayOf(sessionId))
    }

    fun listMessages(sessionId: String): List<ChatMessageItem> {
        val out = mutableListOf<ChatMessageItem>()
        readableDatabase.rawQuery(
            "SELECT id, session_id, user_text, input_mode, voice_duration_sec, assistant_text, route_category, citations_json, show_knowledge_actions, timestamp FROM chat_messages WHERE session_id = ? ORDER BY rowid ASC",
            arrayOf(sessionId)
        ).use { c ->
            while (c.moveToNext()) {
                out += ChatMessageItem(
                    id = c.getString(0),
                    sessionId = c.getString(1),
                    userText = c.getString(2),
                    inputMode = runCatching { InputMode.valueOf(c.getString(3)) }.getOrDefault(InputMode.TEXT),
                    voiceDurationSec = if (c.isNull(4)) null else c.getInt(4),
                    assistantText = c.getString(5),
                    routeCategory = runCatching { RouteCategory.valueOf(c.getString(6)) }.getOrDefault(RouteCategory.CONVERSATION),
                    citations = decodeCitations(c.getString(7)),
                    showKnowledgeActions = c.getInt(8) == 1,
                    timestamp = c.getString(9)
                )
            }
        }
        return out
    }

    fun saveChatMessage(msg: ChatMessageItem) {
        val countBefore = readableDatabase.rawQuery(
            "SELECT COUNT(*) FROM chat_messages WHERE session_id = ?",
            arrayOf(msg.sessionId)
        ).use { if (it.moveToFirst()) it.getInt(0) else 0 }

        writableDatabase.insert("chat_messages", null, ContentValues().apply {
            put("id", msg.id)
            put("session_id", msg.sessionId)
            put("user_text", msg.userText)
            put("input_mode", msg.inputMode.name)
            if (msg.voiceDurationSec == null) putNull("voice_duration_sec") else put("voice_duration_sec", msg.voiceDurationSec)
            put("assistant_text", msg.assistantText)
            put("route_category", msg.routeCategory.name)
            put("citations_json", encodeCitations(msg.citations))
            put("show_knowledge_actions", if (msg.showKnowledgeActions) 1 else 0)
            put("timestamp", msg.timestamp)
        })

        val sessionCv = ContentValues().apply {
            put("updated_at", msg.timestamp)
            if (countBefore == 0) {
                put("title", msg.userText.take(32))
            }
        }
        writableDatabase.update("chat_sessions", sessionCv, "id = ?", arrayOf(msg.sessionId))
    }

    // ---- Tasks & Audit ----
    fun addTask(title: String, type: String, delayMinutes: Int) {
        writableDatabase.insert("tasks", null, ContentValues().apply {
            put("id", "task-${System.currentTimeMillis()}")
            put("title", title)
            put("type", type)
            put("due_at", System.currentTimeMillis() + delayMinutes * 60_000L)
            put("completed", 0)
        })
    }

    fun listTasks(): List<TaskItem> {
        val out = mutableListOf<TaskItem>()
        readableDatabase.rawQuery(
            "SELECT id, title, type, due_at, completed FROM tasks ORDER BY due_at ASC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                out += TaskItem(c.getString(0), c.getString(1), c.getString(2), c.getLong(3), c.getInt(4) == 1)
            }
        }
        return out
    }

    fun toggleTask(id: String) {
        writableDatabase.execSQL(
            "UPDATE tasks SET completed = CASE WHEN completed = 1 THEN 0 ELSE 1 END WHERE id = ?",
            arrayOf(id)
        )
    }

    fun deleteTask(id: String) {
        writableDatabase.delete("tasks", "id = ?", arrayOf(id))
    }

    fun appendAudit(
        toolName: String,
        paramsJson: String,
        riskLevel: RiskLevel,
        biometricVerified: Boolean,
        status: String,
        detail: String
    ) {
        writableDatabase.insert("audit_log", null, ContentValues().apply {
            put("id", "audit-${System.currentTimeMillis()}")
            put("timestamp", nowTime())
            put("tool_name", toolName)
            put("risk_level", riskLevel.name)
            put("biometric_verified", if (biometricVerified) 1 else 0)
            put("status", status)
            put("detail", "$detail ($paramsJson)")
        })
    }

    fun listAudit(): List<AuditItem> {
        val out = mutableListOf<AuditItem>()
        readableDatabase.rawQuery(
            "SELECT id, timestamp, tool_name, risk_level, biometric_verified, status, detail FROM audit_log ORDER BY rowid DESC LIMIT 30",
            null
        ).use { c ->
            while (c.moveToNext()) {
                out += AuditItem(
                    id = c.getString(0),
                    timestamp = c.getString(1),
                    toolName = c.getString(2),
                    riskLevel = runCatching { RiskLevel.valueOf(c.getString(3)) }.getOrDefault(RiskLevel.LOW_READ),
                    biometricVerified = c.getInt(4) == 1,
                    status = c.getString(5),
                    detail = c.getString(6)
                )
            }
        }
        return out
    }

    // ---- Telemetry & Diagnostics ----
    fun recordTelemetry(route: RouteCategory, ragMs: Long?, responseMs: Long, voiceMs: Long? = null) {
        incrementCounter("route_${route.name}")
        incrementCounter("resp_total_ms", responseMs)
        incrementCounter("resp_count", 1)
        if (ragMs != null) {
            incrementCounter("rag_total_ms", ragMs)
            incrementCounter("rag_count", 1)
        }
        if (voiceMs != null) {
            incrementCounter("voice_total_ms", voiceMs)
            incrementCounter("voice_count", 1)
        }
    }

    fun logDiagnosticError(category: String, message: String) {
        writableDatabase.insert("diagnostics_errors", null, ContentValues().apply {
            put("id", "err-${System.currentTimeMillis()}")
            put("timestamp", nowTime())
            put("category", category)
            put("message", message)
        })
    }

    fun clearDiagnosticErrors() {
        writableDatabase.delete("diagnostics_errors", null, null)
    }

    fun getDiagnosticsSnapshot(): DiagnosticsSnapshot {
        val dbFile = context.getDatabasePath("sada_ai_v2.db")
        val dbMb = if (dbFile.exists()) dbFile.length() / (1024.0 * 1024.0) else 0.0

        val counters = mutableMapOf<String, Long>()
        readableDatabase.rawQuery("SELECT key, val FROM telemetry_counters", null).use { c ->
            while (c.moveToNext()) {
                counters[c.getString(0)] = c.getLong(1)
            }
        }

        val sessionCount = scalarInt("SELECT COUNT(*) FROM chat_sessions")
        val topicCount = scalarInt("SELECT COUNT(*) FROM topics")
        val docCount = scalarInt("SELECT COUNT(DISTINCT doc_id) FROM doc_chunks")
        val pageCount = scalarInt("SELECT COUNT(*) FROM doc_chunks")

        val errors = mutableListOf<DiagnosticsErrorItem>()
        readableDatabase.rawQuery(
            "SELECT id, timestamp, category, message FROM diagnostics_errors ORDER BY rowid DESC LIMIT 30",
            null
        ).use { c ->
            while (c.moveToNext()) {
                errors += DiagnosticsErrorItem(c.getString(0), c.getString(1), c.getString(2), c.getString(3))
            }
        }

        val respCount = (counters["resp_count"] ?: 0L).coerceAtLeast(1L)
        val ragCount = (counters["rag_count"] ?: 0L).coerceAtLeast(1L)
        val voiceCount = (counters["voice_count"] ?: 0L).coerceAtLeast(1L)

        return DiagnosticsSnapshot(
            fastCount = (counters["route_${RouteCategory.FAST.name}"] ?: 0L).toInt(),
            knowledgeCount = (counters["route_${RouteCategory.KNOWLEDGE.name}"] ?: 0L).toInt(),
            researchCount = (counters["route_${RouteCategory.RESEARCH.name}"] ?: 0L).toInt(),
            conversationCount = (counters["route_${RouteCategory.CONVERSATION.name}"] ?: 0L).toInt(),
            sessionCount = sessionCount,
            topicCount = topicCount,
            documentCount = docCount,
            pageCount = pageCount,
            storageMb = dbMb,
            avgRagMs = (counters["rag_total_ms"] ?: 0L) / ragCount,
            avgResponseMs = (counters["resp_total_ms"] ?: 0L) / respCount,
            avgVoiceMs = (counters["voice_total_ms"] ?: 0L) / voiceCount,
            errors = errors
        )
    }

    private fun incrementCounter(key: String, delta: Long = 1L) {
        writableDatabase.execSQL(
            "INSERT INTO telemetry_counters(key, val) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET val = val + ?",
            arrayOf<Any>(key, delta, delta)
        )
    }

    private fun scalarInt(sql: String): Int =
        readableDatabase.rawQuery(sql, null).use { if (it.moveToFirst()) it.getInt(0) else 0 }

    private fun encodeCitations(citations: List<SourceCitation>): String {
        val arr = JSONArray()
        for (c in citations) {
            arr.put(JSONObject().apply {
                put("title", c.title)
                put("pageRangeLabel", c.pageRangeLabel)
                put("origin", c.origin)
                if (c.url != null) put("url", c.url)
            })
        }
        return arr.toString()
    }

    private fun decodeCitations(json: String): List<SourceCitation> = runCatching {
        val arr = JSONArray(json)
        buildList {
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                add(
                    SourceCitation(
                        title = obj.optString("title"),
                        pageRangeLabel = obj.optString("pageRangeLabel"),
                        origin = obj.optString("origin", "local"),
                        url = obj.optString("url").ifBlank { null }
                    )
                )
            }
        }
    }.getOrDefault(emptyList())

    private fun nowTime(): String = SimpleDateFormat("HH:mm", Locale.US).format(Date())

    companion object {
        fun formatPageRangeLabel(pages: List<Int>): String {
            val sorted = pages.filter { it > 0 }.distinct().sorted()
            if (sorted.isEmpty()) return ""
            if (sorted.size == 1) return "ص ${sorted.first()}"
            return "ص ${sorted.first()}–${sorted.last()}"
        }

        fun normalizeArabic(raw: String): String = raw
            .replace(Regex("[\u064B-\u065F\u0670\u0640]"), "")
            .replace('أ', 'ا')
            .replace('إ', 'ا')
            .replace('آ', 'ا')
            .replace('ة', 'ه')
            .replace('ى', 'ي')
            .lowercase(Locale.ROOT)
            .trim()

        private fun expandArabicEnglishTokens(norm: String): List<String> {
            val stop = setOf("في", "من", "على", "عن", "ما", "هو", "هي", "ملف", "ملفاتي", "اشرح", "صفحه", "موضوع")
            val base = norm.split(Regex("\\s+"))
                .map { if (it.startsWith("ال") && it.length > 4) it.drop(2) else it }
                .filter { it.length >= 2 && it !in stop }
                .toMutableSet()

            val bridges = listOf(
                setOf("قواعد", "بيانات", "تطبيع") to setOf("database", "dbms", "btree", "acid", "sql"),
                setOf("جمود", "تشغيل", "معالج") to setOf("deadlock", "scheduling", "circular", "cpu"),
                setOf("شبكات", "بروتوكول") to setOf("tcp", "udp", "handshake", "network")
            )
            for ((ar, en) in bridges) {
                if (ar.any { it in base }) base.addAll(en)
                if (en.any { it in base }) base.addAll(ar)
            }
            return base.toList()
        }
    }
}
