import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Copy,
  FileText,
  FileUp,
  FolderOpen,
  Globe,
  GraduationCap,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  MessagesSquare,
  Mic,
  MicOff,
  Pause,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ChatSession,
  KnowledgeTopic,
  PlatformConfig,
  SadaUnifiedMessage,
  ScheduledTask,
  StudyQuizQuestion,
  VoiceState,
  WorkingContext,
} from '../types/assistant';
import { stopSpeaking } from '../lib/tts';

interface HomeChatViewProps {
  config: PlatformConfig;
  sessions: ChatSession[];
  activeSessionId: string;
  topics: KnowledgeTopic[];
  selectedTopicId: string | null;
  messages: SadaUnifiedMessage[];
  context: WorkingContext;
  isProcessing: boolean;
  voiceState: VoiceState;
  interimText: string;
  capturedDraft: string;
  elapsedSec: number;
  micError: string | null;
  audioLevels: number[];
  quizBank: StudyQuizQuestion[];
  tasks: ScheduledTask[];
  onSelectTopic: (topicId: string | null) => void;
  onSelectSession: (sessionId: string) => void;
  onCreateNewSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  onSendMessage: (text: string, mode?: 'text' | 'voice') => void;
  onStartPushToTalk: () => void;
  onStopAndSendVoice: () => void;
  onMuteAndFreezeVoice: () => void;
  onClearVoiceDraft: () => void;
  onOpenVoiceOrb: () => void;
  onInterruptSpeech: () => void;
  onSpeakText: (text: string) => void;
  onImportQuickFile: (file: File, topicId: string | null) => void;
  onAddQuickText: (
    title: string,
    content: string,
    askAfterSave: boolean,
    topicId: string | null
  ) => void;
  onConfirmSensitiveStep: (confirmed: boolean) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAnswerQuiz: (quiz: StudyQuizQuestion, selectedIndex: number) => void;
  onNavigateTab: (dest: 'study' | 'knowledge' | 'tasks' | 'settings') => void;
}

export function SadaLogoMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sadaGrad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <path
        d="M44 16C44 12.5 39.2 10 32.5 10C24 10 18 14.8 18 21.5C18 28.5 25 30.8 33 32.8C41 34.8 47 37.5 47 44.5C47 51.2 40.2 55 31.5 55C23.5 55 18 51.5 17 46.5"
        stroke="url(#sadaGrad)"
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <circle cx="48" cy="18" r="4" fill="#38BDF8" />
      <circle cx="16" cy="46" r="3.5" fill="#A78BFA" />
    </svg>
  );
}

const SUGGESTION_CARDS = [
  {
    title: 'مساعدة في الدراسة',
    prompt: 'اشرح صفحة 12 من محاضرتي',
    icon: GraduationCap,
    iconBg: 'bg-blue-500/20 text-blue-300',
  },
  {
    title: 'ابحث في ملفاتي',
    prompt: 'ما هي شروط الجمود Deadlock في ملفاتي؟',
    icon: BookOpen,
    iconBg: 'bg-cyan-500/20 text-cyan-300',
  },
  {
    title: 'أنشئ تذكيراً أو مهمة',
    prompt: 'ذكرني بمراجعة الفصل الثاني بعد 15 دقيقة',
    icon: CalendarCheck,
    iconBg: 'bg-indigo-500/20 text-indigo-300',
  },
  {
    title: 'اشرح لي موضوعاً ما',
    prompt: 'ابحث في الإنترنت عن حالة الطقس في الرياض',
    icon: Lightbulb,
    iconBg: 'bg-amber-500/20 text-amber-300',
  },
];

