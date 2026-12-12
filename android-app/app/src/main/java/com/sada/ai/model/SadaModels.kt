package com.sada.ai.model

enum class WorkspaceDestination(val label: String) {
    HOME("الرئيسية"),
    STUDY("الدراسة"),
    KNOWLEDGE("المعرفة"),
    TASKS("المهام"),
    SETTINGS("الإعدادات")
}

enum class InputMode {
    TEXT,
    VOICE
}

enum class RouteCategory {
    FAST,
    KNOWLEDGE,
    RESEARCH,
    CONVERSATION
}

enum class RiskLevel {
    LOW_READ,
    REVERSIBLE_WRITE,
    SENSITIVE_EXTERNAL
}

data class TopicItem(
    val id: String,
    val name: String,
    val description: String,
    val createdAt: String
)

data class DocumentChunk(
    val id: Long,
    val docId: String,
    val docTitle: String,
    val topicId: String,
    val folder: String,
    val subject: String,
    val pageNumber: Int,
    val heading: String,
    val content: String,
    val score: Double = 0.0
)

data class SourceCitation(
    val title: String,
    val pageRangeLabel: String,
    val origin: String = "local",
    val url: String? = null
)

data class ChatSessionItem(
    val id: String,
    val title: String,
    val topicId: String?,
    val updatedAt: String
)

data class ChatMessageItem(
    val id: String,
    val sessionId: String,
    val userText: String,
    val inputMode: InputMode,
    val voiceDurationSec: Int? = null,
    val assistantText: String,
    val routeCategory: RouteCategory,
    val citations: List<SourceCitation> = emptyList(),
    val showKnowledgeActions: Boolean = false,
    val requiresConfirmation: Boolean = false,
    val pendingTool: String? = null,
    val pendingParams: Map<String, String> = emptyMap(),
    val timestamp: String
)

data class TaskItem(
    val id: String,
    val title: String,
    val type: String,
    val dueAtMillis: Long,
    val completed: Boolean
)

data class AuditItem(
    val id: String,
    val timestamp: String,
    val toolName: String,
    val riskLevel: RiskLevel,
    val biometricVerified: Boolean,
    val status: String,
    val detail: String
)

data class DiagnosticsErrorItem(
    val id: String,
    val timestamp: String,
    val category: String,
    val message: String
)

data class DiagnosticsSnapshot(
    val fastCount: Int,
    val knowledgeCount: Int,
    val researchCount: Int,
    val conversationCount: Int,
    val sessionCount: Int,
    val topicCount: Int,
    val documentCount: Int,
    val pageCount: Int,
    val storageMb: Double,
    val avgRagMs: Long,
    val avgResponseMs: Long,
    val avgVoiceMs: Long,
    val errors: List<DiagnosticsErrorItem>
)

data class PlatformSettings(
    val autoSpeakVoiceReplies: Boolean = true,
    val ttsRate: Float = 1.0f,
    val ttsPitch: Float = 1.0f,
    val requireBiometricForSensitive: Boolean = true,
    val hybridSearchEnabled: Boolean = true,
    val onlineSearchEnabled: Boolean = true
)

data class ToolExecutionResult(
    val toolName: String,
    val riskLevel: RiskLevel,
    val requiresBiometric: Boolean,
    val executed: Boolean,
    val message: String,
    val parameters: Map<String, String>
)
