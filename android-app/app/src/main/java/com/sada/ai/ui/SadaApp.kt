package com.sada.ai.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sada.ai.core.OrchestratorEngine
import com.sada.ai.core.ToolRouter
import com.sada.ai.data.PdfExtractor
import com.sada.ai.data.SadaDatabase
import com.sada.ai.model.ChatMessageItem
import com.sada.ai.model.InputMode
import com.sada.ai.model.PlatformSettings
import com.sada.ai.model.WorkspaceDestination
import com.sada.ai.voice.SadaVoiceEngine
import kotlinx.coroutines.launch
import java.util.Locale

private val DeepNavyBg = Color(0xFF050B1E)
private val NavySurface = Color(0xFF0B1430)
private val NavyCard = Color(0xFF0F1936)
private val ElectricBlue = Color(0xFF3B82F6)
private val CyanGlow = Color(0xFF38BDF8)
private val VioletGlow = Color(0xFF8B5CF6)
private val NavyBorder = Color(0x333B82F6)
private val TextPrimary = Color(0xFFF1F5F9)
private val TextSecondary = Color(0xFF94A3B8)

@Composable
fun SadaApp(
    db: SadaDatabase,
    orchestrator: OrchestratorEngine,
    toolRouter: ToolRouter,
    voiceEngine: SadaVoiceEngine,
    onRequestBiometric: (title: String, subtitle: String, onSuccess: () -> Unit) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    var destination by remember { mutableStateOf(WorkspaceDestination.HOME) }
    var settings by remember { mutableStateOf(PlatformSettings()) }
    var sessions by remember { mutableStateOf(db.listSessions()) }
    var activeSessionId by remember { mutableStateOf(sessions.firstOrNull()?.id ?: "sess-default") }
    var messages by remember(activeSessionId) { mutableStateOf(db.listMessages(activeSessionId)) }
    var preferWelcome by remember { mutableStateOf(false) }

    var topics by remember { mutableStateOf(db.listTopics()) }
    var selectedTopicId by remember(activeSessionId) {
        mutableStateOf(sessions.firstOrNull { it.id == activeSessionId }?.topicId)
    }

    var tasks by remember { mutableStateOf(db.listTasks()) }
    var auditList by remember { mutableStateOf(db.listAudit()) }
    var diagnostics by remember { mutableStateOf(db.getDiagnosticsSnapshot()) }

    var inputText by remember { mutableStateOf("") }
    var isProcessing by remember { mutableStateOf(false) }
    var isListening by remember { mutableStateOf(false) }
    var partialVoiceText by remember { mutableStateOf("") }
    var preservedDraft by remember { mutableStateOf("") }
    var statusNotice by remember { mutableStateOf<String?>(null) }
    var showSessionsDialog by remember { mutableStateOf(false) }

    fun refreshAllState() {
        sessions = db.listSessions()
        messages = db.listMessages(activeSessionId)
        topics = db.listTopics()
        tasks = db.listTasks()
        auditList = db.listAudit()
        diagnostics = db.getDiagnosticsSnapshot()
    }

    fun submitQuery(
        rawText: String,
        mode: InputMode,
        durationSec: Int? = null,
        voiceLatencyMs: Long? = null
    ) {
        val clean = rawText.trim()
        if (clean.isEmpty() || isProcessing) return
        isProcessing = true
        preferWelcome = false

        scope.launch {
            try {
                val reply = orchestrator.handleTurn(
                    sessionId = activeSessionId,
                    userText = clean,
                    inputMode = mode,
                    voiceDurationSec = durationSec,
                    voiceLatencyMs = voiceLatencyMs,
                    topicId = selectedTopicId,
                    settings = settings
                )
                db.saveChatMessage(reply)
                refreshAllState()

                // Text input => silent text only; Voice input => Text + Auto Voice
                if (mode == InputMode.VOICE && settings.autoSpeakVoiceReplies) {
                    voiceEngine.speak(reply.assistantText, settings.ttsRate, settings.ttsPitch)
                }
            } finally {
                isProcessing = false
            }
        }
    }

    val filePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        PdfExtractor.extractFromUri(context, uri)
            .onSuccess { extracted ->
                val targetTopic = selectedTopicId ?: "topic-general"
                db.addDocumentWithPages(
                    title = extracted.title,
                    topicId = targetTopic,
                    folder = "المحاضرات",
                    subject = "ملفات مرفقة",
                    pages = extracted.pages
                )
                refreshAllState()
                statusNotice = "تمت فهرسة «${extracted.title}» (${extracted.pages.size} صفحات)."
            }
            .onFailure { err ->
                val msg = err.message ?: "تعذر قراءة الملف المختار."
                db.logDiagnosticError("file_parse", msg)
                diagnostics = db.getDiagnosticsSnapshot()
                statusNotice = msg
            }
    }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Scaffold(
            containerColor = DeepNavyBg,
            bottomBar = {
                NavigationBar(
                    containerColor = NavySurface,
                    contentColor = TextPrimary
                ) {
                    WorkspaceDestination.entries.forEach { dest ->
                        val selected = destination == dest
                        val icon = when (dest) {
                            WorkspaceDestination.HOME -> Icons.Filled.Home
                            WorkspaceDestination.STUDY -> Icons.Filled.School
                            WorkspaceDestination.KNOWLEDGE -> Icons.Filled.Psychology
                            WorkspaceDestination.TASKS -> Icons.Filled.Event
                            WorkspaceDestination.SETTINGS -> Icons.Filled.Settings
                        }
                        NavigationBarItem(
                            selected = selected,
                            onClick = { destination = dest },
                            icon = { Icon(icon, contentDescription = dest.label) },
                            label = { Text(dest.label, fontSize = 11.sp, maxLines = 1) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = CyanGlow,
                                selectedTextColor = Color.White,
                                indicatorColor = Color(0x333B82F6),
                                unselectedIconColor = TextSecondary,
                                unselectedTextColor = TextSecondary
                            )
                        )
                    }
                }
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(DeepNavyBg)
                    .padding(innerPadding)
            ) {
                when (destination) {
                    WorkspaceDestination.HOME -> HomeScreen(
                        messages = messages,
                        preferWelcome = preferWelcome,
                        topics = topics,
                        selectedTopicId = selectedTopicId,
                        sessionsCount = sessions.size,
                        inputText = inputText,
                        isProcessing = isProcessing,
                        isListening = isListening,
                        partialVoiceText = partialVoiceText,
                        preservedDraft = preservedDraft,
                        statusNotice = statusNotice,
                        onDismissNotice = { statusNotice = null },
                        onInputChange = { inputText = it },
                        onBackToWelcome = { preferWelcome = true },
                        onOpenSessions = { showSessionsDialog = true },
                        onNewSession = {
                            val created = db.createSession(topicId = selectedTopicId)
                            activeSessionId = created.id
                            preferWelcome = false
                            refreshAllState()
                        },
                        onSelectTopic = { tid ->
                            selectedTopicId = tid
                            db.updateSessionTopic(activeSessionId, tid)
                            refreshAllState()
                        },
                        onSendText = { txt ->
                            submitQuery(txt, InputMode.TEXT)
                            inputText = ""
                        },
                        onStartVoice = {
                            isListening = true
                            partialVoiceText = ""
                            voiceEngine.startPushToTalk(
                                onPartial = { partialVoiceText = it },
                                onFinal = { finalTxt, sec, latMs ->
                                    isListening = false
                                    partialVoiceText = ""
                                    submitQuery(finalTxt, InputMode.VOICE, sec, latMs)
                                },
                                onMuteSavedDraft = { draft ->
                                    isListening = false
                                    partialVoiceText = ""
                                    preservedDraft = draft
                                },
                                onError = { err ->
                                    isListening = false
                                    db.logDiagnosticError("voice", err)
                                    diagnostics = db.getDiagnosticsSnapshot()
                                    statusNotice = err
                                }
                            )
                        },
                        onMuteKeepDraft = {
                            val saved = voiceEngine.muteAndFreeze()
                            isListening = false
                            partialVoiceText = ""
                            if (saved.isNotBlank()) preservedDraft = saved
                        },
                        onStopAndSendVoice = {
                            voiceEngine.stopAndFinalize()
                        },
                        onSendDraft = { draft ->
                            preservedDraft = ""
                            submitQuery(draft, InputMode.VOICE)
                        },
                        onClearDraft = { preservedDraft = "" },
                        onSpeakText = { txt ->
                            voiceEngine.speak(txt, settings.ttsRate, settings.ttsPitch)
                        },
                        onPickFile = {
                            filePicker.launch(arrayOf("application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"))
                        },
                        onConfirmBiometric = { msg ->
                            val tool = msg.pendingTool ?: return@HomeScreen
                            onRequestBiometric("تأكيد العملية الحساسة", "تحقق لتنفيذ العملية") {
                                val res = toolRouter.execute(
                                    toolName = tool,
                                    params = msg.pendingParams,
                                    biometricVerified = true,
                                    requireBiometricForSensitive = settings.requireBiometricForSensitive
                                )
                                statusNotice = res.message
                                refreshAllState()
                            }
                        }
                    )

                    WorkspaceDestination.STUDY -> StudyScreen(
                        db = db,
                        onAskTopic = { prompt ->
                            destination = WorkspaceDestination.HOME
                            submitQuery(prompt, InputMode.TEXT)
                        }
                    )

                    WorkspaceDestination.KNOWLEDGE -> KnowledgeScreen(
                        db = db,
                        topics = topics,
                        onAddTopic = { name, desc ->
                            db.addTopic(name, desc)
                            refreshAllState()
                        },
                        onDeleteTopic = { tid ->
                            db.deleteTopic(tid)
                            refreshAllState()
                        },
                        onPickFile = {
                            filePicker.launch(arrayOf("application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"))
                        }
                    )

                    WorkspaceDestination.TASKS -> TasksScreen(
                        tasks = tasks,
                        auditList = auditList,
                        onToggle = { id -> db.toggleTask(id); refreshAllState() },
                        onDelete = { id -> db.deleteTask(id); refreshAllState() }
                    )

                    WorkspaceDestination.SETTINGS -> SettingsDiagnosticsScreen(
                        settings = settings,
                        diagnostics = diagnostics,
                        onUpdateSettings = { settings = it },
                        onClearErrors = { db.clearDiagnosticErrors(); refreshAllState() },
                        onCopyDiagnostics = { report ->
                            clipboard.setText(AnnotatedString(report))
                            statusNotice = "تم نسخ تقرير التشخيص بنجاح ✓"
                        }
                    )
                }
            }
        }

        if (showSessionsDialog) {
            AlertDialog(
                onDismissRequest = { showSessionsDialog = false },
                containerColor = NavySurface,
                titleContentColor = TextPrimary,
                textContentColor = TextPrimary,
                title = { Text("المحادثات المحفوظة", fontWeight = FontWeight.Bold) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                val created = db.createSession(topicId = selectedTopicId)
                                activeSessionId = created.id
                                preferWelcome = false
                                refreshAllState()
                                showSessionsDialog = false
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("+ محادثة جديدة")
                        }
                        LazyColumn(
                            modifier = Modifier.height(240.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            items(sessions) { sess ->
                                val active = sess.id == activeSessionId
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(if (active) Color(0x333B82F6) else NavyCard)
                                        .clickable {
                                            activeSessionId = sess.id
                                            preferWelcome = false
                                            showSessionsDialog = false
                                        }
                                        .padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(sess.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(sess.updatedAt, fontSize = 11.sp, color = TextSecondary)
                                    }
                                    if (sessions.size > 1) {
                                        IconButton(onClick = {
                                            db.deleteSession(sess.id)
                                            if (activeSessionId == sess.id) {
                                                activeSessionId = db.listSessions().firstOrNull()?.id ?: ""
                                            }
                                            refreshAllState()
                                        }) {
                                            Icon(Icons.Filled.Delete, contentDescription = "حذف", tint = TextSecondary)
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                confirmButton = {
                    TextButton(onClick = { showSessionsDialog = false }) {
                        Text("إغلاق", color = CyanGlow)
                    }
                }
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HomeScreen(
    messages: List<ChatMessageItem>,
    preferWelcome: Boolean,
    topics: List<com.sada.ai.model.TopicItem>,
    selectedTopicId: String?,
    sessionsCount: Int,
    inputText: String,
    isProcessing: Boolean,
    isListening: Boolean,
    partialVoiceText: String,
    preservedDraft: String,
    statusNotice: String?,
    onDismissNotice: () -> Unit,
    onInputChange: (String) -> Unit,
    onBackToWelcome: () -> Unit,
    onOpenSessions: () -> Unit,
    onNewSession: () -> Unit,
    onSelectTopic: (String?) -> Unit,
    onSendText: (String) -> Unit,
    onStartVoice: () -> Unit,
    onMuteKeepDraft: () -> Unit,
    onStopAndSendVoice: () -> Unit,
    onSendDraft: (String) -> Unit,
    onClearDraft: () -> Unit,
    onSpeakText: (String) -> Unit,
    onPickFile: () -> Unit,
    onConfirmBiometric: (ChatMessageItem) -> Unit
) {
    val isChatActive = messages.isNotEmpty() && !preferWelcome
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.size - 1)
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Header Bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(NavySurface)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            if (isChatActive) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    // RTL Back Arrow pointing RIGHT
                    IconButton(
                        onClick = onBackToWelcome,
                        modifier = Modifier
                            .size(38.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0x1AFFFFFF))
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "رجوع", tint = TextPrimary)
                    }
                    Column {
                        Text("SADA", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        Text("متصل الآن", color = Color(0xFF34D399), fontSize = 11.sp)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(
                        onClick = onOpenSessions,
                        border = BorderStroke(1.dp, NavyBorder),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        Icon(Icons.Filled.Forum, contentDescription = null, tint = CyanGlow, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("($sessionsCount)", color = TextPrimary, fontSize = 12.sp)
                    }
                    IconButton(onClick = onNewSession) {
                        Icon(Icons.Filled.Add, contentDescription = "محادثة جديدة", tint = CyanGlow)
                    }
                }
            } else {
                OutlinedButton(
                    onClick = onOpenSessions,
                    border = BorderStroke(1.dp, NavyBorder),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Filled.Forum, contentDescription = null, tint = CyanGlow, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("المحادثات ($sessionsCount)", color = TextPrimary, fontSize = 12.sp)
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("SADA", color = CyanGlow, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                    Text("مساعدك الذكي الشامل", color = TextSecondary, fontSize = 11.sp)
                }
                Spacer(Modifier.width(48.dp))
            }
        }

        if (statusNotice != null) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFF1E3A8A))
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(statusNotice, color = Color.White, fontSize = 12.sp, modifier = Modifier.weight(1f))
                TextButton(onClick = onDismissNotice) {
                    Text("حسناً", color = CyanGlow, fontSize = 12.sp)
                }
            }
        }

        // Main Body: Idle Welcome OR Active Chat
        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            if (!isChatActive) {
                LazyColumn(
                    modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                    contentPadding = PaddingValues(vertical = 20.dp)
                ) {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = NavyCard),
                            border = BorderStroke(1.dp, NavyBorder),
                            shape = RoundedCornerShape(18.dp)
                        ) {
                            Text(
                                "مرحباً بك، كيف يمكنني مساعدتك اليوم؟",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                fontSize = 17.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.padding(horizontal = 20.dp, vertical = 14.dp)
                            )
                        }
                    }

                    // Glowing Voice Orb (No 3D Robot)
                    item {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Box(
                                modifier = Modifier
                                    .size(104.dp)
                                    .clip(CircleShape)
                                    .background(Brush.linearGradient(listOf(ElectricBlue, VioletGlow)))
                                    .border(2.dp, CyanGlow, CircleShape)
                                    .clickable { if (isListening) onStopAndSendVoice() else onStartVoice() },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    if (isListening) Icons.Filled.Stop else Icons.Filled.Mic,
                                    contentDescription = "تحدث",
                                    tint = Color.White,
                                    modifier = Modifier.size(40.dp)
                                )
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(
                                if (isListening) "SADA يستمع ..." else "اضغط للتحدث",
                                color = CyanGlow,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }

                    // 4 Quick Suggestion Cards
                    item {
                        val suggestions = listOf(
                            Triple("مساعدة في الدراسة", "اشرح صفحة 12 من محاضرتي", Icons.Filled.School),
                            Triple("ابحث في ملفاتي", "ما هي شروط الجمود Deadlock في ملفاتي؟", Icons.Filled.Book),
                            Triple("أنشئ تذكيراً أو مهمة", "ذكرني بمراجعة الفصل الثاني بعد 15 دقيقة", Icons.Filled.Event),
                            Triple("اشرح لي موضوعاً ما", "ابحث في الإنترنت عن الذكاء الاصطناعي", Icons.Filled.Lightbulb)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            suggestions.chunked(2).forEach { rowItems ->
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                    rowItems.forEach { (title, prompt, icon) ->
                                        Card(
                                            colors = CardDefaults.cardColors(containerColor = NavyCard),
                                            border = BorderStroke(1.dp, NavyBorder),
                                            shape = RoundedCornerShape(16.dp),
                                            modifier = Modifier
                                                .weight(1f)
                                                .clickable(enabled = !isProcessing) { onSendText(prompt) }
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(14.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                                            ) {
                                                Icon(icon, contentDescription = null, tint = CyanGlow, modifier = Modifier.size(22.dp))
                                                Text(title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    contentPadding = PaddingValues(vertical = 14.dp)
                ) {
                    items(messages) { msg ->
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            // User Bubble
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Start) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(ElectricBlue)
                                        .padding(horizontal = 14.dp, vertical = 10.dp)
                                ) {
                                    Column {
                                        if (msg.inputMode == InputMode.VOICE) {
                                            Text(
                                                "رسالة صوتية (${msg.voiceDurationSec ?: 3} ث)",
                                                fontSize = 11.sp,
                                                color = Color(0xFFDBEAFE)
                                            )
                                        }
                                        Text(msg.userText, color = Color.White, fontSize = 14.sp)
                                    }
                                }
                            }

                            // SADA Assistant Bubble
                            Card(
                                colors = CardDefaults.cardColors(containerColor = NavyCard),
                                border = BorderStroke(1.dp, NavyBorder),
                                shape = RoundedCornerShape(18.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(msg.assistantText, color = TextPrimary, fontSize = 14.sp, lineHeight = 22.sp)

                                    if (msg.citations.isNotEmpty()) {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(NavySurface)
                                                .padding(10.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Text("مصادر الإجابة:", color = CyanGlow, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                            msg.citations.forEach { cit ->
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween
                                                ) {
                                                    Text(cit.title, color = Color.White, fontSize = 12.sp, modifier = Modifier.weight(1f))
                                                    Text(cit.pageRangeLabel, color = CyanGlow, fontSize = 12.sp)
                                                }
                                            }
                                        }
                                    }

                                    if (msg.showKnowledgeActions) {
                                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            listOf(
                                                "تلخيص المحتوى" to "تلخيص المحتوى",
                                                "مزيد من التفاصيل" to "مزيد من التفاصيل",
                                                "اختبرني" to "اختبرني"
                                            ).forEach { (label, prompt) ->
                                                OutlinedButton(
                                                    onClick = { onSendText(prompt) },
                                                    enabled = !isProcessing,
                                                    border = BorderStroke(1.dp, NavyBorder),
                                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                                                ) {
                                                    Text(label, color = TextPrimary, fontSize = 11.sp)
                                                }
                                            }
                                        }
                                    }

                                    if (msg.requiresConfirmation) {
                                        Button(
                                            onClick = { onConfirmBiometric(msg) },
                                            colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue)
                                        ) {
                                            Text("تأكيد بالبصمة", fontSize = 12.sp)
                                        }
                                    }

                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        TextButton(onClick = { onSpeakText(msg.assistantText) }) {
                                            Icon(Icons.Filled.VolumeUp, contentDescription = null, tint = CyanGlow, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("استماع 🔊", color = CyanGlow, fontSize = 12.sp)
                                        }
                                        Text(msg.timestamp, color = TextSecondary, fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Mic Strip / Draft / Topic Filter / Composer
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(NavySurface)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (isListening) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = NavyCard),
                    border = BorderStroke(1.dp, CyanGlow)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            if (partialVoiceText.isNotBlank()) partialVoiceText else "SADA يستمع ...",
                            color = CyanGlow,
                            fontSize = 13.sp
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = onMuteKeepDraft, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Filled.Pause, contentDescription = null, tint = Color(0xFFFBBF24), modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("كتم وحفظ", color = Color(0xFFFBBF24), fontSize = 12.sp)
                            }
                            Button(
                                onClick = onStopAndSendVoice,
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Filled.Stop, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("إيقاف وإرسال", fontSize = 12.sp)
                            }
                        }
                    }
                }
            } else if (preservedDraft.isNotBlank()) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = NavyCard),
                    border = BorderStroke(1.dp, ElectricBlue)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("مسودة: $preservedDraft", color = Color.White, fontSize = 12.sp, modifier = Modifier.weight(1f))
                        TextButton(onClick = onClearDraft) { Text("تجاهل", color = TextSecondary, fontSize = 11.sp) }
                        Button(onClick = { onSendDraft(preservedDraft) }, colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue)) {
                            Text("إرسال", fontSize = 11.sp)
                        }
                    }
                }
            }

            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                item {
                    FilterChip(
                        selected = selectedTopicId == null,
                        onClick = { onSelectTopic(null) },
                        label = { Text("كل الملفات", fontSize = 11.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = ElectricBlue,
                            selectedLabelColor = Color.White,
                            labelColor = TextSecondary
                        )
                    )
                }
                items(topics) { topic ->
                    FilterChip(
                        selected = selectedTopicId == topic.id,
                        onClick = { onSelectTopic(topic.id) },
                        label = { Text(topic.name, fontSize = 11.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = ElectricBlue,
                            selectedLabelColor = Color.White,
                            labelColor = TextSecondary
                        )
                    )
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                IconButton(
                    onClick = onPickFile,
                    modifier = Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(NavyCard)
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "إرفاق ملف", tint = CyanGlow)
                }

                OutlinedTextField(
                    value = inputText,
                    onValueChange = onInputChange,
                    placeholder = { Text("اكتب رسالتك هنا ...", color = TextSecondary, fontSize = 13.sp) },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = ElectricBlue,
                        unfocusedBorderColor = NavyBorder,
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f)
                )

                IconButton(
                    onClick = { if (isListening) onStopAndSendVoice() else onStartVoice() },
                    modifier = Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(if (isListening) Color(0xFFDC2626) else NavyCard)
                ) {
                    Icon(Icons.Filled.Mic, contentDescription = "صوت", tint = Color.White)
                }

                IconButton(
                    onClick = { onSendText(inputText) },
                    enabled = !isProcessing && inputText.isNotBlank(),
                    modifier = Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(if (!isProcessing && inputText.isNotBlank()) ElectricBlue else NavyCard)
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "إرسال", tint = Color.White)
                }
            }
        }
    }
}

