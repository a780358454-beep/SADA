import { useEffect } from 'react';
import {
  Keyboard,
  Mic,
  MicOff,
  Pause,
  Send,
  Settings2,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PlatformConfig, SadaUnifiedMessage, VoiceState } from '../types/assistant';
import { stopSpeaking } from '../lib/tts';

interface VoiceOrbModalProps {
  open: boolean;
  config: PlatformConfig;
  voiceState: VoiceState;
  interimText: string;
  capturedDraft: string;
  elapsedSec: number;
  micError: string | null;
  audioLevels: number[];
  latestMessage: SadaUnifiedMessage | null;
  onClose: () => void;
  onStartPushToTalk: () => void;
  onStopAndSend: () => void;
  onMuteAndFreeze: () => void;
  onSendDraft: (text: string) => void;
  onClearDraft: () => void;
  onInterruptSpeech: () => void;
  onSendQuickPrompt: (prompt: string) => void;
  onReplayText: (text: string) => void;
  onOpenVoiceSettings: () => void;
}

const ORB_STATUS_TEXT: Record<VoiceState, string> = {
  IDLE: 'اضغط للتحدث مع صدى',
  LISTENING: 'SADA يستمع إليك الآن...',
  TRANSCRIBING: 'جاري التقاط كلامك...',
  THINKING: 'جاري تجهيز الرد...',
  SPEAKING: 'صدى يتحدث الآن',
  INTERRUPTED: 'تم إيقاف الصوت',
  WAITING_CLARIFICATION: 'بانتظار ردك أو تأكيدك',
  EXECUTING: 'جاري التنفيذ...',
  ERROR_RECOVERY: 'حدث تعثر بسيط، أعد المحاولة',
};

const QUICK_VOICE_PROMPTS = [
  'السلام عليكم يا صدى',
  'اشرح صفحة 12 من محاضرتي',
  'ذكرني بمراجعة الملخص بعد 10 دقائق',
];