function formatDuration(sec?: number): string {
  const safe = Math.max(1, sec ?? 4);
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function HomeChatView({
  config,
  sessions,
  activeSessionId,
  topics,
  selectedTopicId,
  messages,
  context,
  isProcessing,
  voiceState,
  interimText,
  capturedDraft,
  elapsedSec,
  micError,
  audioLevels,
  quizBank,
  tasks,
  onSelectTopic,
  onSelectSession,
  onCreateNewSession,
  onDeleteSession,
  onSendMessage,
  onStartPushToTalk,
  onStopAndSendVoice,
  onMuteAndFreezeVoice,
  onClearVoiceDraft,
  onOpenVoiceOrb,
  onInterruptSpeech,
  onSpeakText,
  onImportQuickFile,
  onAddQuickText,
  onConfirmSensitiveStep,
  onToggleTask,
  onDeleteTask,
  onAnswerQuiz,
  onNavigateTab,
}: HomeChatViewProps) {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quizSelections, setQuizSelections] = useState<Record<string, number>>({});
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showQuickTextBox, setShowQuickTextBox] = useState(false);
  const [quickTextTitle, setQuickTextTitle] = useState('');
  const [quickTextBody, setQuickTextBody] = useState('');
  const [showSessionsDrawer, setShowSessionsDrawer] = useState(false);
  const [preferWelcomeScreen, setPreferWelcomeScreen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const isListening = voiceState === 'LISTENING' || voiceState === 'TRANSCRIBING';
  const isSpeaking = voiceState === 'SPEAKING';

  const isChatActive = messages.length > 0 && !preferWelcomeScreen;

  // Automatically enter active chat when new messages arrive
  useEffect(() => {
    if (messages.length > 0) {
      setPreferWelcomeScreen(false);
    }
  }, [messages.length]);

  useEffect(() => {
    if (isChatActive) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [isChatActive, messages.length, isProcessing]);

  const submitTextPrompt = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isProcessing) return;
    setPreferWelcomeScreen(false);
    onSendMessage(trimmed, 'text');
    setInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitTextPrompt(input);
  };

  const handleCopy = async (id: string, txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

  const activeTopicName =
    topics.find((t) => t.id === selectedTopicId)?.name ?? 'كل المكتبة';

  return (
    <div className="relative rounded-3xl bg-gradient-to-b from-[#071029] via-[#060D24] to-[#050B1E] border border-blue-500/20 shadow-[0_20px_60px_rgba(2,6,23,0.75)] overflow-hidden min-h-[74vh] flex flex-col">
      {/* Subtle Ambient Deep-Navy Blue/Violet Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-56 rounded-full bg-blue-600/15 blur-3xl"
      />

      {/* Sessions Slide-Over Drawer */}
      {showSessionsDrawer && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-start" dir="rtl">
          <div className="w-80 max-w-[85vw] h-full bg-[#091330] border-l border-blue-500/25 p-5 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-blue-500/20">
              <div className="flex items-center gap-2">
                <MessagesSquare className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-bold text-white">المحادثات المحفوظة</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSessionsDrawer(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="إغلاق قائمة المحادثات"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onCreateNewSession();
                setPreferWelcomeScreen(false);
                setShowSessionsDrawer(false);
              }}
              className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-l from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all"
            >
              <MessageSquarePlus className="w-4 h-4" />
              محادثة جديدة
            </button>

            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {sessions.map((sess) => {
                const isActive = sess.id === activeSessionId;
                return (
                  <div
                    key={sess.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                      isActive
                        ? 'bg-blue-600/20 border-blue-400/50 text-white'
                        : 'bg-[#0D193D]/70 border-blue-500/15 text-slate-300 hover:border-blue-400/35'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(sess.id);
                        setPreferWelcomeScreen(false);
                        setShowSessionsDrawer(false);
                      }}
                      className="text-right flex-1 min-w-0 space-y-0.5"
                    >
                      <div dir="auto" className="text-xs font-semibold truncate bidi-plaintext">
                        {sess.title}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {sess.messages.length} رسائل · {sess.updatedAt}
                      </div>
                    </button>
                    {sessions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteSession(sess.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg shrink-0"
                        title="حذف المحادثة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => setShowSessionsDrawer(false)}
            className="flex-1 cursor-default"
          />
        </div>
      )}

      {/* Top Header (adapts cleanly between Idle Home & Active Chat) */}
      <header className="relative z-10 px-4 sm:px-6 py-3.5 border-b border-blue-500/15 flex items-center justify-between gap-3 bg-[#071029]/85 backdrop-blur-md">
        {isChatActive ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              {/* RTL Back Arrow pointing RIGHT */}
              <button
                type="button"
                onClick={() => setPreferWelcomeScreen(true)}
                aria-label="العودة للشاشة الرئيسية"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-blue-500/20 text-slate-200 transition-colors shrink-0"
              >
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600/30 to-violet-600/30 border border-blue-400/40 flex items-center justify-center shrink-0">
                <SadaLogoMark className="w-6 h-6" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white tracking-wide">SADA</span>
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
                </div>
                <div className="text-[11px] text-blue-300/80 truncate">
                  {activeTopicName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSessionsDrawer(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#0F1B3F] border border-blue-500/25 hover:border-blue-400/50 text-blue-100 whitespace-nowrap"
              >
                <MessagesSquare className="w-3.5 h-3.5 text-blue-400" />
                <span>المحادثات ({sessions.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onCreateNewSession();
                  setPreferWelcomeScreen(false);
                }}
                title="محادثة جديدة"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-blue-600/25 border border-blue-400/35 hover:bg-blue-600/40 text-blue-200 shrink-0"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={onInterruptSpeech}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/20 border border-rose-400/40 text-rose-200"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>إيقاف</span>
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setShowSessionsDrawer(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#0F1B3F] border border-blue-500/20 hover:border-blue-400/40 text-blue-100 shrink-0"
            >
              <MessagesSquare className="w-4 h-4 text-blue-400" />
              <span>المحادثات ({sessions.length})</span>
            </button>

            <div className="flex items-center gap-2">
              <SadaLogoMark className="w-7 h-7" />
              <div className="text-center">
                <div className="text-base font-extrabold tracking-wider bg-gradient-to-l from-cyan-300 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                  SADA
                </div>
                <div className="text-[10px] text-blue-200/75 leading-none">
                  مساعدك الذكي الشامل
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#0F1B3F] border border-blue-500/20 hover:border-blue-400/40 text-blue-100 whitespace-nowrap shrink-0"
            >
              الصوت {config.ttsRate.toFixed(1)}x
            </button>
          </>
        )}
      </header>

      {/* Main Body: Idle Welcome Screen OR Active Chat Messages */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
        {!isChatActive ? (
          <div className="max-w-2xl mx-auto flex flex-col items-center justify-center text-center gap-6 py-2">
            {/* Glowing Greeting Bubble & Central Voice Orb (NO 3D robot to save RAM) */}
            <div className="space-y-4 flex flex-col items-center">
              <div className="px-5 py-3 rounded-2xl bg-[#0D1A3E]/90 border border-blue-400/30 shadow-[0_0_30px_rgba(59,130,246,0.18)]">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  مرحباً بك، كيف يمكنني مساعدتك اليوم؟
                </h2>
              </div>

              {/* Central Interactive Glowing Voice Orb */}
              <div className="relative flex flex-col items-center gap-2.5 py-2">
                <div
                  aria-hidden="true"
                  className={`absolute -inset-3 rounded-full blur-2xl transition-all duration-500 ${
                    isListening ? 'bg-cyan-500/40 scale-110' : 'bg-blue-600/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={onOpenVoiceOrb}
                  aria-label="اضغط للتحدث مع صدى"
                  className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center bg-gradient-to-tr from-[#0C2661] via-blue-600 to-violet-600 border-2 border-blue-300/60 shadow-[0_0_45px_rgba(37,99,235,0.55)] hover:scale-105 transition-transform cursor-pointer"
                >
                  <span className="absolute inset-1.5 rounded-full border border-white/25" />
                  <Mic className="w-9 h-9 text-white drop-shadow" />
                </button>
                <span className="text-xs font-semibold text-blue-200">
                  {isListening ? 'جاري الاستماع...' : 'اضغط للتحدث'}
                </span>
              </div>
            </div>

            {/* 4 Quick Suggestion Cards */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-right">
              {SUGGESTION_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    disabled={isProcessing}
                    onClick={() => submitTextPrompt(card.prompt)}
                    className="p-4 rounded-2xl bg-[#0C1736]/90 border border-blue-500/25 hover:border-blue-400/60 hover:bg-[#11204A] disabled:opacity-50 transition-all flex items-center gap-3.5 text-right group shadow-sm"
                  >
                    <span
                      className={`inline-flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${card.iconBg}`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white group-hover:text-cyan-200 transition-colors">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {card.prompt}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setPreferWelcomeScreen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600/20 border border-blue-400/40 text-blue-200 hover:bg-blue-600/30"
              >
                متابعة المحادثة الحالية ({messages.length} رسائل)
              </button>
            )}
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-4">
            {messages.map((msg) => {
              const quizId = msg.ui.metadata?.quizId as string | undefined;
              const matchedQuiz = quizId ? quizBank.find((q) => q.id === quizId) : undefined;
              const selectedOpt = quizId ? quizSelections[quizId] : undefined;
              const showKnowledgeActions = Boolean(msg.ui.metadata?.showKnowledgeActions);

              return (
                <article key={msg.message_id} className="space-y-3">
                  {/* User Bubble (Blue on Right in RTL / Left-aligned card clean) */}
                  <div className="flex justify-start">
                    <div className="max-w-[88%] sm:max-w-[78%] px-4 py-3 rounded-2xl rounded-tr-sm bg-gradient-to-l from-blue-600 to-indigo-600 text-white shadow-md space-y-1.5">
                      {msg.inputMode === 'voice' && (
                        <div className="flex items-center justify-between gap-3 pb-1 border-b border-white/20 text-[11px] text-blue-100">
                          <div className="flex items-center gap-1">
                            {[8, 14, 10, 18, 12, 16, 9, 13].map((h, i) => (
                              <span
                                key={i}
                                style={{ height: `${h}px` }}
                                className="w-1 rounded-full bg-white/85"
                              />
                            ))}
                          </div>
                          <span className="font-mono-tabular">{formatDuration(msg.voiceDurationSec)}</span>
                        </div>
                      )}
                      <div dir="auto" className="text-sm font-medium leading-relaxed bidi-plaintext">
                        {msg.userText}
                      </div>
                      <div className="text-[10px] text-blue-100/80 font-mono-tabular">
                        {msg.timestamp}
                      </div>
                    </div>
                  </div>

                  {/* SADA Assistant Card Bubble (Deep Navy) */}
                  <div className="flex items-start gap-2.5 justify-end">
                    <div className="max-w-[92%] sm:max-w-[84%] flex-1 p-4 sm:p-5 rounded-2xl rounded-tl-sm bg-[#0F1936] border border-blue-500/25 text-slate-100 space-y-3 shadow-md">
                      <p
                        dir="auto"
                        className="text-sm text-slate-100 leading-relaxed whitespace-pre-line bidi-plaintext"
                      >
                        {msg.text}
                      </p>

                      {/* Source Citations Card ("مصادر الإجابة") */}
                      {msg.sources.length > 0 && (
                        <div className="p-3 rounded-xl bg-[#09122B] border border-blue-500/20 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-300">
                            {msg.sources[0].origin === 'local' ? (
                              <BookOpen className="w-3.5 h-3.5" />
                            ) : (
                              <Globe className="w-3.5 h-3.5" />
                            )}
                            <span>مصادر الإجابة:</span>
                          </div>
                          <div className="space-y-1.5">
                            {msg.sources.map((src, sIdx) => (
                              <div
                                key={sIdx}
                                className="p-2.5 rounded-lg bg-[#0D1838] border border-blue-500/15 text-xs space-y-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span dir="auto" className="font-semibold text-white bidi-plaintext">
                                    {src.title}
                                  </span>
                                  <span
                                    dir="auto"
                                    className="text-cyan-300 font-medium bidi-plaintext"
                                  >
                                    {src.pageRangeLabel
                                      ? src.pageRangeLabel
                                      : src.page
                                        ? `ص ${src.page}`
                                        : src.date ?? 'مصدر ويب'}
                                  </span>
                                </div>
                                {src.url && (
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    dir="ltr"
                                    className="block truncate text-blue-400 hover:text-blue-300 underline font-mono-tabular"
                                  >
                                    {src.url}
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Knowledge Follow-up Action Chips */}
                      {showKnowledgeActions && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {[
                            { label: 'تلخيص المحتوى', prompt: 'تلخيص المحتوى من نفس الملف' },
                            { label: 'مزيد من التفاصيل', prompt: 'مزيد من التفاصيل حول هذا الموضوع' },
                            { label: 'اختبرني', prompt: 'اختبرني في هذا الموضوع' },
                          ].map((btn) => (
                            <button
                              key={btn.label}
                              type="button"
                              disabled={isProcessing}
                              onClick={() => submitTextPrompt(btn.prompt)}
                              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#13224A] border border-blue-400/30 hover:border-cyan-400/60 text-blue-100 hover:text-white disabled:opacity-50 transition-colors"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Biometric Gate Card */}
                      {msg.ui.component === 'biometric_gate_card' &&
                        context.pendingSensitive?.id === msg.actions[0]?.id && (
                          <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs text-amber-200">
                              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                              <span>يتطلب هذا الإجراء تأكيداً صريحاً بالبصمة أو رمز القفل.</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onConfirmSensitiveStep(true)}
                                className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg whitespace-nowrap"
                              >
                                نعم، متابعة
                              </button>
                              <button
                                type="button"
                                onClick={() => onConfirmSensitiveStep(false)}
                                className="px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/15 text-slate-200 rounded-lg whitespace-nowrap"
                              >
                                إلغاء
                              </button>
                            </div>
                          </div>
                        )}

                      {/* Interactive Reminder Card */}
                      {msg.ui.component === 'reminder_card' && (
                        <div className="p-3 rounded-xl bg-[#09122B] border border-blue-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 text-emerald-300">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span dir="auto" className="bidi-plaintext">
                              {String(msg.ui.metadata?.title ?? '')} ·{' '}
                              {String(msg.ui.metadata?.timeLabel ?? '')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {tasks[0] && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onToggleTask(tasks[0].id)}
                                  className="px-2.5 py-1 bg-white/10 hover:bg-white/15 text-white rounded-md font-medium"
                                >
                                  {tasks[0].completed ? 'مكتمل' : 'إتمام'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTask(tasks[0].id)}
                                  className="px-2.5 py-1 text-rose-300 hover:bg-rose-500/20 rounded-md font-medium"
                                >
                                  إلغاء
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => onNavigateTab('tasks')}
                              className="px-2.5 py-1 text-blue-300 hover:underline font-medium"
                            >
                              المهام
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Interactive Inline Study Quiz Card */}
                      {msg.ui.component === 'quiz_card' && matchedQuiz && (
                        <div className="p-3.5 rounded-xl bg-[#09122B] border border-blue-500/25 space-y-2.5">
                          <div className="text-xs font-semibold text-blue-200">
                            اختر الإجابة الصحيحة:
                          </div>
                          <div className="space-y-1.5">
                            {matchedQuiz.options.map((opt, oIdx) => {
                              const picked = selectedOpt === oIdx;
                              const isRight = matchedQuiz.correctIndex === oIdx;
                              const showFeedback = selectedOpt !== undefined;
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() => {
                                    setQuizSelections((prev) => ({
                                      ...prev,
                                      [matchedQuiz.id]: oIdx,
                                    }));
                                    onAnswerQuiz(matchedQuiz, oIdx);
                                  }}
                                  className={`w-full text-right px-3 py-2 rounded-lg border text-xs transition-colors ${
                                    showFeedback && isRight
                                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 font-semibold'
                                      : showFeedback && picked && !isRight
                                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                                        : 'bg-[#0F1A3A] border-blue-500/20 text-slate-200 hover:border-blue-400/50'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {selectedOpt !== undefined && (
                            <p dir="auto" className="text-xs text-slate-300 pt-1 bidi-plaintext">
                              {matchedQuiz.explanation}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Bubble Action Footer: Explicit "استماع 🔊" + Copy */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-500/15">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              isSpeaking ? onInterruptSpeech() : onSpeakText(msg.text)
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-500/15 hover:bg-blue-500/25 text-blue-200 transition-colors"
                          >
                            {isSpeaking ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                                <span>إيقاف الصوت</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                                <span>استماع 🔊</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.message_id, msg.text)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{copiedId === msg.message_id ? 'تم النسخ' : 'نسخ'}</span>
                          </button>
                        </div>

                        <span className="text-[11px] text-slate-400 font-mono-tabular">
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>

                    <div className="w-8 h-8 rounded-full bg-[#0F1B3F] border border-blue-400/35 flex items-center justify-center shrink-0 mt-1">
                      <SadaLogoMark className="w-5 h-5" />
                    </div>
                  </div>
                </article>
              );
            })}

            {isProcessing && (
              <div className="flex items-center justify-end gap-2.5">
                <div className="px-4 py-3 rounded-2xl bg-[#0F1936] border border-blue-500/25 text-xs text-blue-200 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
                  <span>جاري التفكير وتجهيز الإجابة...</span>
                </div>
              </div>
            )}

            <div ref={chatBottomRef} />
          </div>
        )}
      </div>

      {/* Live Mic Strip (Gemini Live Mute/Keep Draft + Stop/Send) & Quick Text Modal */}
      <div className="relative z-20 px-4 sm:px-6 pb-4 pt-2 border-t border-blue-500/15 bg-[#071029]/95 space-y-2.5">
        {isListening && (
          <div className="max-w-3xl mx-auto p-3.5 rounded-2xl bg-[#0D1A3E] border border-cyan-400/40 space-y-3 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                <span>SADA يستمع ...</span>
                <span className="font-mono-tabular text-slate-300">
                  {formatDuration(elapsedSec)}
                </span>
              </div>

              <div className="flex items-center gap-1 h-6" aria-hidden="true">
                {audioLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    style={{ height: `${Math.max(4, Math.round(lvl * 0.85))}px` }}
                    className="w-1 rounded-full bg-cyan-400 transition-all duration-100"
                  />
                ))}
              </div>
            </div>

            {interimText && (
              <p dir="auto" className="text-xs text-white bg-black/25 px-3 py-2 rounded-xl bidi-plaintext">
                {interimText}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onMuteAndFreezeVoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500/30"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>كتم مع حفظ النص</span>
              </button>

              <button
                type="button"
                onClick={onStopAndSendVoice}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>إيقاف وإرسال</span>
              </button>
            </div>
          </div>
        )}

        {/* Preserved Draft Banner when user clicked Mute/Pause (keeps captured text intact) */}
        {!isListening && capturedDraft && (
          <div className="max-w-3xl mx-auto p-3 rounded-2xl bg-[#0D1A3E] border border-blue-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex-1 min-w-0">
              <span className="text-blue-300 font-semibold ml-1.5">مسودة صوتية محفوظة:</span>
              <span dir="auto" className="text-white bidi-plaintext">
                {capturedDraft}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setInput(capturedDraft);
                  onClearVoiceDraft();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200"
              >
                تعديل
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  const text = capturedDraft;
                  onClearVoiceDraft();
                  onSendMessage(text, 'voice');
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
              >
                إرسال الآن
              </button>
              <button
                type="button"
                onClick={onClearVoiceDraft}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="حذف المسودة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {micError && (
          <p className="max-w-3xl mx-auto text-xs text-amber-200 bg-amber-950/60 border border-amber-500/35 rounded-xl px-3.5 py-2">
            {micError}
          </p>
        )}

        {context.pendingClarification && (
          <div className="max-w-3xl mx-auto p-3 rounded-xl bg-blue-950/60 border border-blue-400/35 text-xs text-blue-100">
            بانتظار تحديد: {context.pendingClarification.missingSlots.join('، ')}
          </div>
        )}

        {/* Quick Text Add Box */}
        {showQuickTextBox && (
          <div className="max-w-3xl mx-auto p-4 rounded-2xl bg-[#0D1838] border border-blue-400/35 space-y-2.5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <FileText className="w-4 h-4 text-cyan-300" />
                <span>إضافة نص أو ملاحظة إلى «{activeTopicName}»</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickTextBox(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              dir="auto"
              value={quickTextTitle}
              onChange={(e) => setQuickTextTitle(e.target.value)}
              placeholder="عنوان الملاحظة أو المحاضرة..."
              className="w-full px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
            />
            <textarea
              rows={3}
              dir="auto"
              value={quickTextBody}
              onChange={(e) => setQuickTextBody(e.target.value)}
              placeholder="اكتب أو الصق النص ليُفهرس فوراً..."
              className="w-full px-3 py-2 text-xs bg-[#070E27] border border-blue-500/25 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={!quickTextBody.trim()}
                onClick={() => {
                  const body = quickTextBody.trim();
                  if (!body) return;
                  onAddQuickText(
                    quickTextTitle.trim() || 'ملاحظة سريعة',
                    body,
                    false,
                    selectedTopicId
                  );
                  setQuickTextTitle('');
                  setQuickTextBody('');
                  setShowQuickTextBox(false);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/15 disabled:opacity-40 text-slate-200 rounded-lg"
              >
                حفظ فقط
              </button>
              <button
                type="button"
                disabled={!quickTextBody.trim() || isProcessing}
                onClick={() => {
                  const body = quickTextBody.trim();
                  if (!body) return;
                  onAddQuickText(
                    quickTextTitle.trim() || 'ملاحظة سريعة',
                    body,
                    true,
                    selectedTopicId
                  );
                  setQuickTextTitle('');
                  setQuickTextBody('');
                  setShowQuickTextBox(false);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg"
              >
                حفظ وشرح الآن
              </button>
            </div>
          </div>
        )}

        {/* Topic Scope Strip + Unified Dark Composer */}
        <div className="max-w-3xl mx-auto space-y-2">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
              <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
              نطاق البحث:
            </span>
            <button
              type="button"
              onClick={() => onSelectTopic(null)}
              className={`px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                selectedTopicId === null
                  ? 'bg-blue-600 border-blue-400 text-white font-semibold'
                  : 'bg-[#0C1736] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
              }`}
            >
              كل الملفات
            </button>
            {topics.map((tp) => (
              <button
                key={tp.id}
                type="button"
                onClick={() => onSelectTopic(tp.id)}
                className={`px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                  selectedTopicId === tp.id
                    ? 'bg-blue-600 border-blue-400 text-white font-semibold'
                    : 'bg-[#0C1736] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                }`}
              >
                {tp.name}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="relative flex items-center gap-2 p-2 rounded-2xl bg-[#0B1535] border border-blue-500/30 focus-within:border-blue-400 shadow-inner"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.pdf,.docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportQuickFile(f, selectedTopicId);
                e.target.value = '';
              }}
            />

            {/* + Button for File / Text Attachment */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowAddMenu((prev) => !prev)}
                aria-label="إضافة ملف أو نص"
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#13224A] hover:bg-blue-600/30 border border-blue-500/25 text-blue-200 transition-colors"
              >
                <Plus className="w-5 h-5" />
              </button>

              {showAddMenu && (
                <div className="absolute bottom-12 right-0 z-40 w-60 p-1.5 rounded-2xl bg-[#0F1B3F] border border-blue-400/35 shadow-2xl space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMenu(false);
                      setShowQuickTextBox(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-blue-600/25 rounded-xl text-right"
                  >
                    <FileText className="w-4 h-4 text-cyan-300 shrink-0" />
                    <span>إضافة نص أو ملاحظة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-blue-600/25 rounded-xl text-right"
                  >
                    <FileUp className="w-4 h-4 text-violet-300 shrink-0" />
                    <span>إرفاق ملف (PDF / DOCX / TXT)</span>
                  </button>
                </div>
              )}
            </div>

            <textarea
              rows={1}
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitTextPrompt(input);
                }
              }}
              placeholder="اكتب رسالتك هنا ..."
              className="flex-1 min-w-0 resize-none bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none py-2 px-1 bidi-plaintext"
            />

            {/* Voice Orb / Mic Controls */}
            <button
              type="button"
              onClick={isListening ? onStopAndSendVoice : onStartPushToTalk}
              aria-label={isListening ? 'إيقاف وإرسال الصوت' : 'تحدث بالميكروفون'}
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl transition-colors shrink-0 ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-[#13224A] hover:bg-blue-600/30 border border-blue-500/25 text-cyan-300'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenVoiceOrb}
              aria-label="وضع الصوت الكامل"
              className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#13224A] hover:bg-violet-600/30 border border-blue-500/25 text-violet-300 shrink-0"
            >
              <Sparkles className="w-4 h-4" />
            </button>

            {/* Submit-Locked Send Button */}
            <button
              type="submit"
              disabled={isProcessing || !input.trim()}
              aria-label="إرسال"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white shadow-md transition-colors shrink-0"
            >
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