@Composable
private fun StudyScreen(db: SadaDatabase, onAskTopic: (String) -> Unit) {
    val chunks = remember { db.listChunks() }
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("المساعد الدراسي والمحاضرات", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            Text("اختر أي صفحة لشرحها أو توليد اختبار سريع منها.", color = TextSecondary, fontSize = 12.sp)
        }
        items(chunks) { ch ->
            Card(
                colors = CardDefaults.cardColors(containerColor = NavyCard),
                border = BorderStroke(1.dp, NavyBorder),
                shape = RoundedCornerShape(14.dp)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${ch.docTitle} · ص ${ch.pageNumber}", color = CyanGlow, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(ch.content, color = TextPrimary, fontSize = 13.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = { onAskTopic("اشرح صفحة ${ch.pageNumber} من ${ch.docTitle}") }) {
                            Text("اشرح مع صدى", color = ElectricBlue)
                        }
                        TextButton(onClick = { onAskTopic("اختبرني في ${ch.subject}") }) {
                            Text("اختبرني", color = VioletGlow)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun KnowledgeScreen(
    db: SadaDatabase,
    topics: List<com.sada.ai.model.TopicItem>,
    onAddTopic: (String, String) -> Unit,
    onDeleteTopic: (String) -> Unit,
    onPickFile: () -> Unit
) {
    var topicName by remember { mutableStateOf("") }
    var searchQuery by remember { mutableStateOf("قواعد البيانات") }
    var activeTopic by remember { mutableStateOf<String?>(null) }
    val searchResults = remember(searchQuery, activeTopic, topics) {
        if (searchQuery.isBlank()) emptyList() else db.searchKnowledgeHybrid(searchQuery, activeTopic)
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("المواضيع ومكتبة المعرفة", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = topicName,
                    onValueChange = { topicName = it },
                    placeholder = { Text("موضوع جديد...", color = TextSecondary, fontSize = 12.sp) },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ElectricBlue, unfocusedBorderColor = NavyBorder, focusedTextColor = Color.White, unfocusedTextColor = Color.White),
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = {
                        if (topicName.isNotBlank()) {
                            onAddTopic(topicName.trim(), "موضوع دراسي مخصص")
                            topicName = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue)
                ) {
                    Text("+ موضوع")
                }
            }
            Spacer(Modifier.height(8.dp))
            Button(
                onClick = onPickFile,
                colors = ButtonDefaults.buttonColors(containerColor = NavyCard),
                border = BorderStroke(1.dp, CyanGlow),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("استيراد ملف PDF / DOCX / TXT من الجهاز", color = CyanGlow)
            }
        }

        items(topics) { t ->
            Card(
                colors = CardDefaults.cardColors(containerColor = NavyCard),
                border = BorderStroke(1.dp, if (activeTopic == t.id) CyanGlow else NavyBorder),
                modifier = Modifier.fillMaxWidth().clickable { activeTopic = if (activeTopic == t.id) null else t.id }
            ) {
                Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Folder, contentDescription = null, tint = CyanGlow)
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(t.name, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(t.description, color = TextSecondary, fontSize = 12.sp)
                    }
                    if (t.id != "topic-general") {
                        IconButton(onClick = { onDeleteTopic(t.id) }) {
                            Icon(Icons.Filled.Delete, contentDescription = "حذف", tint = TextSecondary)
                        }
                    }
                }
            }
        }

        item {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                label = { Text("ابحث في المعرفة", color = CyanGlow) },
                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ElectricBlue, unfocusedBorderColor = NavyBorder, focusedTextColor = Color.White, unfocusedTextColor = Color.White),
                modifier = Modifier.fillMaxWidth()
            )
        }

        items(searchResults) { res ->
            Card(colors = CardDefaults.cardColors(containerColor = NavySurface), border = BorderStroke(1.dp, NavyBorder)) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text("${res.docTitle} · ص ${res.pageNumber}", color = CyanGlow, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text(res.content, color = TextPrimary, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun TasksScreen(
    tasks: List<com.sada.ai.model.TaskItem>,
    auditList: List<com.sada.ai.model.AuditItem>,
    onToggle: (String) -> Unit,
    onDelete: (String) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text("المهام والتذكيرات (${tasks.size})", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        }
        items(tasks) { t ->
            Card(colors = CardDefaults.cardColors(containerColor = NavyCard), border = BorderStroke(1.dp, NavyBorder)) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = { onToggle(t.id) }) {
                        Icon(
                            Icons.Filled.CheckCircle,
                            contentDescription = null,
                            tint = if (t.completed) Color(0xFF34D399) else TextSecondary
                        )
                    }
                    Text(t.title, color = Color.White, modifier = Modifier.weight(1f), fontSize = 14.sp)
                    IconButton(onClick = { onDelete(t.id) }) {
                        Icon(Icons.Filled.Delete, contentDescription = "حذف", tint = TextSecondary)
                    }
                }
            }
        }

        item {
            HorizontalDivider(color = NavyBorder, modifier = Modifier.padding(vertical = 8.dp))
            Text("سجل التدقيق الأمني", color = CyanGlow, fontWeight = FontWeight.Bold, fontSize = 15.sp)
        }
        items(auditList) { a ->
            Card(colors = CardDefaults.cardColors(containerColor = NavySurface), border = BorderStroke(1.dp, NavyBorder)) {
                Column(modifier = Modifier.padding(10.dp)) {
                    Text("${a.toolName} · ${a.status}", color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                    Text(a.detail, color = TextSecondary, fontSize = 11.sp)
                }
            }
        }
    }
}