function formatDuration(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function VoiceOrbModal({
  open,
  config,
  voiceState,
  interimText,
  capturedDraft,
  elapsedSec,
  micError,
  audioLevels,
  latestMessage,
  onClose,
  onStartPushToTalk,
  onStopAndSend,
  onMuteAndFreeze,
  onSendDraft,
  onClearDraft,
  onInterruptSpeech,
  onSendQuickPrompt,
  onReplayText,
  onOpenVoiceSettings,
}: VoiceOrbModalProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isListening = voiceState === 'LISTENING' || voiceState === 'TRANSCRIBING';
  const isSpeaking = voiceState === 'SPEAKING';
  const isThinking = voiceState === 'THINKING' || voiceState === 'EXECUTING';

  const avgEnergy =
    audioLevels.reduce((acc, v) => acc + v, 0) / Math.max(1, audioLevels.length);
  const orbScale = isListening
    ? Math.min(1.22, 1 + (avgEnergy - 4) / 48)
    : isSpeaking
      ? 1.09
      : isThinking
        ? 0.96
        : 1;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050B1E]/95 backdrop-blur-xl flex flex-col justify-between p-5 sm:p-8 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="واجهة المحادثة الصوتية مع صدى"
      dir="rtl"
    >
      {/* Top Bar */}
      <div className="max-w-2xl w-full mx-auto flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenVoiceSettings}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-blue-100 bg-blue-500/15 border border-blue-400/25 hover:bg-blue-500/25 transition-colors whitespace-nowrap shrink-0"
        >
          <Settings2 className="w-4 h-4 text-blue-300" />
          <span>السرعة {config.ttsRate.toFixed(1)}x</span>
        </button>

        <div className="text-xs text-blue-200/80 font-medium text-center">
          {isListening ? (
            <span className="font-mono-tabular text-cyan-300 font-semibold">
              {formatDuration(elapsedSec)}
            </span>
          ) : (
            <span>{config.ttsEngine === 'neural_cloud_tts' ? 'صوت عصبي' : 'صوت محلي'}</span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة الصوت"
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-slate-200 bg-white/10 hover:bg-white/15 transition-colors shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Center Glowing Deep-Navy Voice Orb */}
      <div className="max-w-xl w-full mx-auto flex flex-col items-center text-center gap-5 my-auto py-3">
        <p className="text-base sm:text-lg font-semibold text-white bidi-plaintext" dir="auto">
          {ORB_STATUS_TEXT[voiceState]}
        </p>

        <div className="relative flex items-center justify-center w-56 h-56 sm:w-64 sm:h-64">
          {/* Outer Blue-Violet Atmospheric Glow */}
          <div
            className={`absolute inset-0 rounded-full blur-2xl transition-all duration-500 ${
              isListening
                ? 'bg-blue-500/35 scale-110'
                : isSpeaking
                  ? 'bg-violet-500/35 scale-105'
                  : 'bg-blue-600/20 scale-100'
            }`}
          />
          <div
            className={`absolute inset-4 rounded-full border transition-all duration-300 ${
              isListening
                ? 'border-cyan-400/50'
                : isSpeaking
                  ? 'border-violet-400/50'
                  : 'border-blue-400/25'
            }`}
          />

          <button
            type="button"
            onClick={isListening ? onStopAndSend : onStartPushToTalk}
            aria-label={isListening ? 'إيقاف وإرسال الصوت' : 'بدء التحدث'}
            style={{ transform: `scale(${orbScale})` }}
            className="relative w-40 h-40 sm:w-44 sm:h-44 rounded-full cursor-pointer transition-transform duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400/60 overflow-hidden shadow-[0_0_50px_rgba(37,99,235,0.45)] border border-blue-300/30"
          >
            <span
              className={`absolute inset-0 rounded-full ${
                isListening
                  ? 'bg-gradient-to-tr from-blue-600 via-cyan-500 to-violet-600'
                  : isSpeaking
                    ? 'bg-gradient-to-tr from-violet-600 via-blue-500 to-cyan-400'
                    : isThinking
                      ? 'bg-gradient-to-tr from-slate-800 via-blue-600 to-indigo-500'
                      : 'bg-gradient-to-tr from-[#0B245B] via-blue-600 to-violet-600'
              }`}
            />
            <span className="absolute inset-2 rounded-full bg-gradient-to-b from-white/25 via-transparent to-[#050B1E]/60" />
            <span className="absolute inset-0 flex items-center justify-center">
              {isListening ? (
                <Square className="w-9 h-9 text-white fill-white/90 drop-shadow" />
              ) : isSpeaking ? (
                <Volume2 className="w-10 h-10 text-white drop-shadow animate-pulse" />
              ) : (
                <Mic className="w-10 h-10 text-white drop-shadow" />
              )}
            </span>
          </button>
        </div>

        {/* Live 12-Bar Blue/Violet Waveform */}
        <div className="flex items-center justify-center gap-1.5 h-9 px-4" aria-hidden="true">
          {audioLevels.map((lvl, idx) => {
            const height = isListening
              ? Math.max(6, Math.min(34, lvl * 1.35))
              : isSpeaking
                ? 10 + ((idx % 4) + 1) * 5
                : isThinking
                  ? 8 + (idx % 3) * 4
                  : 5;
            return (
              <span
                key={idx}
                style={{ height: `${height}px` }}
                className={`w-1.5 rounded-full transition-all duration-150 ${
                  isListening
                    ? 'bg-cyan-400'
                    : isSpeaking
                      ? 'bg-violet-400'
                      : 'bg-blue-800/70'
                }`}
              />
            );
          })}
        </div>

        {/* Live Transcript / Preserved Mute Draft / Latest Assistant Reply */}
        <div className="w-full min-h-[82px] px-4 py-3 rounded-2xl bg-[#0B1430] border border-blue-500/20 text-sm leading-relaxed text-slate-100">
          {interimText ? (
            <p dir="auto" className="text-cyan-200 font-medium bidi-plaintext">
              {interimText}
            </p>
          ) : capturedDraft ? (
            <div className="space-y-2.5 text-right">
              <div className="text-xs text-blue-300 font-medium">
                تم كتم الميكروفون مع حفظ ما قلته:
              </div>
              <p dir="auto" className="text-white font-medium bidi-plaintext">
                {capturedDraft}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClearDraft}
                  className="px-3 py-1.5 text-xs rounded-lg bg-white/10 hover:bg-white/15 text-slate-300"
                >
                  تجاهل
                </button>
                <button
                  type="button"
                  onClick={() => onSendDraft(capturedDraft)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white"
                >
                  <Send className="w-3.5 h-3.5" />
                  إرسال النص المحفوظ
                </button>
              </div>
            </div>
          ) : latestMessage ? (
            <div className="space-y-2">
              <p dir="auto" className="text-slate-100 line-clamp-3 bidi-plaintext">
                {latestMessage.text}
              </p>
              <button
                type="button"
                onClick={() => onReplayText(latestMessage.text)}
                className="inline-flex items-center gap-1.5 text-xs text-blue-300 hover:text-blue-200 font-medium"
              >
                <Volume2 className="w-3.5 h-3.5" />
                استماع 🔊
              </button>
            </div>
          ) : (
            <p className="text-slate-400 text-xs">
              اضغط على الدائرة المضيئة للتحدث، أو اختر أحد الأوامر السريعة أدناه.
            </p>
          )}
        </div>

        {micError && (
          <p className="text-xs text-amber-200 bg-amber-950/60 border border-amber-500/30 rounded-xl px-4 py-2 w-full">
            {micError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {QUICK_VOICE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSendQuickPrompt(prompt)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#0F1A3D] border border-blue-500/20 hover:border-blue-400/50 text-blue-100 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Thumb-Zone Gemini-Live Style Controls: Pause/Mute (keep text), Stop/Send, Close */}
      <div className="max-w-md w-full mx-auto flex items-center justify-between gap-4 pt-2">
        <button
          type="button"
          onClick={isListening ? onMuteAndFreeze : onClose}
          className="inline-flex flex-col items-center justify-center gap-1 min-w-[80px] min-h-[52px] px-3 py-2 rounded-2xl bg-[#0F1A3D] border border-blue-500/20 hover:bg-blue-900/40 text-slate-200 text-[11px] font-medium"
        >
          {isListening ? <Pause className="w-4 h-4 text-amber-300" /> : <Keyboard className="w-4 h-4 text-blue-300" />}
          <span>{isListening ? 'كتم وحفظ' : 'الكتابة'}</span>
        </button>

        <button
          type="button"
          onClick={isListening ? onStopAndSend : onStartPushToTalk}
          className={`inline-flex items-center justify-center w-16 h-16 rounded-full shadow-lg transition-colors ${
            isListening
              ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/35'
              : 'bg-gradient-to-tr from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white shadow-blue-600/40'
          }`}
          aria-label={isListening ? 'إيقاف وإرسال' : 'اضغط للتحدث'}
        >
          {isListening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
        </button>

        <button
          type="button"
          onClick={() => {
            if (isSpeaking) {
              onInterruptSpeech();
            } else {
              stopSpeaking();
            }
          }}
          className="inline-flex flex-col items-center justify-center gap-1 min-w-[80px] min-h-[52px] px-3 py-2 rounded-2xl bg-[#0F1A3D] border border-blue-500/20 hover:bg-blue-900/40 text-slate-200 text-[11px] font-medium"
        >
          <VolumeX className="w-4 h-4 text-rose-300" />
          <span>{isSpeaking ? 'مقاطعة' : 'إيقاف الصوت'}</span>
        </button>
      </div>
    </div>
  );
}
