import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, BookOpen, Brain, CheckSquare, Home, Settings, X } from 'lucide-react';
import {
  AuditLogEntry,
  ChatSession,
  DiagnosticsErrorEntry,
  DiagnosticsState,
  KnowledgeTopic,
  LearnedCommandRule,
  PersonalMemoryFact,
  PlatformConfig,
  SadaUnifiedMessage,
  ScheduledTask,
  StudyDocument,
  StudyPlanItem,
  StudyQuizQuestion,
  StudyWeakness,
  WorkingContext,
  WorkspaceDestination,
} from './types/assistant';
import {
  DEFAULT_PLATFORM_CONFIG,
  FORMAL_DIALOGUE_RULES,
  INITIAL_DIAGNOSTICS,
  INITIAL_LEARNED_COMMANDS,
  INITIAL_PERSONAL_MEMORY,
  INITIAL_QUIZ_BANK,
  INITIAL_STUDY_PLAN,
  INITIAL_TASKS,
  INITIAL_TOPICS,
  INITIAL_WEAKNESSES,
  SEED_APPS,
  SEED_DOCUMENTS,
  SPEC_2_CHECKLIST,
} from './data/seedData';
import { indexDocumentsToKnowledgeStore } from './lib/localRag';
import { runSadaOrchestrator } from './lib/conversationEngine';
import { parseStudyFile } from './lib/documentParser';
import { playLocalAlarmChime, speakSadaResponse } from './lib/tts';
import { useSadaPushToTalk } from './hooks/useSadaPushToTalk';
import { HomeChatView, SadaLogoMark } from './components/HomeChatView';
import { StudyView } from './components/StudyView';
import { KnowledgeMemoryView } from './components/KnowledgeMemoryView';
import { TasksAuditView } from './components/TasksAuditView';
import { SettingsSecurityView } from './components/SettingsSecurityView';
import { BiometricPromptModal } from './components/BiometricPromptModal';
import { VoiceOrbModal } from './components/VoiceOrbModal';

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const INITIAL_CONTEXT: WorkingContext = {
  lastDocTitle: null,
  lastDocPage: null,
  lastExcerpt: null,
  lastWebQuery: null,
  lastWebSummary: null,
  lastWebSource: null,
  lastWebUrl: null,
  pendingClarification: null,
  pendingSensitive: null,
  turnCount: 0,
};

function createSession(title = 'محادثة جديدة', topicId: string | null = null): ChatSession {
  const now = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
  return {
    id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title,
    topicId,
    messages: [],
    context: INITIAL_CONTEXT,
    createdAt: now,
    updatedAt: now,
  };
}

const NAV_DESTINATIONS: Array<{
  id: WorkspaceDestination;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'study', label: 'الدراسة', icon: BookOpen },
  { id: 'knowledge', label: 'المعرفة', icon: Brain },
  { id: 'tasks', label: 'المهام', icon: CheckSquare },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
];