@Composable
private fun SettingsDiagnosticsScreen(
    settings: PlatformSettings,
    diagnostics: com.sada.ai.model.DiagnosticsSnapshot,
    onUpdateSettings: (PlatformSettings) -> Unit,
    onClearErrors: () -> Unit,
    onCopyDiagnostics: (String) -> Unit
) {
    val storageStr = String.format(Locale.US, "%.3f", diagnostics.storageMb)
    val totalReq = diagnostics.fastCount + diagnostics.knowledgeCount + diagnostics.researchCount + diagnostics.conversationCount

    val markdownReport = buildString {
        appendLine("# تقرير تشخيص SADA-AI (Android)")
        appendLine("- إجمالي الطلبات: $totalReq (Fast=${diagnostics.fastCount}, Knowledge=${diagnostics.knowledgeCount}, Research=${diagnostics.researchCount}, Conversation=${diagnostics.conversationCount})")
        appendLine("- الجلسات: ${diagnostics.sessionCount} | المواضيع: ${diagnostics.topicCount} | الملفات: ${diagnostics.documentCount} (${diagnostics.pageCount} صفحة)")
        appendLine("- حجم قاعدة البيانات: $storageStr MB")
        appendLine("- متوسط البحث: ${diagnostics.avgRagMs} ms | متوسط الرد: ${diagnostics.avgResponseMs} ms | متوسط الصوت: ${diagnostics.avgVoiceMs} ms")
        appendLine("## الأخطاء (${diagnostics.errors.size})")
        diagnostics.errors.forEach { appendLine("- [${it.timestamp}] (${it.category}): ${it.message}") }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("الإعدادات والصوت", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            Card(colors = CardDefaults.cardColors(containerColor = NavyCard), border = BorderStroke(1.dp, NavyBorder)) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("النطق التلقائي عند التحدث بالصوت", color = TextPrimary, fontSize = 13.sp)
                        Switch(
                            checked = settings.autoSpeakVoiceReplies,
                            onCheckedChange = { onUpdateSettings(settings.copy(autoSpeakVoiceReplies = it)) }
                        )
                    }
                    Text("سرعة الصوت: ${String.format(Locale.US, "%.2fx", settings.ttsRate)}", color = CyanGlow, fontSize = 13.sp)
                    Slider(
                        value = settings.ttsRate,
                        onValueChange = { onUpdateSettings(settings.copy(ttsRate = it)) },
                        valueRange = 0.6f..1.8f,
                        colors = SliderDefaults.colors(thumbColor = CyanGlow, activeTrackColor = ElectricBlue)
                    )
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("التحقق بالبصمة للإجراءات الحساسة", color = TextPrimary, fontSize = 13.sp)
                        Switch(
                            checked = settings.requireBiometricForSensitive,
                            onCheckedChange = { onUpdateSettings(settings.copy(requireBiometricForSensitive = it)) }
                        )
                    }
                }
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("تشخيص النظام والأداء", color = CyanGlow, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Button(
                    onClick = { onCopyDiagnostics(markdownReport) },
                    colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue)
                ) {
                    Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("نسخ تقرير التشخيص", fontSize = 12.sp)
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = NavyCard), border = BorderStroke(1.dp, NavyBorder)) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("إجمالي الطلبات: $totalReq (Fast: ${diagnostics.fastCount} · Knowledge: ${diagnostics.knowledgeCount} · Research: ${diagnostics.researchCount})", color = Color.White, fontSize = 12.sp)
                    Text("الجلسات: ${diagnostics.sessionCount} · المواضيع: ${diagnostics.topicCount} · الملفات: ${diagnostics.documentCount} (${diagnostics.pageCount} صفحة)", color = TextSecondary, fontSize = 12.sp)
                    Text("حجم التخزين الفعلي: $storageStr MB", color = CyanGlow, fontSize = 12.sp)
                    Text("متوسط البحث (RAG): ${diagnostics.avgRagMs} ms · الرد الكلي: ${diagnostics.avgResponseMs} ms · الصوت: ${diagnostics.avgVoiceMs} ms", color = TextSecondary, fontSize = 12.sp)
                }
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("سجل الأخطاء (${diagnostics.errors.size})", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                if (diagnostics.errors.isNotEmpty()) {
                    TextButton(onClick = onClearErrors) { Text("مسح", color = Color(0xFFFCA5A5)) }
                }
            }
        }

        items(diagnostics.errors) { err ->
            Card(colors = CardDefaults.cardColors(containerColor = NavySurface), border = BorderStroke(1.dp, NavyBorder)) {
                Text("[${err.category}] ${err.timestamp} — ${err.message}", color = Color(0xFFFCA5A5), fontSize = 12.sp, modifier = Modifier.padding(10.dp))
            }
        }
    }
}
