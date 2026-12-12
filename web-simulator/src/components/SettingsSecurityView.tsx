import { useEffect, useState } from 'react';
import {
  Activity,
  CheckSquare,
  Copy,
  Cpu,
  Fingerprint,
  Globe,
  HardDrive,
  Play,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ChatSession,
  DiagnosticsState,
  KnowledgeTopic,
  PlatformConfig,
  StudyDocument,
} from '../types/assistant';
import { SPEC_2_CHECKLIST } from '../data/seedData';
import {
  checkTtsLanguageAvailability,
  speakSadaResponse,
  stopSpeaking,
  TtsAvailabilityStatus,
} from '../lib/tts';
import { checkOnlineStatus, OnlineStatusResponse } from '../lib/onlineClient';

interface SettingsSecurityViewProps {
  config: PlatformConfig;
  diagnostics: DiagnosticsState;
  sessions: ChatSession[];
  topics: KnowledgeTopic[];
  documents: StudyDocument[];
  checkedChecklistIds: string[];
  onUpdateConfig: (patch: Partial<PlatformConfig>) => void;
  onToggleChecklist: (id: string) => void;
  onClearDiagnosticsErrors: () => void;
}

function calcAvgMs(arr: number[]): number {
  if (arr.length === 0) return 0;
  return Math.round(arr.reduce((sum, v) => sum + v, 0) / arr.length);
}

function measureLocalStorageMb(): string {
  if (typeof window === 'undefined' || !window.localStorage) return '0.00';
  let totalBytes = 0;
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i) ?? '';
    const val = window.localStorage.getItem(key) ?? '';
    totalBytes += (key.length + val.length) * 2;
  }
  return (totalBytes / (1024 * 1024)).toFixed(3);
}