export default function App() {
  const [destination, setDestination] = useState<WorkspaceDestination>('home');
  const [isVoiceOrbOpen, setIsVoiceOrbOpen] = useState(false);

  const [config, setConfig] = useState<PlatformConfig>(() => ({
    ...DEFAULT_PLATFORM_CONFIG,
    ...loadStorage<Partial<PlatformConfig>>('sada_spec2_config_v1', DEFAULT_PLATFORM_CONFIG),
  }));
  const [topics, setTopics] = useState<KnowledgeTopic[]>(() =>
    loadStorage('sada_spec2_topics_v1', INITIAL_TOPICS)
  );
  const [documents, setDocuments] = useState<StudyDocument[]>(() =>
    loadStorage('sada_spec2_docs_v1', SEED_DOCUMENTS)
  );
  const [personalMemory, setPersonalMemory] = useState<PersonalMemoryFact[]>(() =>
    loadStorage('sada_spec2_pm_v1', INITIAL_PERSONAL_MEMORY)
  );
  const [learnedRules, setLearnedRules] = useState<LearnedCommandRule[]>(() =>
    loadStorage('sada_spec2_learned_v1', INITIAL_LEARNED_COMMANDS)
  );
  const [tasks, setTasks] = useState<ScheduledTask[]>(() =>
    loadStorage('sada_spec2_tasks_v1', INITIAL_TASKS)
  );
  const [weaknesses, setWeaknesses] = useState<StudyWeakness[]>(() =>
    loadStorage('sada_spec2_weak_v1', INITIAL_WEAKNESSES)
  );
  const [studyPlan, setStudyPlan] = useState<StudyPlanItem[]>(() =>
    loadStorage('sada_spec2_plan_v1', INITIAL_STUDY_PLAN)
  );
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const saved = loadStorage<ChatSession[]>('sada_spec2_sessions_v1', []);
    return saved.length > 0 ? saved : [createSession('المحادثة الرئيسية')];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const savedId = loadStorage<string>('sada_spec2_active_sess_v1', '');
    return savedId;
  });
  const [diagnostics, setDiagnostics] = useState<DiagnosticsState>(() =>
    loadStorage('sada_spec2_diag_v1', INITIAL_DIAGNOSTICS)
  );
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(() =>
    loadStorage('sada_spec2_audit_v1', [])
  );
  const [checkedChecklistIds, setCheckedChecklistIds] = useState<string[]>(() =>
    loadStorage(
      'sada_spec2_chk_v1',
      SPEC_2_CHECKLIST.map((i) => i.id)
    )
  );

  const [isProcessing, setIsProcessing] = useState(false);
  const processingLockRef = useRef(false);

  const [biometricModalAction, setBiometricModalAction] = useState<{
    id: string;
    tool: string;
    parameters: Record<string, string | number | boolean>;
    impactDescription: string;
  } | null>(null);
  const [dueAlertTask, setDueAlertTask] = useState<ScheduledTask | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [activeSessionId, sessions]
  );

  useEffect(() => {
    if (activeSession && activeSession.id !== activeSessionId) {
      setActiveSessionId(activeSession.id);
    }
  }, [activeSession, activeSessionId]);

  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;

  // Local persistence
  useEffect(() => localStorage.setItem('sada_spec2_config_v1', JSON.stringify(config)), [config]);
  useEffect(() => localStorage.setItem('sada_spec2_topics_v1', JSON.stringify(topics)), [topics]);
  useEffect(() => localStorage.setItem('sada_spec2_docs_v1', JSON.stringify(documents)), [documents]);
  useEffect(() => localStorage.setItem('sada_spec2_pm_v1', JSON.stringify(personalMemory)), [personalMemory]);
  useEffect(() => localStorage.setItem('sada_spec2_learned_v1', JSON.stringify(learnedRules)), [learnedRules]);
  useEffect(() => localStorage.setItem('sada_spec2_tasks_v1', JSON.stringify(tasks)), [tasks]);
  useEffect(() => localStorage.setItem('sada_spec2_weak_v1', JSON.stringify(weaknesses)), [weaknesses]);
  useEffect(() => localStorage.setItem('sada_spec2_plan_v1', JSON.stringify(studyPlan)), [studyPlan]);
  useEffect(
    () => localStorage.setItem('sada_spec2_sessions_v1', JSON.stringify(sessions.slice(0, 20))),
    [sessions]
  );
  useEffect(
    () => localStorage.setItem('sada_spec2_active_sess_v1', JSON.stringify(activeSession?.id ?? '')),
    [activeSession?.id]
  );
  useEffect(() => localStorage.setItem('sada_spec2_diag_v1', JSON.stringify(diagnostics)), [diagnostics]);
  useEffect(() => localStorage.setItem('sada_spec2_audit_v1', JSON.stringify(auditLog.slice(0, 40))), [auditLog]);
  useEffect(() => localStorage.setItem('sada_spec2_chk_v1', JSON.stringify(checkedChecklistIds)), [checkedChecklistIds]);

  const vectorChunks = useMemo(() => indexDocumentsToKnowledgeStore(documents), [documents]);

  const logDiagnosticsError = useCallback(
    (category: DiagnosticsErrorEntry['category'], message: string) => {
      const entry: DiagnosticsErrorEntry = {
        id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: new Date().toLocaleTimeString('ar-SA', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        category,
        message,
      };
      setDiagnostics((prev) => ({
        ...prev,
        errorLog: [entry, ...prev.errorLog].slice(0, 40),
      }));
    },
    []
  );

  // Scheduled Task Ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTasks((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (!t.completed && !t.triggered && t.dueAt <= now) {
            changed = true;
            setDueAlertTask(t);
            playLocalAlarmChime();
            if (config.autoSpeakResponse) {
              void speakSadaResponse(`تنبيه مجدول: ${t.title}`, config);
            }
            return { ...t, triggered: true };
          }
          return t;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [config]);

  const appendAudit = useCallback((entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
    const full: AuditLogEntry = {
      ...entry,
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: new Date().toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
    setAuditLog((prev) => [full, ...prev]);
  }, []);

  const handleAddTask = useCallback(
    (task: Omit<ScheduledTask, 'id' | 'createdAt' | 'completed' | 'triggered'>) => {
      const created: ScheduledTask = {
        ...task,
        id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAt: Date.now(),
        completed: false,
        triggered: false,
      };
      setTasks((prev) => [created, ...prev]);
    },
    []
  );

  const handleAddDocument = useCallback((doc: Omit<StudyDocument, 'id' | 'updatedAt'>) => {
    const created: StudyDocument = {
      ...doc,
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setDocuments((prev) => [created, ...prev]);
  }, []);

  const appendMessageToActiveSession = useCallback(
    (message: SadaUnifiedMessage, nextContext?: WorkingContext) => {
      const targetId = activeSessionRef.current?.id;
      const timeLabel = new Date().toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setSessions((prev) =>
        prev.map((sess) => {
          if (sess.id !== targetId) return sess;
          const isFirstMsg = sess.messages.length === 0;
          const autoTitle = isFirstMsg
            ? message.userText.slice(0, 34) + (message.userText.length > 34 ? '…' : '')
            : sess.title;
          return {
            ...sess,
            title: autoTitle,
            messages: [...sess.messages, message],
            context: nextContext ?? sess.context,
            updatedAt: timeLabel,
          };
        })
      );
    },
    []
  );

  const pttRef = useRef<ReturnType<typeof useSadaPushToTalk> | null>(null);

  const handleSendMessage = useCallback(
    async (
      userText: string,
      inputMode: 'text' | 'voice' = 'text',
      voiceDurationSec?: number,
      voiceLatencyMs?: number
    ) => {
      const clean = userText.trim();
      if (!clean || processingLockRef.current) return;

      processingLockRef.current = true;
      setIsProcessing(true);
      pttRef.current?.setVoiceState('THINKING');

      try {
        const currentSess = activeSessionRef.current;
        const result = await runSadaOrchestrator({
          userText: clean,
          inputMode,
          voiceDurationSec,
          topicScopeId: currentSess?.topicId ?? null,
          config,
          documents,
          vectorChunks,
          formalRules: FORMAL_DIALOGUE_RULES,
          personalMemory,
          learnedRules,
          quizBank: INITIAL_QUIZ_BANK,
          apps: SEED_APPS,
          context: currentSess?.context ?? INITIAL_CONTEXT,
        });

        result.createdTasks.forEach(handleAddTask);
        result.createdDocs.forEach(handleAddDocument);
        result.auditEntries.forEach(appendAudit);
        appendMessageToActiveSession(result.message, result.nextContext);

        // Update real Telemetry / Diagnostics
        setDiagnostics((prev) => ({
          routeCounts: {
            ...prev.routeCounts,
            [result.routeCategory]: prev.routeCounts[result.routeCategory] + 1,
          },
          latencySamples: {
            ragMs:
              typeof result.ragMs === 'number'
                ? [...prev.latencySamples.ragMs.slice(-29), result.ragMs]
                : prev.latencySamples.ragMs,
            responseMs: [...prev.latencySamples.responseMs.slice(-29), result.totalMs],
            voiceMs:
              typeof voiceLatencyMs === 'number'
                ? [...prev.latencySamples.voiceMs.slice(-29), voiceLatencyMs]
                : prev.latencySamples.voiceMs,
          },
          errorLog: result.errorNote
            ? [
                {
                  id: `err-${Date.now()}`,
                  timestamp: new Date().toLocaleTimeString('ar-SA', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }),
                  category: result.errorNote.category,
                  message: result.errorNote.message,
                },
                ...prev.errorLog,
              ].slice(0, 40)
            : prev.errorLog,
        }));

        if (result.triggerBiometricFor) {
          setBiometricModalAction(result.triggerBiometricFor);
        }

        // Strict Output Mode: Auto-speak ONLY when user initiated via voice
        if (inputMode === 'voice' && config.autoSpeakResponse && result.message.speech.enabled) {
          pttRef.current?.setVoiceState('SPEAKING');
          await speakSadaResponse(result.message.text, config);
          pttRef.current?.setVoiceState(
            result.nextContext.pendingSensitive || result.nextContext.pendingClarification
              ? 'WAITING_CLARIFICATION'
              : 'IDLE'
          );
        } else {
          pttRef.current?.setVoiceState('IDLE');
        }
      } catch (err) {
        logDiagnosticsError(
          'routing',
          err instanceof Error ? err.message : 'خطأ غير متوقع أثناء معالجة الرسالة.'
        );
        pttRef.current?.setVoiceState('IDLE');
      } finally {
        processingLockRef.current = false;
        setIsProcessing(false);
      }
    },
    [
      appendAudit,
      appendMessageToActiveSession,
      config,
      documents,
      handleAddDocument,
      handleAddTask,
      learnedRules,
      logDiagnosticsError,
      personalMemory,
      vectorChunks,
    ]
  );

  const ptt = useSadaPushToTalk({
    sttLanguage: config.sttLanguage,
    onUtteranceFinal: (transcript, durationSec, latencyMs) => {
      void handleSendMessage(transcript, 'voice', durationSec, latencyMs);
    },
    onVoiceError: (errMsg) => {
      logDiagnosticsError('voice', errMsg);
    },
  });
  pttRef.current = ptt;

  const handleBiometricSuccess = (method: 'fingerprint' | 'device_pin') => {
    if (!biometricModalAction) return;
    const { tool, parameters, impactDescription } = biometricModalAction;
    let verificationText = 'تم التحقق والتنفيذ بنجاح.';

    if (tool === 'file.delete') {
      const folder = String(parameters.folder ?? '');
      const removedCount = documents.filter((d) =>
        folder === 'الملفات المحلية' ? true : d.folder === folder
      ).length;
      setDocuments((prev) =>
        folder === 'الملفات المحلية' ? [] : prev.filter((d) => d.folder !== folder)
      );
      verificationText = `تم التحقق (${
        method === 'fingerprint' ? 'بصمة الإصبع' : 'رمز القفل'
      }) وحذف ${removedCount} ملفات من «${folder}».`;
    } else if (tool === 'whatsapp.send') {
      verificationText = `تم التحقق (${
        method === 'fingerprint' ? 'بصمة الإصبع' : 'رمز القفل'
      }) وإرسال الرسالة إلى ${String(parameters.recipient ?? 'المستلم')}.`;
    }

    appendAudit({
      userRequest: impactDescription,
      toolName: tool,
      parametersSummary: JSON.stringify(parameters),
      riskLevel: 'sensitive_external',
      biometricVerified: true,
      resultStatus: 'executed',
      verificationResult: verificationText,
    });

    const confirmMessage: SadaUnifiedMessage = {
      message_id: `msg-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      userText: 'تأكيد التحقق الأمني',
      inputMode: 'text',
      detectedLanguage: 'ar',
      type: 'action',
      degree: 1,
      engineUsed: 'Tool / Action Engine',
      text: verificationText,
      language: 'ar',
      speech: { enabled: false, interruptible: true },
      sources: [],
      actions: [],
      ui: { component: 'action_card' },
    };

    const nextCtx: WorkingContext = {
      ...(activeSession?.context ?? INITIAL_CONTEXT),
      pendingSensitive: null,
    };
    appendMessageToActiveSession(confirmMessage, nextCtx);
    setBiometricModalAction(null);
    ptt.setVoiceState('IDLE');
  };

  const handleBiometricCancel = () => {
    if (!biometricModalAction) return;
    appendAudit({
      userRequest: biometricModalAction.impactDescription,
      toolName: biometricModalAction.tool,
      parametersSummary: JSON.stringify(biometricModalAction.parameters),
      riskLevel: 'sensitive_external',
      biometricVerified: false,
      resultStatus: 'cancelled',
      verificationResult: 'ألغى المستخدم نافذة التحقق؛ لم يُنفذ الإجراء.',
    });
    setBiometricModalAction(null);
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession?.id
          ? { ...s, context: { ...s.context, pendingSensitive: null } }
          : s
      )
    );
    ptt.setVoiceState('IDLE');
  };

  const handleImportDocumentFile = async (
    file: File,
    topicId: string | null,
    folder: StudyDocument['folder'] = 'المحاضرات',
    subject = 'ملف مرفق'
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const parsed = await parseStudyFile(file);
      handleAddDocument({
        title: parsed.title,
        subject,
        topicId: topicId ?? 'topic-general',
        folder,
        sourceType: parsed.sourceType,
        language: parsed.language,
        pages: parsed.pages,
      });

      const noticeMsg: SadaUnifiedMessage = {
        message_id: `msg-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('ar-SA', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        userText: `إرفاق ملف: ${parsed.title}`,
        inputMode: 'text',
        detectedLanguage: parsed.language,
        type: 'action',
        degree: 2,
        engineUsed: 'Knowledge Engine (RAG + FTS5)',
        text: `تم استخراج وفهرسة «${parsed.title}» (${parsed.pages.length} صفحات) محلياً. يمكنك الآن سؤالي عن أي معلومة بداخله.`,
        language: 'ar',
        speech: { enabled: false, interruptible: true },
        sources: [
          {
            title: parsed.title,
            page: 1,
            pageRangeLabel:
              parsed.pages.length > 1 ? `ص 1–${parsed.pages.length}` : 'ص 1',
            origin: 'local',
          },
        ],
        actions: [],
        ui: { component: 'study_citation_card', metadata: { showKnowledgeActions: true } },
      };
      appendMessageToActiveSession(noticeMsg, {
        ...(activeSessionRef.current?.context ?? INITIAL_CONTEXT),
        lastDocTitle: parsed.title,
        lastDocPage: 1,
      });

      return {
        ok: true,
        message: `تمت قراءة «${parsed.title}» وفهرسة ${parsed.pages.length} صفحة بنجاح.`,
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `تعذر تحليل الملف (${file.name}). تأكد من أنه غير تالف أو مشفر.`;
      logDiagnosticsError('file_parse', msg);
      return { ok: false, message: msg };
    }
  };

  const handleAddQuickText = (
    title: string,
    content: string,
    askAfterSave: boolean,
    topicId: string | null
  ) => {
    const cleanTitle = title.trim() || 'ملاحظة مضافة';
    const cleanContent = content.trim();
    if (!cleanContent) return;

    handleAddDocument({
      title: cleanTitle,
      subject: 'ملاحظات مباشرة',
      topicId: topicId ?? 'topic-general',
      folder: 'المذاكرة',
      sourceType: 'note',
      language: /[\u0600-\u06FF]/.test(cleanContent) ? 'mixed' : 'en',
      pages: [{ pageNumber: 1, heading: cleanTitle, text: cleanContent }],
    });

    if (askAfterSave) {
      void handleSendMessage(`اشرح ولخص هذا النص في الملف الذي أرفقته (${cleanTitle})`, 'text');
      return;
    }

    appendMessageToActiveSession({
      message_id: `msg-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      userText: `إضافة نص: ${cleanTitle}`,
      inputMode: 'text',
      detectedLanguage: 'ar',
      type: 'action',
      degree: 2,
      engineUsed: 'Knowledge Engine (RAG + FTS5)',
      text: `تم حفظ «${cleanTitle}» وفهرسته في مكتبتك المحلية.`,
      language: 'ar',
      speech: { enabled: false, interruptible: true },
      sources: [{ title: cleanTitle, page: 1, pageRangeLabel: 'ص 1', origin: 'local' }],
      actions: [],
      ui: { component: 'study_citation_card', metadata: { showKnowledgeActions: true } },
    });
  };

  const handleAnswerQuiz = (quiz: StudyQuizQuestion, selectedIndex: number) => {
    if (selectedIndex === quiz.correctIndex) return;
    setWeaknesses((prev) => {
      const existing = prev.find(
        (w) => w.docTitle === quiz.docTitle && w.pageNumber === quiz.pageNumber
      );
      if (existing) {
        return prev.map((w) => (w.id === existing.id ? { ...w, mistakes: w.mistakes + 1 } : w));
      }
      return [
        {
          id: `weak-${Date.now()}`,
          subject: quiz.subject,
          topic: quiz.question.slice(0, 55),
          docTitle: quiz.docTitle,
          pageNumber: quiz.pageNumber,
          mistakes: 1,
          lastReviewedAt: new Date().toISOString().slice(0, 10),
          recommendedAction: `مراجعة صفحة ${quiz.pageNumber} من ${quiz.docTitle}`,
        },
        ...prev,
      ];
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#050B1E] text-slate-100">
      {/* Desktop Header */}
      <header className="hidden md:block bg-[#071029]/95 border-b border-blue-500/20 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              setDestination('home');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <SadaLogoMark className="w-8 h-8" />
            <span className="text-lg font-extrabold bg-gradient-to-l from-cyan-300 via-blue-400 to-violet-400 bg-clip-text text-transparent">
              SADA AI
            </span>
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium text-slate-300">
            {NAV_DESTINATIONS.map((item) => {
              const active = destination === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDestination(item.id)}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-white border-blue-400 font-semibold'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              setDestination('home');
              setIsVoiceOrbOpen(true);
              if (ptt.voiceState === 'IDLE') {
                void ptt.startPushToTalk();
              }
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-l from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 rounded-xl transition-all whitespace-nowrap shrink-0 shadow"
          >
            {ptt.voiceState === 'LISTENING' ? 'جاري الاستماع...' : 'تحدث مع صدى'}
          </button>
        </div>
      </header>

      {dueAlertTask && (
        <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-4 rounded-2xl bg-gradient-to-l from-blue-900 to-indigo-900 border border-blue-400/40 text-white flex items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3 text-sm">
              <BellRing className="w-5 h-5 text-cyan-300 shrink-0" />
              <span>
                <strong className="font-semibold">تنبيه مجدول:</strong> {dueAlertTask.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setTasks((prev) =>
                  prev.map((t) => (t.id === dueAlertTask.id ? { ...t, completed: true } : t))
                );
                setDueAlertTask(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white text-[#050B1E] rounded-xl hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              إتمام
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
        {destination === 'home' && (
          <HomeChatView
            config={config}
            sessions={sessions}
            activeSessionId={activeSession?.id ?? ''}
            topics={topics}
            selectedTopicId={activeSession?.topicId ?? null}
            messages={activeSession?.messages ?? []}
            context={activeSession?.context ?? INITIAL_CONTEXT}
            isProcessing={isProcessing}
            voiceState={ptt.voiceState}
            interimText={ptt.interimText}
            capturedDraft={ptt.capturedDraft}
            elapsedSec={ptt.elapsedSec}
            micError={ptt.micError}
            audioLevels={ptt.audioLevels}
            quizBank={INITIAL_QUIZ_BANK}
            tasks={tasks}
            onSelectTopic={(topicId) =>
              setSessions((prev) =>
                prev.map((s) => (s.id === activeSession?.id ? { ...s, topicId } : s))
              )
            }
            onSelectSession={(id) => setActiveSessionId(id)}
            onCreateNewSession={() => {
              const created = createSession('محادثة جديدة', activeSession?.topicId ?? null);
              setSessions((prev) => [created, ...prev]);
              setActiveSessionId(created.id);
            }}
            onDeleteSession={(id) => {
              setSessions((prev) => {
                const remaining = prev.filter((s) => s.id !== id);
                if (remaining.length === 0) {
                  const fresh = createSession('المحادثة الرئيسية');
                  setActiveSessionId(fresh.id);
                  return [fresh];
                }
                if (activeSession?.id === id) {
                  setActiveSessionId(remaining[0].id);
                }
                return remaining;
              });
            }}
            onSendMessage={(txt, mode = 'text') => void handleSendMessage(txt, mode)}
            onStartPushToTalk={() => void ptt.startPushToTalk()}
            onStopAndSendVoice={ptt.stopListening}
            onMuteAndFreezeVoice={ptt.muteAndFreezeListening}
            onClearVoiceDraft={ptt.clearDraft}
            onOpenVoiceOrb={() => setIsVoiceOrbOpen(true)}
            onInterruptSpeech={ptt.interruptSpeaking}
            onSpeakText={(txt) => {
              ptt.setVoiceState('SPEAKING');
              void speakSadaResponse(txt, config).finally(() => {
                ptt.setVoiceState('IDLE');
              });
            }}
            onImportQuickFile={(f, topicId) => void handleImportDocumentFile(f, topicId)}
            onAddQuickText={handleAddQuickText}
            onConfirmSensitiveStep={(confirmed) =>
              void handleSendMessage(confirmed ? 'نعم' : 'إلغاء', 'text')
            }
            onToggleTask={(id) =>
              setTasks((prev) =>
                prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
              )
            }
            onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
            onAnswerQuiz={handleAnswerQuiz}
            onNavigateTab={(dest) => setDestination(dest)}
          />
        )}

        {destination === 'study' && (
          <StudyView
            documents={documents}
            quizBank={INITIAL_QUIZ_BANK}
            weaknesses={weaknesses}
            studyPlan={studyPlan}
            onAskStudyTopic={(prompt) => {
              setDestination('home');
              void handleSendMessage(prompt, 'text');
            }}
            onAnswerQuiz={handleAnswerQuiz}
            onResolveWeakness={(id) => setWeaknesses((prev) => prev.filter((w) => w.id !== id))}
            onTogglePlanItem={(id) =>
              setStudyPlan((prev) =>
                prev.map((p) => (p.id === id ? { ...p, completed: !p.completed } : p))
              )
            }
            onAddPlanItem={(item) =>
              setStudyPlan((prev) => [
                { ...item, id: `plan-${Date.now()}`, completed: false },
                ...prev,
              ])
            }
            onScheduleReminderFromPlan={(item) => {
              handleAddTask({
                title: `مذاكرة: ${item.topic}`,
                type: 'study_session',
                dueAt: Date.now() + 20 * 60 * 1000,
                linkedDocTitle: item.docTitle,
              });
              setDestination('tasks');
            }}
          />
        )}

        {destination === 'knowledge' && (
          <KnowledgeMemoryView
            config={config}
            topics={topics}
            documents={documents}
            vectorChunks={vectorChunks}
            personalMemory={personalMemory}
            learnedRules={learnedRules}
            context={activeSession?.context ?? INITIAL_CONTEXT}
            onAddTopic={(topic) => {
              const id = `topic-${Date.now()}`;
              setTopics((prev) => [
                {
                  ...topic,
                  id,
                  createdAt: new Date().toISOString().slice(0, 10),
                },
                ...prev,
              ]);
              return id;
            }}
            onDeleteTopic={(topicId) => {
              setTopics((prev) => prev.filter((t) => t.id !== topicId));
              setDocuments((prev) =>
                prev.map((d) => (d.topicId === topicId ? { ...d, topicId: 'topic-general' } : d))
              );
            }}
            onImportDocumentFile={(file, topicId, folder, subject) =>
              handleImportDocumentFile(file, topicId, folder, subject)
            }
            onAddDocument={handleAddDocument}
            onDeleteDocument={(id) => setDocuments((prev) => prev.filter((d) => d.id !== id))}
            onAddPersonalFact={(fact) =>
              setPersonalMemory((prev) => [
                {
                  ...fact,
                  id: `pm-${Date.now()}`,
                  createdAt: new Date().toISOString().slice(0, 10),
                },
                ...prev,
              ])
            }
            onTogglePersonalFact={(id) =>
              setPersonalMemory((prev) =>
                prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f))
              )
            }
            onDeletePersonalFact={(id) =>
              setPersonalMemory((prev) => prev.filter((f) => f.id !== id))
            }
            onAddLearnedRule={(rule) =>
              setLearnedRules((prev) => [
                {
                  ...rule,
                  id: `lc-${Date.now()}`,
                  createdAt: new Date().toISOString().slice(0, 10),
                },
                ...prev,
              ])
            }
            onDeleteLearnedRule={(id) => setLearnedRules((prev) => prev.filter((r) => r.id !== id))}
            onToggleTool={(toolName) =>
              setConfig((prev) => ({
                ...prev,
                enabledTools: {
                  ...prev.enabledTools,
                  [toolName]: prev.enabledTools[toolName] === false,
                },
              }))
            }
          />
        )}

        {destination === 'tasks' && (
          <TasksAuditView
            tasks={tasks}
            auditLog={auditLog}
            onAddTask={handleAddTask}
            onToggleTask={(id) =>
              setTasks((prev) =>
                prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
              )
            }
            onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
            onClearAuditLog={() => setAuditLog([])}
          />
        )}

        {destination === 'settings' && (
          <SettingsSecurityView
            config={config}
            diagnostics={diagnostics}
            sessions={sessions}
            topics={topics}
            documents={documents}
            checkedChecklistIds={checkedChecklistIds}
            onUpdateConfig={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
            onToggleChecklist={(id) =>
              setCheckedChecklistIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
              )
            }
            onClearDiagnosticsErrors={() =>
              setDiagnostics((prev) => ({ ...prev, errorLog: [] }))
            }
          />
        )}
      </main>

      {/* Fixed 5-Tab Bottom Navigation Bar on Mobile (All 5 menus always visible) */}
      <nav
        aria-label="التنقل الرئيسي للهاتف"
        className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-[#071029]/95 backdrop-blur-md border-t border-blue-500/20 grid grid-cols-5 h-16 px-1"
      >
        {NAV_DESTINATIONS.map((item) => {
          const active = destination === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setDestination(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl my-1 transition-all ${
                active
                  ? 'text-white bg-gradient-to-tr from-blue-600/35 to-violet-600/35 border border-blue-400/40 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-cyan-300' : ''}`} />
              <span className="text-[11px] leading-tight whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <VoiceOrbModal
        open={isVoiceOrbOpen}
        config={config}
        voiceState={ptt.voiceState}
        interimText={ptt.interimText}
        capturedDraft={ptt.capturedDraft}
        elapsedSec={ptt.elapsedSec}
        micError={ptt.micError}
        audioLevels={ptt.audioLevels}
        latestMessage={
          activeSession?.messages[activeSession.messages.length - 1] ?? null
        }
        onClose={() => setIsVoiceOrbOpen(false)}
        onStartPushToTalk={() => void ptt.startPushToTalk()}
        onStopAndSend={ptt.stopListening}
        onMuteAndFreeze={ptt.muteAndFreezeListening}
        onSendDraft={(txt) => {
          ptt.clearDraft();
          void handleSendMessage(txt, 'voice');
        }}
        onClearDraft={ptt.clearDraft}
        onInterruptSpeech={ptt.interruptSpeaking}
        onSendQuickPrompt={(prompt) => void handleSendMessage(prompt, 'voice')}
        onReplayText={(txt) => {
          ptt.setVoiceState('SPEAKING');
          void speakSadaResponse(txt, config).finally(() => {
            ptt.setVoiceState('IDLE');
          });
        }}
        onOpenVoiceSettings={() => {
          setIsVoiceOrbOpen(false);
          setDestination('settings');
        }}
      />

      <BiometricPromptModal
        pendingAction={biometricModalAction}
        onSuccess={handleBiometricSuccess}
        onCancel={handleBiometricCancel}
      />
    </div>
  );
}
