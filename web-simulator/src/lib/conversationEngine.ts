import {
  AuditLogEntry,
  DeviceApp,
  FormalDialogueRule,
  LearnedCommandRule,
  MessageSourceCitation,
  PersonalMemoryFact,
  PlatformConfig,
  RagSearchResult,
  SadaUnifiedMessage,
  ScheduledTask,
  StudyDocument,
  StudyQuizQuestion,
  VectorChunk,
  WorkingContext,
} from '../types/assistant';
import {
  detectLanguage,
  formatPageRangeLabel,
  normalizeArabicText,
  searchKnowledgeHybrid,
  tokenizeText,
} from './localRag';
import { validateToolInvocation } from './toolRegistry';
import {
  fetchCloudAiOnline,
  fetchCurrencyOnline,
  fetchGithubOnline,
  fetchGoogleSearchGrounded,
  fetchMapsOnline,
  fetchNewsOnline,
  fetchTranslationOnline,
  fetchWeatherOnline,
  fetchWebSearchOnline,
  fetchWikipediaOnline,
  GroundedSearchOutput,
} from './onlineClient';

export type RouteCategory = 'fast' | 'knowledge' | 'research' | 'conversation';

export interface OrchestratorExecutionResult {
  message: SadaUnifiedMessage;
  nextContext: WorkingContext;
  routeCategory: RouteCategory;
  ragMs?: number;
  totalMs: number;
  errorNote?: { category: 'network' | 'routing'; message: string };
  createdTasks: Array<Omit<ScheduledTask, 'id' | 'createdAt' | 'completed' | 'triggered'>>;
  createdDocs: Array<Omit<StudyDocument, 'id' | 'updatedAt'>>;
  createdLearnedRules: Array<Omit<LearnedCommandRule, 'id' | 'createdAt'>>;
  openedApp?: DeviceApp;
  auditEntries: Array<Omit<AuditLogEntry, 'id' | 'timestamp'>>;
  triggerBiometricFor?: {
    id: string;
    tool: string;
    parameters: Record<string, string | number | boolean>;
    impactDescription: string;
  };
}