export function SettingsSecurityView({
  config,
  diagnostics,
  sessions,
  topics,
  documents,
  checkedChecklistIds,
  onUpdateConfig,
  onToggleChecklist,
  onClearDiagnosticsErrors,
}: SettingsSecurityViewProps) {
  const [subTab, setSubTab] = useState<'speech_privacy' | 'diagnostics' | 'models' | 'roadmap'>(
    'speech_privacy'
  );
  const [ttsStatus, setTtsStatus] = useState<TtsAvailabilityStatus>(() =>
    checkTtsLanguageAvailability()
  );
  const [onlineStatus, setOnlineStatus] = useState<OnlineStatusResponse | null>(null);
  const [testingVoice, setTestingVoice] = useState(false);
  const [reportCopied, setReportCopied] = useState(false);

  useEffect(() => {
    void checkOnlineStatus().then(setOnlineStatus);
    const onVoices = () => setTtsStatus(checkTtsLanguageAvailability());
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', onVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', onVoices);
    }
    return undefined;
  }, []);

  const estimatedPeakRamMb =
    (config.asrEngine === 'sherpa_onnx_int8' ? 145 : 75) +
    (config.intentModel === 'sada_intent_classifier_v1' ? 65 : 10) +
    (config.toolModel === 'deterministic_parser' ? 12 : 290) +
    (config.knowledgeMode === 'hybrid_fts5_embeddings' ? 95 : 22) +
    (config.ttsEngine === 'piper_optional' ? 160 : 25);

  const storageMb = measureLocalStorageMb();
  const totalPages = documents.reduce((acc, d) => acc + d.pages.length, 0);
  const totalRequests =
    diagnostics.routeCounts.fast +
    diagnostics.routeCounts.knowledge +
    diagnostics.routeCounts.research +
    diagnostics.routeCounts.conversation;
  const avgRagMs = calcAvgMs(diagnostics.latencySamples.ragMs);
  const avgResponseMs = calcAvgMs(diagnostics.latencySamples.responseMs);
  const avgVoiceMs = calcAvgMs(diagnostics.latencySamples.voiceMs);

  const handleTestVoice = async () => {
    setTestingVoice(true);
    await speakSadaResponse(
      'أهلاً بك، أنا صدى. هذا اختبار لسرعة ونقاء الرد الصوتي الحالي.',
      config
    );
    setTestingVoice(false);
  };

  const handleCopyDiagnosticReport = async () => {
    const markdownReport = [
      '# تقرير تشخيص نظام SADA-AI',
      `- التاريخ: ${new Date().toISOString()}`,
      `- وضع الاتصال: ${config.connectionMode}`,
      `- ملف الجهاز: ${config.deviceRamProfile} (Peak RAM ~${estimatedPeakRamMb} MB)`,
      `- التخزين المحلي المستخدم: ${storageMb} MB`,
      '',
      '## إحصائيات الاستخدام',
      `- إجمالي الطلبات: ${totalRequests}`,
      `  - المسار السريع (Fast): ${diagnostics.routeCounts.fast}`,
      `  - محرك المعرفة (Knowledge RAG): ${diagnostics.routeCounts.knowledge}`,
      `  - بحث الويب (Research): ${diagnostics.routeCounts.research}`,
      `  - المحادثة العامة (Conversation): ${diagnostics.routeCounts.conversation}`,
      `- المحادثات النشطة: ${sessions.length}`,
      `- المواضيع: ${topics.length} | الملفات: ${documents.length} | الصفحات المفهرسة: ${totalPages}`,
      '',
      '## زمن الاستجابة (ms)',
      `- متوسط البحث المحلي (RAG): ${avgRagMs} ms`,
      `- متوسط إجمالي الرد: ${avgResponseMs} ms`,
      `- متوسط الالتقاط الصوتي: ${avgVoiceMs} ms`,
      '',
      '## سجل الأخطاء',
      diagnostics.errorLog.length === 0
        ? '- لا توجد أخطاء مسجلة.'
        : diagnostics.errorLog
            .map((e) => `- [${e.timestamp}] (${e.category}): ${e.message}`)
            .join('\n'),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(markdownReport);
      setReportCopied(true);
      window.setTimeout(() => setReportCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#0B1430] border border-blue-500/20 rounded-xl w-fit">
        {(
          [
            { id: 'speech_privacy', label: 'الصوت والاتصال' },
            { id: 'diagnostics', label: 'تشخيص النظام والأداء' },
            { id: 'models', label: 'النماذج والذاكرة' },
            { id: 'roadmap', label: 'معايير الاعتماد' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              subTab === tab.id
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'speech_privacy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Voice Speed, Voice Picker & TTS Engine */}
          <section className="lg:col-span-7 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-500/15">
              <div>
                <h2 className="text-base font-semibold text-white">
                  إعدادات النطق وسرعة الصوت
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  تظهر الردود النصية صامتة افتراضياً مع زر «استماع 🔊»، وتُنطق ردود الصوت تلقائياً.
                </p>
              </div>
              <Volume2 className="w-4 h-4 text-cyan-300" />
            </div>

            <div className="p-3.5 rounded-xl bg-[#070E27] border border-blue-500/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">
                  نطق ردود المحادثة الصوتية تلقائياً
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  عند الإدخال بالصوت فقط؛ الإدخال الكتابي يبقى صامتاً حتى تضغط «استماع 🔊».
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateConfig({ autoSpeakResponse: !config.autoSpeakResponse })}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                  config.autoSpeakResponse
                    ? 'bg-blue-600 text-white'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {config.autoSpeakResponse ? 'مفعّل للصوت' : 'صامت دائماً'}
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-300 mb-1">محرك النطق الصوتي</label>
                <select
                  value={config.ttsEngine}
                  onChange={(e) =>
                    onUpdateConfig({ ttsEngine: e.target.value as PlatformConfig['ttsEngine'] })
                  }
                  className="w-full px-3 py-2 text-sm bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                >
                  <option value="neural_cloud_tts">صوت عصبي طبيعي عبر الخادم (عند الاتصال)</option>
                  <option value="android_tts">صوت النظام المحلي (يعمل أوفلاين)</option>
                  <option value="piper_optional">حزمة Piper المحلية الاختيارية</option>
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <label htmlFor="tts-rate-slider" className="font-semibold text-white">
                    سرعة الصوت
                  </label>
                  <span className="font-mono-tabular font-bold text-cyan-300">
                    {config.ttsRate.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="tts-rate-slider"
                  type="range"
                  min={0.6}
                  max={1.8}
                  step={0.05}
                  value={config.ttsRate}
                  onChange={(e) => onUpdateConfig({ ttsRate: parseFloat(e.target.value) })}
                  className="w-full accent-blue-500 cursor-pointer"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'بطيء 0.8x', val: 0.8 },
                    { label: 'طبيعي 1.0x', val: 1.0 },
                    { label: 'سريع 1.25x', val: 1.25 },
                    { label: 'سريع جداً 1.5x', val: 1.5 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => onUpdateConfig({ ttsRate: preset.val })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                        Math.abs(config.ttsRate - preset.val) < 0.03
                          ? 'bg-blue-600 text-white border-blue-400'
                          : 'bg-[#0B1430] text-slate-300 border-blue-500/20 hover:border-blue-400/50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="tts-pitch-slider" className="font-semibold text-white">
                      نبرة الصوت (Pitch)
                    </label>
                    <span className="font-mono-tabular font-semibold text-slate-300">
                      {config.ttsPitch.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="tts-pitch-slider"
                    type="range"
                    min={0.8}
                    max={1.2}
                    step={0.05}
                    value={config.ttsPitch}
                    onChange={(e) => onUpdateConfig({ ttsPitch: parseFloat(e.target.value) })}
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>

                {config.ttsEngine === 'neural_cloud_tts' ? (
                  <div className="p-3.5 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2">
                    <label className="block font-semibold text-white">شخصية الصوت العصبي</label>
                    <select
                      value={config.neuralVoiceName}
                      onChange={(e) =>
                        onUpdateConfig({
                          neuralVoiceName: e.target.value as PlatformConfig['neuralVoiceName'],
                        })
                      }
                      className="w-full px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-xl text-white"
                    >
                      <option value="Kore">Kore — متزن وواضح</option>
                      <option value="Zephyr">Zephyr — هادئ وسلس</option>
                      <option value="Puck">Puck — نشيط</option>
                      <option value="Charon">Charon — عميق</option>
                      <option value="Fenrir">Fenrir — قوي</option>
                    </select>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2">
                    <label className="block font-semibold text-white">صوت الجهاز المحلي</label>
                    <select
                      value={config.localVoiceURI}
                      onChange={(e) => onUpdateConfig({ localVoiceURI: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-xl text-white"
                    >
                      <option value="">تلقائي (أفضل صوت عربي متاح)</option>
                      {ttsStatus.voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTestVoice()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {testingVoice ? 'جاري الاختبار...' : 'اختبار الصوت الآن'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      setTestingVoice(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white/10 hover:bg-white/15 text-slate-200 rounded-xl"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    إيقاف
                  </button>
                </div>

                <span className="text-slate-400">
                  أصوات النظام: {ttsStatus.arabicVoiceCount} عربي · {ttsStatus.englishVoiceCount}{' '}
                  إنجليزي
                </span>
              </div>
            </div>
          </section>

          {/* Connection & Privacy */}
          <section className="lg:col-span-5 bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
              <h2 className="text-base font-semibold text-white">الاتصال والخصوصية</h2>
              <Globe className="w-4 h-4 text-cyan-300" />
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-300 mb-1">وضع الشبكة</label>
                <select
                  value={config.connectionMode}
                  onChange={(e) =>
                    onUpdateConfig({
                      connectionMode: e.target.value as PlatformConfig['connectionMode'],
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-[#070E27] border border-blue-500/25 rounded-xl text-white"
                >
                  <option value="offline">Offline — محلي بالكامل بدون إنترنت</option>
                  <option value="smart">Smart — محلي أولاً + إنترنت عند الطلب</option>
                  <option value="online">Online — متصل بالبحث والخدمات السحابية</option>
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-white">الشرح العميق السحابي (اختياري)</div>
                    <div className="text-slate-400 mt-0.5">
                      حالة الخادم:{' '}
                      {onlineStatus?.hasGeminiKey
                        ? 'مهيأ عبر خادم التطبيق الآمن'
                        : 'يعمل بالمحركات المحلية والويب المباشر'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ cloudAiEnabled: !config.cloudAiEnabled })}
                    className={`px-3 py-1.5 font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                      config.cloudAiEnabled
                        ? 'bg-blue-600 text-white'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {config.cloudAiEnabled ? 'مفعّل' : 'معطل'}
                  </button>
                </div>

                <div className="pt-2 border-t border-blue-500/15 flex items-center justify-between gap-3">
                  <span className="text-slate-300">
                    موافقة صريحة قبل إرسال المقطع المختار للشرح الموسع
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig({ cloudPrivacyConsent: !config.cloudPrivacyConsent })
                    }
                    className={`px-3 py-1 font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                      config.cloudPrivacyConsent
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {config.cloudPrivacyConsent ? 'موافق' : 'محلي فقط'}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2 text-slate-400 pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  يتم حذف الصوت الخام فور التفريغ، ولا تُرفع أي ملفات خاصة إلا بموافقتك الصريحة.
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* NEW: Diagnostics & Performance Panel */}
      {subTab === 'diagnostics' && (
        <div className="space-y-6">
          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-500/15">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-300" />
                  <span>تشخيص النظام والأداء (Feedback & Diagnostics)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  قياسات حية لعدد الطلبات حسب المسار، استهلاك التخزين والذاكرة، وزمن الاستجابة بالملي ثانية.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyDiagnosticReport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                {reportCopied ? 'تم نسخ التقرير ✓' : 'نسخ تقرير التشخيص'}
              </button>
            </div>

            {/* Key Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20">
                <div className="text-xs text-slate-400">إجمالي الطلبات</div>
                <div className="text-2xl font-bold font-mono-tabular text-white mt-1">
                  {totalRequests}
                </div>
                <div className="text-[11px] text-cyan-300 mt-0.5">
                  {sessions.length} جلسات محادثة
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20">
                <div className="text-xs text-slate-400 flex items-center gap-1">
                  <HardDrive className="w-3.5 h-3.5 text-blue-400" />
                  <span>التخزين المحلي</span>
                </div>
                <div className="text-2xl font-bold font-mono-tabular text-white mt-1">
                  {storageMb} MB
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {topics.length} مواضيع · {documents.length} ملفات · {totalPages} صفحة
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20">
                <div className="text-xs text-slate-400">متوسط البحث المحلي (RAG)</div>
                <div className="text-2xl font-bold font-mono-tabular text-cyan-300 mt-1">
                  {avgRagMs} ms
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  متوسط الرد الكلي: {avgResponseMs} ms
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20">
                <div className="text-xs text-slate-400">الالتقاط الصوتي / الذاكرة</div>
                <div className="text-2xl font-bold font-mono-tabular text-violet-300 mt-1">
                  {avgVoiceMs} ms
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  ذروة RAM التقديرية: {estimatedPeakRamMb} MB
                </div>
              </div>
            </div>

            {/* Usage Breakdown by Route */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'الأوامر الفورية (Fast)', count: diagnostics.routeCounts.fast },
                { label: 'البحث في الملفات (Knowledge)', count: diagnostics.routeCounts.knowledge },
                { label: 'بحث الويب (Research)', count: diagnostics.routeCounts.research },
                { label: 'الحوار العام (Conversation)', count: diagnostics.routeCounts.conversation },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-xl bg-[#070E27] border border-blue-500/15 flex items-center justify-between gap-2"
                >
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono-tabular font-bold text-white">{item.count}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Real Error Log */}
          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
              <div>
                <h3 className="text-base font-semibold text-white">سجل الأخطاء والتشخيص</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  يرصد أخطاء تحليل الملفات (PDF/DOCX) أو انقطاع الشبكة أو رفض إذن الميكروفون.
                </p>
              </div>
              {diagnostics.errorLog.length > 0 && (
                <button
                  type="button"
                  onClick={onClearDiagnosticsErrors}
                  className="inline-flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  مسح السجل
                </button>
              )}
            </div>

            {diagnostics.errorLog.length === 0 ? (
              <p className="text-xs text-emerald-300 py-4 text-center">
                لا توجد أخطاء مسجلة — جميع الوحدات تعمل بشكل سليم.
              </p>
            ) : (
              <div className="divide-y divide-blue-500/15 text-xs">
                {diagnostics.errorLog.map((err) => (
                  <div key={err.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="font-mono-tabular text-rose-300 font-semibold">
                        [{err.category}]
                      </span>{' '}
                      <span className="text-slate-200 bidi-plaintext" dir="auto">
                        {err.message}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-slate-400 shrink-0">
                      {err.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'models' && (
        <div className="space-y-6">
          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-blue-500/15">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  نواة النماذج المستقلة (Pluggable Core)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  اختيار النماذج المتوافقة مع ذاكرة هاتفك (4GB / 6GB / 8GB+ RAM).
                </p>
              </div>
              <div className="text-left">
                <div className="text-xs text-slate-400">تقدير ذروة الذاكرة (RAM)</div>
                <div className="text-xl font-bold font-mono-tabular text-cyan-300">
                  {estimatedPeakRamMb} MB
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2">
                <label className="block text-xs font-semibold text-white">1. محرك النوايا</label>
                <select
                  value={config.intentModel}
                  onChange={(e) =>
                    onUpdateConfig({
                      intentModel: e.target.value as PlatformConfig['intentModel'],
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-lg text-white"
                >
                  <option value="sada_intent_classifier_v1">SADA Small Intent Classifier</option>
                  <option value="rules_only">قواعد فورية</option>
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2">
                <label className="block text-xs font-semibold text-white">2. استدعاء الأدوات</label>
                <select
                  value={config.toolModel}
                  onChange={(e) =>
                    onUpdateConfig({
                      toolModel: e.target.value as PlatformConfig['toolModel'],
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-lg text-white"
                >
                  <option value="function_gemma_270m_ft">FunctionGemma 270M</option>
                  <option value="qwen_0_5b_tool">Qwen 2.5/3 0.5B INT8</option>
                  <option value="deterministic_parser">محلل حتمي خفيف</option>
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2">
                <label className="block text-xs font-semibold text-white">3. البحث في الملفات</label>
                <select
                  value={config.knowledgeMode}
                  onChange={(e) =>
                    onUpdateConfig({
                      knowledgeMode: e.target.value as PlatformConfig['knowledgeMode'],
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-lg text-white"
                >
                  <option value="hybrid_fts5_embeddings">FTS5 + التوسيع الدلالي</option>
                  <option value="fts5_only">FTS5 فقط (أقل RAM)</option>
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2">
                <label className="block text-xs font-semibold text-white">4. فئة الجهاز</label>
                <select
                  value={config.deviceRamProfile}
                  onChange={(e) =>
                    onUpdateConfig({
                      deviceRamProfile: e.target.value as PlatformConfig['deviceRamProfile'],
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#0B1430] border border-blue-500/25 rounded-lg text-white"
                >
                  <option value="4gb_economy">4GB RAM — اقتصادي</option>
                  <option value="6gb_balanced">6GB RAM — متوازن</option>
                  <option value="8gb_performance">8GB+ — أداء كامل</option>
                </select>
              </div>
            </div>
          </section>

          <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Fingerprint className="w-5 h-5 text-cyan-300 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">
                  التحقق الأمني بالبصمة (BiometricPrompt) للإجراءات الحساسة
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  منع الحذف الجماعي أو الإرسال الخارجي دون تأكيد ظاهر عبر بصمة الإصبع أو رمز القفل.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  requireBiometricForSensitive: !config.requireBiometricForSensitive,
                })
              }
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 ${
                config.requireBiometricForSensitive
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              {config.requireBiometricForSensitive ? 'التحقق مفعّل' : 'تأكيد نصي فقط'}
            </button>
          </section>
        </div>
      )}

      {subTab === 'roadmap' && (
        <section className="bg-[#0B1430] border border-blue-500/20 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-blue-500/15">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-300" />
              <h3 className="text-base font-semibold text-white">
                قائمة اعتماد مواصفات SADA Engineering 2.0
              </h3>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-cyan-300">
              {checkedChecklistIds.length} / {SPEC_2_CHECKLIST.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {SPEC_2_CHECKLIST.map((item) => {
              const checked = checkedChecklistIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleChecklist(item.id)}
                  className={`p-3 rounded-xl border text-right flex items-center justify-between gap-3 transition-colors ${
                    checked
                      ? 'bg-blue-600/20 border-blue-400/50 text-white'
                      : 'bg-[#070E27] border-blue-500/20 text-slate-300 hover:border-blue-400/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 text-xs font-medium">
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-cyan-300 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span>{item.text}</span>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                    {item.category}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