const ARABIC_NUMBERS: Record<string, number> = {
  واحد: 1, واحده: 1, اثنين: 2, اثنتين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4,
  خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثمانيه: 8,
  تسع: 9, تسعه: 9, عشر: 10, عشره: 10, عشرين: 20, ثلاثين: 30,
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function nowTimeStr(): string {
  return new Date().toLocaleTimeString('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parseDurationMs(norm: string): { delayMs: number; label: string } | null {
  if (norm.includes('غدا') || norm.includes('بكره') || norm.includes('tomorrow')) {
    return { delayMs: 24 * 60 * 60 * 1000, label: 'غداً' };
  }
  const numMatch = norm.match(/(\d+)/);
  let num: number | null = numMatch ? parseInt(numMatch[1], 10) : null;
  if (num === null) {
    for (const [w, val] of Object.entries(ARABIC_NUMBERS)) {
      if (norm.includes(w)) {
        num = val;
        break;
      }
    }
  }

  if (norm.includes('ثاني') || norm.includes('ثواني') || norm.includes('second')) {
    const v = num ?? 15;
    return { delayMs: v * 1000, label: `بعد ${v} ثانية` };
  }
  if (norm.includes('دقيق') || norm.includes('دقائق') || norm.includes('دقيقتين') || norm.includes('minute')) {
    const v = norm.includes('دقيقتين') ? 2 : num ?? 10;
    return { delayMs: v * 60 * 1000, label: `بعد ${v} دقيقة` };
  }
  if (norm.includes('ساع') || norm.includes('ساعتين') || norm.includes('hour')) {
    const v = norm.includes('ساعتين') ? 2 : num ?? 1;
    return { delayMs: v * 60 * 60 * 1000, label: `بعد ${v} ساعة` };
  }
  return null;
}

function extractPageNumber(text: string): number | null {
  const match = text.match(/(?:صفح[ةه]|page|p\.?)\s*(\d+)/i);
  if (!match) return null;
  const parsed = parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function findMatchingApp(norm: string, apps: DeviceApp[]): DeviceApp | undefined {
  return apps.find((app) => {
    const ar = normalizeArabicText(app.name);
    const en = app.englishName.toLowerCase();
    return norm.includes(ar) || norm.includes(en);
  });
}

function isExplicitWebIntent(norm: string): boolean {
  return (
    norm.includes('ابحث في الانترنت') ||
    norm.includes('ابحث في النت') ||
    norm.includes('في الانترنت') ||
    norm.includes('في النت') ||
    norm.includes('ابحث في الويب') ||
    norm.includes('من الانترنت') ||
    norm.includes('من النت') ||
    norm.includes('الطقس') ||
    norm.includes('weather') ||
    norm.includes('اخبار') ||
    norm.includes('news') ||
    norm.includes('سعر الدولار') ||
    norm.includes('اسعار العملات') ||
    norm.includes('سعر الصرف') ||
    norm.includes('دولار') ||
    norm.includes('يورو') ||
    norm.includes('currency') ||
    norm.includes('ويكيبيديا') ||
    norm.includes('wikipedia') ||
    norm.includes('github') ||
    norm.includes('خريطه') ||
    norm.includes('موقع') && norm.includes('خريطه')
  );
}

function isExplicitStudyIntent(norm: string): boolean {
  return (
    norm.includes('في الملف') ||
    norm.includes('الملف الذي ارفقته') ||
    norm.includes('ملفاتي') ||
    norm.includes('محاضرتي') ||
    norm.includes('محاضراتي') ||
    norm.includes('اشرح صفحه') ||
    norm.includes('اشرح الصفحه') ||
    norm.includes('لخص المحاضره') ||
    norm.includes('تلخيص المحتوي') ||
    norm.includes('مزيد من التفاصيل') ||
    norm.includes('الدراسه') ||
    norm.includes('مذاكره')
  );
}

function synthesizeCleanArabicAnswer(
  query: string,
  matches: RagSearchResult[],
  lang: 'ar' | 'en' | 'mixed',
  mode: 'normal' | 'summary' | 'details'
): string {
  const top = matches[0];
  const allSentences = matches
    .flatMap((m) =>
      m.chunk.text
        .split(/(?<=[.!؟])\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    );

  const qTokens = new Set(tokenizeText(query));
  const ranked = allSentences
    .map((s) => ({
      s,
      score: tokenizeText(s).filter((t) => qTokens.has(t)).length,
    }))
    .sort((a, b) => b.score - a.score);

  const pageLabel = formatPageRangeLabel(matches.map((m) => m.chunk.pageNumber));

  if (mode === 'summary') {
    const bulletText = allSentences.slice(0, 3).join(' ');
    return lang === 'en'
      ? `Quick summary from "${top.chunk.docTitle}" (${pageLabel}): ${bulletText}`
      : `ملخص مركز من «${top.chunk.docTitle}» (${pageLabel}): ${bulletText}`;
  }

  if (mode === 'details') {
    const detailed = matches
      .slice(0, 3)
      .map((m) => `• في صفحة ${m.chunk.pageNumber}: ${m.chunk.text}`)
      .join('\n');
    return lang === 'en'
      ? `Detailed breakdown from "${top.chunk.docTitle}":\n${detailed}`
      : `تفصيل أوسع من ملفاتك (${top.chunk.docTitle} — ${pageLabel}):\n${detailed}`;
  }

  const highlight = ranked.slice(0, 2).map((r) => r.s).join(' ') || top.chunk.text;
  if (lang === 'en') {
    return `From "${top.chunk.docTitle}" (${pageLabel}): ${highlight}`;
  }
  return `${highlight}`;
}

export async function runSadaOrchestrator(params: {
  userText: string;
  inputMode: 'text' | 'voice';
  voiceDurationSec?: number;
  topicScopeId?: string | null;
  config: PlatformConfig;
  documents: StudyDocument[];
  vectorChunks: VectorChunk[];
  formalRules: FormalDialogueRule[];
  personalMemory: PersonalMemoryFact[];
  learnedRules: LearnedCommandRule[];
  quizBank: StudyQuizQuestion[];
  apps: DeviceApp[];
  context: WorkingContext;
}): Promise<OrchestratorExecutionResult> {
  const {
    userText,
    inputMode,
    voiceDurationSec,
    topicScopeId = null,
    config,
    documents,
    vectorChunks,
    formalRules,
    personalMemory,
    learnedRules,
    quizBank,
    apps,
    context,
  } = params;

  const t0 = performance.now();
  const cleanText = userText.trim();
  const norm = normalizeArabicText(cleanText);
  const detectedLanguage = detectLanguage(cleanText);
  const responseLang: 'ar' | 'en' | 'mixed' =
    config.responseLanguage === 'ar'
      ? 'ar'
      : config.responseLanguage === 'en'
        ? 'en'
        : detectedLanguage;

  // Voice reply enabled ONLY when user used voice input AND autoSpeakResponse is enabled
  const shouldAutoSpeak = inputMode === 'voice' && config.autoSpeakResponse;

  const baseMessage = (
    partial: Partial<SadaUnifiedMessage> &
      Pick<SadaUnifiedMessage, 'type' | 'degree' | 'engineUsed' | 'text' | 'ui'>
  ): SadaUnifiedMessage => ({
    message_id: makeId('msg'),
    timestamp: nowTimeStr(),
    userText: cleanText,
    inputMode,
    voiceDurationSec,
    detectedLanguage,
    language: responseLang,
    speech: { enabled: shouldAutoSpeak, interruptible: true },
    sources: [],
    actions: [],
    ...partial,
  });

  const elapsedNow = () => Math.max(2, Math.round(performance.now() - t0));

  // 0. Pending Sensitive Confirmation Step
  if (context.pendingSensitive?.step === 'awaiting_user_confirm') {
    const yes =
      norm === 'نعم' ||
      norm.includes('نعم') ||
      norm.includes('موافق') ||
      norm.includes('اكد') ||
      norm === 'yes' ||
      norm === 'confirm';
    const no = norm.includes('لا') || norm.includes('الغ') || norm === 'no' || norm === 'cancel';

    if (yes) {
      const pending = context.pendingSensitive;
      if (config.requireBiometricForSensitive) {
        return {
          routeCategory: 'fast',
          totalMs: elapsedNow(),
          message: baseMessage({
            type: 'clarification',
            degree: 1,
            engineUsed: 'Tool / Action Engine',
            text: 'يرجى إتمام التحقق الأمني بالبصمة أو رمز القفل لتنفيذ هذا الإجراء.',
            actions: [
              {
                id: pending.id,
                tool: pending.tool,
                parameters: pending.parameters,
                status: 'awaiting_biometric',
                riskLevel: pending.riskLevel,
                requires_confirmation: true,
                requires_biometric: true,
                impactSummary: pending.impactDescription,
              },
            ],
            ui: { component: 'biometric_gate_card' },
          }),
          nextContext: {
            ...context,
            pendingSensitive: { ...pending, step: 'awaiting_biometric' },
            turnCount: context.turnCount + 1,
          },
          createdTasks: [],
          createdDocs: [],
          createdLearnedRules: [],
          auditEntries: [],
          triggerBiometricFor: {
            id: pending.id,
            tool: pending.tool,
            parameters: pending.parameters,
            impactDescription: pending.impactDescription,
          },
        };
      }
    }

    if (no || !yes) {
      const cancelledDesc = context.pendingSensitive.impactDescription;
      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'answer',
          degree: 1,
          engineUsed: 'Tool / Action Engine',
          text: `تم إلغاء الإجراء (${cancelledDesc}) دون إجراء أي تغيير.`,
          ui: { component: 'text' },
        }),
        nextContext: { ...context, pendingSensitive: null, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [
          {
            userRequest: cleanText,
            toolName: context.pendingSensitive.tool,
            parametersSummary: JSON.stringify(context.pendingSensitive.parameters),
            riskLevel: context.pendingSensitive.riskLevel,
            biometricVerified: false,
            resultStatus: 'cancelled',
            verificationResult: 'ألغى المستخدم العملية قبل التحقق.',
          },
        ],
      };
    }
  }

  // 0.5 Pending Task Slot Clarification
  if (context.pendingClarification?.intentType === 'task') {
    const dur = parseDurationMs(norm);
    const slots = { ...context.pendingClarification.collectedSlots };
    if (dur && !slots.timeLabel) {
      slots.delayMs = String(dur.delayMs);
      slots.timeLabel = dur.label;
    }
    const maybeTitle = cleanText
      .replace(/بعد\s+\d+\s*(دقيقة|دقائق|ساعة|ساعات|ثانية)/gi, '')
      .trim();
    if (!slots.title && maybeTitle.length >= 2) {
      slots.title = maybeTitle;
    }

    const missing: string[] = [];
    if (!slots.timeLabel) missing.push('الوقت أو المدة');
    if (!slots.title) missing.push('عنوان التذكير');

    if (missing.length === 0) {
      const dueAt = Date.now() + Number(slots.delayMs || 600000);
      const paramsObj = {
        title: slots.title,
        datetime: new Date(dueAt).toISOString(),
        type: 'reminder',
      };
      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'action',
          degree: 1,
          engineUsed: 'Tool / Action Engine',
          text: `تمت جدولة التذكير «${slots.title}» (${slots.timeLabel}).`,
          actions: [
            {
              id: makeId('act'),
              tool: 'reminder.create',
              parameters: paramsObj,
              status: 'completed',
              riskLevel: 'reversible_write',
              requires_confirmation: false,
              requires_biometric: false,
              impactSummary: `${slots.title} · ${slots.timeLabel}`,
              verificationNote: 'تم الحفظ في قائمة المهام.',
            },
          ],
          ui: { component: 'reminder_card', metadata: { title: slots.title, timeLabel: slots.timeLabel } },
        }),
        nextContext: { ...context, pendingClarification: null, turnCount: context.turnCount + 1 },
        createdTasks: [{ title: slots.title, type: 'reminder', dueAt }],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [
          {
            userRequest: cleanText,
            toolName: 'reminder.create',
            parametersSummary: JSON.stringify(paramsObj),
            riskLevel: 'reversible_write',
            biometricVerified: false,
            resultStatus: 'executed',
            verificationResult: 'تم حفظ التذكير وتفعيل المؤقت.',
          },
        ],
      };
    }

    return {
      routeCategory: 'fast',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'clarification',
        degree: 1,
        engineUsed: 'Intent / Small AI Engine',
        text: `لإكمال التذكير، حدد من فضلك: ${missing.join(' و ')}.`,
        ui: { component: 'text' },
      }),
      nextContext: {
        ...context,
        pendingClarification: {
          ...context.pendingClarification,
          collectedSlots: slots,
          missingSlots: missing,
        },
        turnCount: context.turnCount + 1,
      },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // ------------------------------------------------------------------
  // ROUTE 1: FAST ENGINE (Time, Date, Etiquette, Shortcuts, Apps, Reminders, Notes)
  // ------------------------------------------------------------------
  if (
    norm.includes('كم الساع') ||
    norm.includes('الوقت الان') ||
    norm.includes('what time')
  ) {
    const timeNow = new Date().toLocaleTimeString('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return {
      routeCategory: 'fast',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'answer',
        degree: 0,
        engineUsed: 'Fast Engine',
        text: responseLang === 'en' ? `The current time is ${timeNow}.` : `الساعة الآن ${timeNow}.`,
        ui: { component: 'text' },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  if (
    norm.includes('كم التاريخ') ||
    norm.includes('تاريخ اليوم') ||
    norm.includes('ما هو التاريخ') ||
    norm.includes('اليوم هجري') ||
    norm.includes('what date') ||
    norm.includes('today date')
  ) {
    const hijri = new Date().toLocaleDateString('ar-SA-u-ca-islamic', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const gregorian = new Date().toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return {
      routeCategory: 'fast',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'answer',
        degree: 0,
        engineUsed: 'Fast Engine',
        text:
          responseLang === 'en'
            ? `Today is ${new Date().toDateString()}.`
            : `اليوم هو ${hijri}، الموافق ${gregorian}.`,
        ui: { component: 'text' },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // Formal Greetings
  for (const rule of formalRules) {
    if (
      rule.triggers.some((tr) => {
        const nt = normalizeArabicText(tr);
        return norm === nt || (norm.split(' ').length <= 5 && norm.includes(nt));
      })
    ) {
      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'answer',
          degree: 0,
          engineUsed: 'Fast Engine',
          text: rule.response,
          ui: { component: 'text' },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }
  }

  // Learned Shortcuts
  const learnedMatch = learnedRules.find(
    (r) => r.enabled && norm.includes(normalizeArabicText(r.triggerPhrase))
  );
  if (learnedMatch) {
    return {
      routeCategory: 'fast',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'action',
        degree: 0,
        engineUsed: 'Fast Engine',
        text: `تم تنفيذ الاختصار المحفوظ «${learnedMatch.triggerPhrase}».`,
        actions: [
          {
            id: makeId('act'),
            tool: learnedMatch.toolName,
            parameters: learnedMatch.parameters,
            status: 'completed',
            riskLevel: 'low_read',
            requires_confirmation: false,
            requires_biometric: false,
            impactSummary: learnedMatch.triggerPhrase,
          },
        ],
        ui: { component: 'action_card' },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // Sensitive Actions: file.delete / whatsapp.send
  const isDeleteFiles =
    (norm.includes('احذف') || norm.includes('امسح') || norm.includes('delete')) &&
    (norm.includes('ملف') || norm.includes('مجلد') || norm.includes('محاضرات') || norm.includes('files'));

  if (isDeleteFiles) {
    const targetFolder = norm.includes('محاضرات')
      ? 'المحاضرات'
      : norm.includes('مذاكره')
        ? 'المذاكرة'
        : 'الملفات المحلية';
    const matchingDocs = documents.filter((d) =>
      targetFolder === 'الملفات المحلية' ? true : d.folder === targetFolder
    );
    const count = matchingDocs.length;
    const paramsObj = { folder: targetFolder, count };
    const validation = validateToolInvocation(
      'file.delete',
      paramsObj,
      config.enabledTools,
      config.requireBiometricForSensitive
    );

    if (!validation.valid) {
      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'error',
          degree: 1,
          engineUsed: 'Tool / Action Engine',
          text: validation.reason ?? 'هذا الإجراء معطل حالياً.',
          ui: { component: 'text' },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }

    const impactDesc = `حذف ${count} ملفات من مجلد «${targetFolder}»`;
    const actionId = makeId('act');
    return {
      routeCategory: 'fast',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'clarification',
        degree: 1,
        engineUsed: 'Tool / Action Engine',
        text: `هذا الإجراء حساس وسينفذ: ${impactDesc}. هل تريد المتابعة؟`,
        actions: [
          {
            id: actionId,
            tool: 'file.delete',
            parameters: paramsObj,
            status: 'awaiting_confirmation',
            riskLevel: 'sensitive_external',
            requires_confirmation: true,
            requires_biometric: config.requireBiometricForSensitive,
            impactSummary: impactDesc,
          },
        ],
        ui: { component: 'biometric_gate_card' },
      }),
      nextContext: {
        ...context,
        pendingSensitive: {
          id: actionId,
          tool: 'file.delete',
          parameters: paramsObj,
          riskLevel: 'sensitive_external',
          impactDescription: impactDesc,
          userPromptText: cleanText,
          step: 'awaiting_user_confirm',
        },
        turnCount: context.turnCount + 1,
      },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  const isSendMessage =
    (norm.includes('ارسل') || norm.includes('send')) &&
    (norm.includes('واتساب') || norm.includes('رساله') || norm.includes('whatsapp') || norm.includes('message'));

  if (isSendMessage) {
    const paramsObj = { recipient: 'أحمد العتيبي', message: cleanText };
    const impactDesc = `إرسال رسالة خارجية عبر واتساب إلى ${paramsObj.recipient}`;
    const actionId = makeId('act');
    return {
      routeCategory: 'fast',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'clarification',
        degree: 1,
        engineUsed: 'Tool / Action Engine',
        text: `سأقوم بإرسال رسالة خارجية إلى ${paramsObj.recipient}. هل تؤكد المتابعة؟`,
        actions: [
          {
            id: actionId,
            tool: 'whatsapp.send',
            parameters: paramsObj,
            status: 'awaiting_confirmation',
            riskLevel: 'sensitive_external',
            requires_confirmation: true,
            requires_biometric: config.requireBiometricForSensitive,
            impactSummary: impactDesc,
          },
        ],
        ui: { component: 'biometric_gate_card' },
      }),
      nextContext: {
        ...context,
        pendingSensitive: {
          id: actionId,
          tool: 'whatsapp.send',
          parameters: paramsObj,
          riskLevel: 'sensitive_external',
          impactDescription: impactDesc,
          userPromptText: cleanText,
          step: 'awaiting_user_confirm',
        },
        turnCount: context.turnCount + 1,
      },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // Open App
  if (norm.startsWith('افتح ') || norm.startsWith('open ')) {
    const matchedApp = findMatchingApp(norm, apps);
    if (matchedApp) {
      const paramsObj = { appName: matchedApp.name, packageId: matchedApp.packageId };
      const validation = validateToolInvocation(
        'app.open',
        paramsObj,
        config.enabledTools,
        config.requireBiometricForSensitive
      );
      if (!validation.valid) {
        return {
          routeCategory: 'fast',
          totalMs: elapsedNow(),
          message: baseMessage({
            type: 'error',
            degree: 0,
            engineUsed: 'Fast Engine',
            text: validation.reason ?? 'فتح التطبيقات معطل حالياً.',
            ui: { component: 'text' },
          }),
          nextContext: { ...context, turnCount: context.turnCount + 1 },
          createdTasks: [],
          createdDocs: [],
          createdLearnedRules: [],
          auditEntries: [],
        };
      }

      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'action',
          degree: 0,
          engineUsed: 'Fast Engine',
          text: `تم فتح تطبيق ${matchedApp.name}.`,
          actions: [
            {
              id: makeId('act'),
              tool: 'app.open',
              parameters: paramsObj,
              status: 'completed',
              riskLevel: 'low_read',
              requires_confirmation: false,
              requires_biometric: false,
              impactSummary: `فتح ${matchedApp.name}`,
              verificationNote: `تم تشغيل ${matchedApp.name} بنجاح.`,
            },
          ],
          ui: { component: 'action_card' },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        openedApp: matchedApp,
        auditEntries: [
          {
            userRequest: cleanText,
            toolName: 'app.open',
            parametersSummary: JSON.stringify(paramsObj),
            riskLevel: 'low_read',
            biometricVerified: false,
            resultStatus: 'executed',
            verificationResult: `تم فتح تطبيق ${matchedApp.name}.`,
          },
        ],
      };
    }
  }

  // Create Reminder / Task
  const isReminderVerb =
    norm.includes('ذكرني') ||
    norm.includes('نبهني') ||
    norm.includes('منبه') ||
    norm.includes('انشئ تذكيرا') ||
    norm.includes('موعد مذاكره') ||
    norm.includes('remind me');

  if (isReminderVerb) {
    const dur = parseDurationMs(norm);
    const title = cleanText
      .replace(/^(ذكرني|نبهني|اضبط منبه|أنشئ تذكيراً أو مهمة|انشئ تذكيرا او مهمه|remind me to)\s*/i, '')
      .replace(/بعد\s+\d+\s*(دقيقة|دقائق|ساعة|ساعات|ثانية)/gi, '')
      .replace(/^(ب|في|to)\s+/i, '')
      .trim();

    if (!dur || title.length < 2) {
      const missing: string[] = [];
      if (!dur) missing.push('الوقت أو المدة');
      if (title.length < 2) missing.push('عنوان التذكير');
      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'clarification',
          degree: 1,
          engineUsed: 'Intent / Small AI Engine',
          text: `بالتأكيد، ما ${missing.join(' و ')} للتذكير؟`,
          ui: { component: 'text' },
        }),
        nextContext: {
          ...context,
          pendingClarification: {
            intentType: 'task',
            collectedSlots: {
              ...(dur ? { delayMs: String(dur.delayMs), timeLabel: dur.label } : {}),
              ...(title.length >= 2 ? { title } : {}),
            },
            missingSlots: missing,
            originalText: cleanText,
          },
          turnCount: context.turnCount + 1,
        },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }

    const dueAt = Date.now() + dur.delayMs;
    const taskType = norm.includes('منبه')
      ? 'alarm'
      : norm.includes('مذاكر') || norm.includes('مراجع')
        ? 'study_session'
        : 'reminder';
    const paramsObj = {
      title,
      datetime: new Date(dueAt).toISOString(),
      type: taskType,
    };

    const validation = validateToolInvocation(
      'reminder.create',
      paramsObj,
      config.enabledTools,
      config.requireBiometricForSensitive
    );
    if (!validation.valid) {
      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'error',
          degree: 1,
          engineUsed: 'Tool / Action Engine',
          text: validation.reason ?? 'تعذر حفظ التذكير.',
          ui: { component: 'text' },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }

    return {
      routeCategory: 'fast',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'action',
        degree: 1,
        engineUsed: 'Tool / Action Engine',
        text: `تم ضبط التذكير «${title}» (${dur.label}).`,
        actions: [
          {
            id: makeId('act'),
            tool: 'reminder.create',
            parameters: paramsObj,
            status: 'completed',
            riskLevel: 'reversible_write',
            requires_confirmation: false,
            requires_biometric: false,
            impactSummary: `${title} · ${dur.label}`,
            verificationNote: 'تمت جدولة التنبيه في قائمة المهام.',
          },
        ],
        ui: { component: 'reminder_card', metadata: { title, timeLabel: dur.label } },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [{ title, type: taskType, dueAt }],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [
        {
          userRequest: cleanText,
          toolName: 'reminder.create',
          parametersSummary: JSON.stringify(paramsObj),
          riskLevel: 'reversible_write',
          biometricVerified: false,
          resultStatus: 'executed',
          verificationResult: 'تم إنشاء التذكير وتفعيل المؤقت.',
        },
      ],
    };
  }

  // Save Note Locally
  if (norm.startsWith('احفظ ملاحظه') || norm.startsWith('سجل ملاحظه')) {
    const content = cleanText.replace(/^(احفظ ملاحظة|سجل ملاحظة)\s*:?\s*/i, '').trim();
    if (content.length >= 3) {
      const title = `ملاحظة سريعة (${new Date().toLocaleDateString('ar-SA')})`;
      const paramsObj = { title, content, subject: 'ملاحظات شخصية' };
      return {
        routeCategory: 'fast',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'action',
          degree: 1,
          engineUsed: 'Tool / Action Engine',
          text: `تم حفظ الملاحظة في مكتبتك: «${content}».`,
          actions: [
            {
              id: makeId('act'),
              tool: 'note.create',
              parameters: paramsObj,
              status: 'completed',
              riskLevel: 'reversible_write',
              requires_confirmation: false,
              requires_biometric: false,
              impactSummary: title,
              verificationNote: 'تم الحفظ في المعرفة.',
            },
          ],
          ui: { component: 'action_card' },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [
          {
            title,
            subject: 'ملاحظات شخصية',
            topicId: topicScopeId ?? 'topic-general',
            folder: 'ملفات عامة',
            sourceType: 'note',
            language: detectedLanguage,
            pages: [{ pageNumber: 1, heading: 'ملاحظة فورية', text: content }],
          },
        ],
        createdLearnedRules: [],
        auditEntries: [
          {
            userRequest: cleanText,
            toolName: 'note.create',
            parametersSummary: JSON.stringify(paramsObj),
            riskLevel: 'reversible_write',
            biometricVerified: false,
            resultStatus: 'executed',
            verificationResult: 'تم حفظ الملاحظة وفهرستها.',
          },
        ],
      };
    }
  }

  // Save Last Web Result to Local Knowledge
  if (
    (norm.includes('احفظ هذه المعلومه') || norm.includes('احفظ النتيجه')) &&
    context.lastWebSummary &&
    context.lastWebSource
  ) {
    const title = `بحث محفوظ: ${context.lastWebQuery ?? context.lastWebSource}`;
    return {
      routeCategory: 'knowledge',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'action',
        degree: 2,
        engineUsed: 'Knowledge Engine (RAG + FTS5)',
        text: `تم حفظ هذه المعلومة في مكتبتك المحلية للرجوع إليها لاحقاً بدون إنترنت.`,
        sources: [
          {
            title: context.lastWebSource,
            origin: 'web',
            url: context.lastWebUrl ?? undefined,
            date: new Date().toISOString().slice(0, 10),
          },
        ],
        ui: { component: 'action_card' },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [],
      createdDocs: [
        {
          title,
          subject: 'مراجع ويب محفوظة',
          topicId: topicScopeId ?? 'topic-general',
          folder: 'نتائج الويب',
          sourceType: 'web_saved',
          language: detectedLanguage,
          sourceUrl: context.lastWebUrl ?? undefined,
          volatility: 'static',
          pages: [{ pageNumber: 1, heading: context.lastWebSource, text: context.lastWebSummary }],
        },
      ],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // ------------------------------------------------------------------
  // ROUTE 2: RESEARCH ENGINE (Explicit Web Intents — EXCLUSIVELY Web)
  // ------------------------------------------------------------------
  const explicitWeb = isExplicitWebIntent(norm);
  if (explicitWeb) {
    if (config.connectionMode === 'offline') {
      return {
        routeCategory: 'research',
        totalMs: elapsedNow(),
        errorNote: {
          category: 'network',
          message: 'طلب بحث ويب أثناء وضع عدم الاتصال (Offline).',
        },
        message: baseMessage({
          type: 'answer',
          degree: 4,
          engineUsed: 'Research Engine',
          text: 'الوضع الحالي مضبوط على العمل بدون إنترنت. فعّل الوضع الذكي أو المتصل من الإعدادات لإجراء بحث مباشر على الويب.',
          ui: { component: 'text' },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }

    let webResult: GroundedSearchOutput | null = null;
    if (norm.includes('طقس') || norm.includes('weather')) {
      const cityMatch = cleanText.match(/(?:في|in)\s+([\p{L}\s]{2,25})/u);
      webResult = await fetchWeatherOnline(cityMatch ? cityMatch[1].trim() : 'الرياض');
    } else if (norm.includes('دولار') || norm.includes('يورو') || norm.includes('currency') || norm.includes('اسعار العملات')) {
      webResult = await fetchCurrencyOnline('USD', 'EUR', 100);
    } else if (norm.includes('github')) {
      webResult = await fetchGithubOnline(cleanText.replace(/github/gi, '').trim() || 'sherpa-onnx');
    } else if (norm.includes('خريطه') || norm.includes('map')) {
      webResult = await fetchMapsOnline(cleanText.replace(/خريطه|map/gi, '').trim() || 'Riyadh');
    } else if (norm.includes('ترجم') || norm.includes('translate')) {
      const txt = cleanText.replace(/ترجم|translate/gi, '').trim() || cleanText;
      webResult = await fetchTranslationOnline(
        txt,
        /[\u0600-\u06FF]/.test(txt) ? 'ar' : 'en',
        /[\u0600-\u06FF]/.test(txt) ? 'en' : 'ar'
      );
    } else if (norm.includes('اخبار') || norm.includes('news')) {
      webResult = await fetchNewsOnline(responseLang === 'en' ? 'en' : 'ar');
    } else if (norm.includes('ويكيبيديا') || norm.includes('wikipedia')) {
      const q = cleanText.replace(/ويكيبيديا|wikipedia/gi, '').trim() || cleanText;
      webResult = await fetchWikipediaOnline(q, responseLang === 'en' ? 'en' : 'ar');
    } else {
      const cleanedQ = cleanText
        .replace(/^(ابحث في الإنترنت عن|ابحث في الانترنت عن|ابحث في النت عن|ابحث في الويب عن)\s*/i, '')
        .trim() || cleanText;
      // Primary: Live Google Search Grounding; Fallback: DuckDuckGo/Wikipedia
      webResult = await fetchGoogleSearchGrounded(cleanedQ, responseLang === 'en' ? 'en' : 'ar');
      if (!webResult.ok) {
        webResult = await fetchWebSearchOnline(cleanedQ);
      }
    }

    if (webResult && webResult.ok) {
      const webSources: MessageSourceCitation[] =
        webResult.extraSources && webResult.extraSources.length > 0
          ? webResult.extraSources.map((s) => ({
              title: s.title,
              url: s.url,
              origin: 'web' as const,
              date: webResult.retrievedAt.slice(0, 10),
            }))
          : [
              {
                title: webResult.source,
                url: webResult.url,
                origin: 'web',
                date: webResult.retrievedAt.slice(0, 10),
                volatile: webResult.volatility === 'volatile',
              },
            ];

      return {
        routeCategory: 'research',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'answer',
          degree: 4,
          engineUsed: 'Research Engine',
          text: webResult.summary,
          sources: webSources,
          ui: { component: 'study_citation_card' },
        }),
        nextContext: {
          ...context,
          lastWebQuery: cleanText,
          lastWebSummary: webResult.summary,
          lastWebSource: webResult.source,
          lastWebUrl: webResult.url,
          turnCount: context.turnCount + 1,
        },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }

    return {
      routeCategory: 'research',
      totalMs: elapsedNow(),
      errorNote: {
        category: 'network',
        message: `تعذر جلب نتائج بحث ويب للاستعلام: ${cleanText}`,
      },
      message: baseMessage({
        type: 'answer',
        degree: 4,
        engineUsed: 'Research Engine',
        text: 'تعذر الوصول إلى نتائج البحث من الإنترنت حالياً. يمكنك التحقق من الاتصال أو المحاولة بصيغة أوضح.',
        ui: { component: 'text' },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // ------------------------------------------------------------------
  // ROUTE 3: KNOWLEDGE ENGINE (Study Quiz, Memory & Hybrid Local RAG)
  // ------------------------------------------------------------------
  if (norm.includes('اختبرني') || norm.includes('اختبار') || norm.includes('quiz')) {
    const topicDocTitles = new Set(
      (topicScopeId ? documents.filter((d) => d.topicId === topicScopeId) : documents).map((d) => d.id)
    );
    const scopedQuizzes = quizBank.filter((q) => topicDocTitles.has(q.docId));
    const pool = scopedQuizzes.length > 0 ? scopedQuizzes : quizBank;
    const matchedQuiz =
      pool.find(
        (q) =>
          norm.includes(normalizeArabicText(q.subject)) ||
          tokenizeText(cleanText).some((t) => normalizeArabicText(q.question).includes(t)) ||
          (context.lastDocTitle && q.docTitle === context.lastDocTitle)
      ) ?? pool[0];

    if (matchedQuiz) {
      return {
        routeCategory: 'knowledge',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'answer',
          degree: 2,
          engineUsed: 'Knowledge Engine (RAG + FTS5)',
          text: `سؤال اختبار من مادة «${matchedQuiz.subject}»: ${matchedQuiz.question}`,
          sources: [
            {
              title: matchedQuiz.docTitle,
              page: matchedQuiz.pageNumber,
              pageRangeLabel: formatPageRangeLabel([matchedQuiz.pageNumber]),
              origin: 'local',
              excerpt: matchedQuiz.explanation,
            },
          ],
          ui: {
            component: 'quiz_card',
            metadata: { quizId: matchedQuiz.id },
          },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }
  }

  // Personal Memory Query
  const pmHit = personalMemory.find(
    (f) =>
      f.enabled &&
      tokenizeText(f.key + ' ' + f.value).some((t) => tokenizeText(cleanText).includes(t))
  );
  if (pmHit && (norm.includes('اسلوب') || norm.includes('مفضل') || norm.includes('وقتي') || norm.includes('تفضيل'))) {
    return {
      routeCategory: 'knowledge',
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'answer',
        degree: 2,
        engineUsed: 'Memory Engine',
        text: `تفضيلك المسجل في الذاكرة (${pmHit.key}): ${pmHit.value}`,
        ui: { component: 'text' },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  const requestedPage = extractPageNumber(cleanText);
  const explicitStudy = isExplicitStudyIntent(norm);
  const ragStart = performance.now();

  // Handle follow-up intent referencing lastDocTitle if query says "تلخيص المحتوى" or "مزيد من التفاصيل"
  const effectiveQuery =
    (norm.includes('تلخيص المحتوي') || norm.includes('مزيد من التفاصيل')) && context.lastDocTitle
      ? `${context.lastDocTitle} ${context.lastDocPage ? `صفحة ${context.lastDocPage}` : ''} ${cleanText}`
      : cleanText;

  const ragResults = searchKnowledgeHybrid(effectiveQuery, vectorChunks, {
    topK: 3,
    useEmbeddings: config.knowledgeMode === 'hybrid_fts5_embeddings',
    pageFilter: requestedPage ?? ((norm.includes('تلخيص') || norm.includes('تفاصيل')) ? context.lastDocPage : null),
    topicId: topicScopeId,
  });
  const ragMs = Math.max(4, Math.round(performance.now() - ragStart));

  if (ragResults.length > 0 && (explicitStudy || topicScopeId !== null || ragResults[0].combinedScore >= 0.34)) {
    const top = ragResults[0];
    const pageRangeLabel = formatPageRangeLabel(ragResults.map((r) => r.chunk.pageNumber));
    const citations: MessageSourceCitation[] = [
      {
        title: top.chunk.docTitle,
        page: top.chunk.pageNumber,
        pageRangeLabel,
        excerpt: top.chunk.text,
        origin: 'local',
      },
      ...ragResults
        .filter((r) => r.chunk.docId !== top.chunk.docId)
        .map((r) => ({
          title: r.chunk.docTitle,
          page: r.chunk.pageNumber,
          pageRangeLabel: formatPageRangeLabel([r.chunk.pageNumber]),
          excerpt: r.chunk.text,
          origin: 'local' as const,
        })),
    ];

    const wantsDeepExplain =
      norm.includes('بالتفصيل') || norm.includes('مزيد من التفاصيل') || norm.includes('اشرح بعمق');

    if (
      wantsDeepExplain &&
      config.cloudAiEnabled &&
      config.cloudPrivacyConsent &&
      config.connectionMode !== 'offline'
    ) {
      const cloudRes = await fetchCloudAiOnline(
        cleanText,
        responseLang === 'en' ? 'en' : 'ar',
        ragResults
          .map((r) => `${r.chunk.docTitle} (${formatPageRangeLabel([r.chunk.pageNumber])}): ${r.chunk.text}`)
          .join('\n')
      );
      if (cloudRes.ok) {
        return {
          routeCategory: 'knowledge',
          ragMs,
          totalMs: elapsedNow(),
          message: baseMessage({
            type: 'answer',
            degree: 3,
            engineUsed: 'Conversation Engine',
            text: cloudRes.summary,
            sources: citations,
            ragMatches: ragResults,
            ui: { component: 'study_citation_card', metadata: { showKnowledgeActions: true } },
          }),
          nextContext: {
            ...context,
            lastDocTitle: top.chunk.docTitle,
            lastDocPage: top.chunk.pageNumber,
            lastExcerpt: top.chunk.text,
            turnCount: context.turnCount + 1,
          },
          createdTasks: [],
          createdDocs: [],
          createdLearnedRules: [],
          auditEntries: [],
        };
      }
    }

    const answerMode = norm.includes('تلخيص') || norm.includes('لخص')
      ? 'summary'
      : wantsDeepExplain
        ? 'details'
        : 'normal';

    const synthesized = synthesizeCleanArabicAnswer(cleanText, ragResults, responseLang, answerMode);

    return {
      routeCategory: 'knowledge',
      ragMs,
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'answer',
        degree: 2,
        engineUsed: 'Knowledge Engine (RAG + FTS5)',
        text: synthesized,
        sources: citations,
        ragMatches: ragResults,
        ui: { component: 'study_citation_card', metadata: { showKnowledgeActions: true } },
      }),
      nextContext: {
        ...context,
        lastDocTitle: top.chunk.docTitle,
        lastDocPage: top.chunk.pageNumber,
        lastExcerpt: top.chunk.text,
        turnCount: context.turnCount + 1,
      },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // If user explicitly asked about local files or scoped a topic and nothing matched, DO NOT fabricate or jump to web
  if (explicitStudy || topicScopeId !== null) {
    return {
      routeCategory: 'knowledge',
      ragMs,
      totalMs: elapsedNow(),
      message: baseMessage({
        type: 'answer',
        degree: 2,
        engineUsed: 'Knowledge Engine (RAG + FTS5)',
        text: topicScopeId
          ? 'لم أجد مقطعاً مطابقاً لهذا السؤال داخل ملفات الموضوع المحدد حالياً. يمكنك تغيير الموضوع المختار أو إرفاق الملف المطلوب.'
          : 'لم أجد مقطعاً مطابقاً لهذا السؤال في ملفاتك المحفوظة. يمكنك إرفاق الملف عبر زر «+» ثم سؤالي عنه مباشرة.',
        ui: { component: 'text' },
      }),
      nextContext: { ...context, turnCount: context.turnCount + 1 },
      createdTasks: [],
      createdDocs: [],
      createdLearnedRules: [],
      auditEntries: [],
    };
  }

  // ------------------------------------------------------------------
  // ROUTE 4: CONVERSATION ENGINE (General Q&A without fabricated citations)
  // ------------------------------------------------------------------
  if (config.connectionMode !== 'offline' && (config.cloudAiEnabled || config.connectionMode === 'online')) {
    if (config.cloudAiEnabled && config.cloudPrivacyConsent) {
      const aiRes = await fetchCloudAiOnline(cleanText, responseLang === 'en' ? 'en' : 'ar');
      if (aiRes.ok) {
        return {
          routeCategory: 'conversation',
          totalMs: elapsedNow(),
          message: baseMessage({
            type: 'answer',
            degree: 3,
            engineUsed: 'Conversation Engine',
            text: aiRes.summary,
            ui: { component: 'text' },
          }),
          nextContext: { ...context, turnCount: context.turnCount + 1 },
          createdTasks: [],
          createdDocs: [],
          createdLearnedRules: [],
          auditEntries: [],
        };
      }
    }

    // Try live web grounded answer for general factual questions when online
    const grounded = await fetchGoogleSearchGrounded(cleanText, responseLang === 'en' ? 'en' : 'ar');
    if (grounded.ok) {
      return {
        routeCategory: 'conversation',
        totalMs: elapsedNow(),
        message: baseMessage({
          type: 'answer',
          degree: 3,
          engineUsed: 'Conversation Engine',
          text: grounded.summary,
          sources:
            grounded.extraSources?.slice(0, 2).map((s) => ({
              title: s.title,
              url: s.url,
              origin: 'web' as const,
            })) ?? [],
          ui: { component: grounded.extraSources?.length ? 'study_citation_card' : 'text' },
        }),
        nextContext: { ...context, turnCount: context.turnCount + 1 },
        createdTasks: [],
        createdDocs: [],
        createdLearnedRules: [],
        auditEntries: [],
      };
    }
  }

  // Offline / no-cloud clean conversational guidance
  return {
    routeCategory: 'conversation',
    totalMs: elapsedNow(),
    message: baseMessage({
      type: 'answer',
      degree: 3,
      engineUsed: 'Conversation Engine',
      text: 'لم أجد إجابة لهذا السؤال في ملفاتك المحلية. يمكنك إرفاق ملف أو ملاحظة عبر زر «+»، أو طلب «ابحث في الإنترنت عن ...» للحصول على إجابة من الويب.',
      ui: { component: 'text' },
    }),
    nextContext: { ...context, turnCount: context.turnCount + 1 },
    createdTasks: [],
    createdDocs: [],
    createdLearnedRules: [],
    auditEntries: [],
  };
}
