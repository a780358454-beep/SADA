import {
  DeviceApp,
  DiagnosticsState,
  FormalDialogueRule,
  KnowledgeTopic,
  LearnedCommandRule,
  PersonalMemoryFact,
  PlatformConfig,
  ScheduledTask,
  StudyDocument,
  StudyPlanItem,
  StudyQuizQuestion,
  StudyWeakness,
  ToolApiDefinition,
} from '../types/assistant';

export const FORMAL_DIALOGUE_RULES: FormalDialogueRule[] = [
  {
    id: 'formal-salam',
    category: 'سلام',
    language: 'ar',
    triggers: ['السلام عليكم', 'سلام عليكم', 'السلام عليكم ورحمه الله'],
    response: 'وعليكم السلام ورحمة الله وبركاته، أهلاً بك. أنا صدى، جاهز لمساعدتك في المذاكرة ومهامك اليومية.',
  },
  {
    id: 'formal-morning',
    category: 'ترحيب',
    language: 'ar',
    triggers: ['صباح الخير', 'صباح النور'],
    response: 'صباح النور والبركة! ما المادة أو المهمة التي نبدأ بها الآن؟',
  },
  {
    id: 'formal-evening',
    category: 'ترحيب',
    language: 'ar',
    triggers: ['مساء الخير', 'مساء النور'],
    response: 'مساء النور، أهلاً بك. تفضل بطلبك أو اسألني عن أي موضوع في ملفاتك.',
  },
  {
    id: 'formal-welcome',
    category: 'ترحيب',
    language: 'ar',
    triggers: ['مرحبا', 'اهلا', 'اهلا وسهلا', 'هلا'],
    response: 'أهلاً بك! يمكنك الضغط على زر التحدث أو كتابة سؤالك عن المحاضرات والمهام.',
  },
  {
    id: 'formal-en',
    category: 'ترحيب',
    language: 'en',
    triggers: ['hello', 'hi', 'good morning', 'good evening'],
    response: 'Hello! I am SADA, your local-first study and personal assistant. How can I help today?',
  },
  {
    id: 'formal-who',
    category: 'تعريف',
    language: 'ar',
    triggers: ['من انت', 'ما هو صدى', 'عرفني بنفسك', 'who are you'],
    response:
      'أنا «صدى» (SADA 2.0)، منصة مساعد شخصي وتعليمي تعمل محلياً أولاً بنواة متعددة النماذج وأدوات مستقلة، مع دعم اختياري للبحث الشبكي والذكاء السحابي.',
  },
  {
    id: 'formal-thanks',
    category: 'مجاملة',
    language: 'ar',
    triggers: ['شكرا', 'شكرا لك', 'يعطيك العافيه', 'thanks', 'thank you'],
    response: 'العفو! بالتوفيق دائماً في دراستك ومهامك.',
  },
];

export const INITIAL_TOPICS: KnowledgeTopic[] = [
  {
    id: 'topic-dbms',
    name: 'مادة قواعد البيانات',
    description: 'محاضرات وملخصات الفهرسة B-Tree، التطبيع، وخصائص ACID.',
    createdAt: '2026-12-10',
  },
  {
    id: 'topic-os',
    name: 'نظم التشغيل والشبكات',
    description: 'جدولة المعالج، الجمود (Deadlock)، وبروتوكولات TCP/UDP.',
    createdAt: '2026-12-11',
  },
  {
    id: 'topic-general',
    name: 'ملاحظات ومشاريع عامة',
    description: 'الملفات الشخصية والملاحظات المضافة يدوياً.',
    createdAt: '2026-12-08',
  },
];

export const INITIAL_DIAGNOSTICS: DiagnosticsState = {
  routeCounts: {
    fast: 0,
    knowledge: 0,
    research: 0,
    conversation: 0,
  },
  latencySamples: {
    ragMs: [],
    responseMs: [],
    voiceMs: [],
  },
  errorLog: [],
};

export const SEED_DOCUMENTS: StudyDocument[] = [
  {
    id: 'doc-dbms',
    title: 'Database_Management_System.pdf',
    subject: 'قواعد البيانات',
    topicId: 'topic-dbms',
    folder: 'المحاضرات',
    sourceType: 'pdf',
    language: 'en',
    updatedAt: '2026-12-10',
    pages: [
      {
        pageNumber: 4,
        heading: 'Introduction to DBMS & ACID Properties',
        text: 'قواعد البيانات (Database Management System) هي مجموعة منظمة من البيانات المخزنة بطريقة تسهل إدارتها والبحث فيها باستخدام الجداول والمفاتيح الأساسية والأجنبية، وتُستخدم في التعليم والأعمال والطب. تضمن خصائص ACID موثوقية المعاملات (الذرية، الاتساق، العزل، والديمومة).',
      },
      {
        pageNumber: 12,
        heading: 'B-Tree Indexing & Normalization (1NF–3NF)',
        text: 'تحفظ فهارس B-Tree مفاتيح البحث مرتبة في عقد متوازنة لتسريع استعلامات SELECT وتجنب المسح الكامل للجداول الضخمة. أما التطبيع (Normalization) فيقلل التكرار: 1NF يفرض قيماً ذرية، و2NF يزيل الاعتماد الجزئي، و3NF يزيل الاعتماد المتعدي.',
      },
    ],
  },
  {
    id: 'doc-os',
    title: 'محاضرات_نظم_التشغيل_الفصل_الثالث.pdf',
    subject: 'نظم التشغيل',
    topicId: 'topic-os',
    folder: 'المحاضرات',
    sourceType: 'pdf',
    language: 'ar',
    updatedAt: '2026-12-11',
    pages: [
      {
        pageNumber: 4,
        heading: 'جدولة المعالج (CPU Scheduling)',
        text: 'تهدف خوارزميات جدولة المعالج إلى تعظيم استغلال وحدة المعالجة المركزية وتقليل زمن الانتظار. من أشهر الخوارزميات: Round Robin التي تمنح كل عملية شريحة زمنية ثابتة (Time Quantum)، وخوارزمية Shortest Job First التي تقلل متوسط زمن الانتظار.',
      },
      {
        pageNumber: 8,
        heading: 'إدارة الذاكرة والاختناق (Deadlock)',
        text: 'يحدث الجمود (Deadlock) عندما تنتظر مجموعة عمليات موارد محجوزة لدى بعضها البعض. شروط كوفمان الأربعة لحدوث الجمود هي: الاستبعاد المتبادل (Mutual Exclusion)، الحجز والانتظار (Hold and Wait)، عدم الانتزاع (No Preemption)، والانتظار الدائري (Circular Wait).',
      },
    ],
  },
  {
    id: 'doc-networks',
    title: 'ملخص_شبكات_الحاسب.docx',
    subject: 'شبكات الحاسب',
    topicId: 'topic-os',
    folder: 'المذاكرة',
    sourceType: 'docx',
    language: 'mixed',
    updatedAt: '2026-12-09',
    pages: [
      {
        pageNumber: 3,
        heading: 'الفرق بين TCP و UDP',
        text: 'بروتوكول TCP موثوق (Connection-oriented) يضمن وصول الحزم بالترتيب عبر آلية Three-Way Handshake وإعادة الإرسال، بينما بروتوكول UDP أسرع ولا يضمن الترتيب مما يجعله مناسباً للبث المباشر والمكالمات الصوتية والألعاب.',
      },
    ],
  },
  {
    id: 'doc-accounting',
    title: 'ملاحظات_الميزانية_الشخصية.txt',
    subject: 'تخطيط شخصي',
    topicId: 'topic-general',
    folder: 'ملفات عامة',
    sourceType: 'txt',
    language: 'ar',
    updatedAt: '2026-12-08',
    pages: [
      {
        pageNumber: 1,
        heading: 'بنود المصروفات الشهرية',
        text: 'تخصيص 50% للاحتياجات الأساسية، 30% للتطوير والكتب والاشتراكات التعليمية، و20% للادخار الشهري الثابت.',
      },
    ],
  },
];

export const INITIAL_QUIZ_BANK: StudyQuizQuestion[] = [
  {
    id: 'quiz-1',
    docId: 'doc-os',
    docTitle: 'محاضرات_نظم_التشغيل_الفصل_الثالث.pdf',
    pageNumber: 8,
    subject: 'نظم التشغيل',
    question: 'ما هو أحد الشروط الأربعة الضرورية لحدوث الجمود (Deadlock) في نظم التشغيل؟',
    options: [
      'وجود شريحة زمنية ثابتة (Time Quantum)',
      'الانتظار الدائري (Circular Wait) مع الحجز والانتظار',
      'استخدام فهارس B-Tree في الذاكرة',
      'إعادة إرسال الحزم عبر Three-Way Handshake',
    ],
    correctIndex: 1,
    explanation: 'بحسب صفحة 8 من محاضرات نظم التشغيل، شروط كوفمان الأربعة هي الاستبعاد المتبادل، الحجز والانتظار، عدم الانتزاع، والانتظار الدائري.',
  },
  {
    id: 'quiz-2',
    docId: 'doc-dbms',
    docTitle: 'Database_Management_System.pdf',
    pageNumber: 12,
    subject: 'قواعد البيانات',
    question: 'ما الفائدة الأساسية لاستخدام فهارس B-Tree في قواعد البيانات؟',
    options: [
      'تسريع استعلامات SELECT وتجنب المسح الكامل للجدول (Full-Table Scan)',
      'إلغاء الحاجة إلى المفاتيح الأساسية (Primary Keys)',
      'ضغط الملفات الصوتية قبل تخزينها',
      'تبديل بروتوكول TCP إلى UDP',
    ],
    correctIndex: 0,
    explanation: 'صفحة 12 من Database_Management_System.pdf توضح أن B-Tree تحفظ المفاتيح مرتبة لتسريع الاستعلامات وتقليل Full-table scans.',
  },
  {
    id: 'quiz-3',
    docId: 'doc-networks',
    docTitle: 'ملخص_شبكات_الحاسب.docx',
    pageNumber: 3,
    subject: 'شبكات الحاسب',
    question: 'لماذا يُفضَّل بروتوكول UDP في المكالمات الصوتية والبث المباشر مقارنةً بـ TCP؟',
    options: [
      'لأنه يجري Three-Way Handshake قبل كل حزمة',
      'لأنه أسرع وبدون تأخير إعادة الإرسال والترتيب الإلزامي',
      'لأنه يشفر البيانات تلقائياً بمفتاح خاص',
      'لأنه يعمل فقط داخل الجهاز دون شبكة',
    ],
    correctIndex: 1,
    explanation: 'في صفحة 3 من ملخص شبكات الحاسب: UDP أسرع ولا يضمن الترتيب مما يناسب البث المباشر والمكالمات الصوتية.',
  },
];

export const INITIAL_WEAKNESSES: StudyWeakness[] = [
  {
    id: 'weak-1',
    subject: 'قواعد البيانات',
    topic: 'التطبيع (2NF vs 3NF)',
    docTitle: 'Database_Management_System.pdf',
    pageNumber: 12,
    mistakes: 2,
    lastReviewedAt: '2026-12-10',
    recommendedAction: 'مراجعة الفرق بين الاعتماد الجزئي والاعتماد المتعدي في صفحة 12',
  },
  {
    id: 'weak-2',
    subject: 'نظم التشغيل',
    topic: 'شروط الجمود (Deadlock)',
    docTitle: 'محاضرات_نظم_التشغيل_الفصل_الثالث.pdf',
    pageNumber: 8,
    mistakes: 1,
    lastReviewedAt: '2026-12-11',
    recommendedAction: 'حل سؤال تطبيقي حول كسر الانتظار الدائري',
  },
];

export const INITIAL_STUDY_PLAN: StudyPlanItem[] = [
  {
    id: 'plan-1',
    subject: 'نظم التشغيل',
    topic: 'مراجعة الفصل الثالث: جدولة المعالج والجمود',
    docTitle: 'محاضرات_نظم_التشغيل_الفصل_الثالث.pdf',
    targetDate: 'اليوم 20:00',
    durationMinutes: 45,
    completed: false,
  },
  {
    id: 'plan-2',
    subject: 'قواعد البيانات',
    topic: 'فهم فهارس B-Tree ومستويات التطبيع',
    docTitle: 'Database_Management_System.pdf',
    targetDate: 'غداً 18:00',
    durationMinutes: 35,
    completed: false,
  },
];

export const INITIAL_PERSONAL_MEMORY: PersonalMemoryFact[] = [
  {
    id: 'pm-1',
    key: 'أسلوب الشرح المفضل',
    value: 'شرح مبسط بالعربية مع إبقاء المصطلحات الإنجليزية التقنية كما هي وذكر رقم الصفحة.',
    enabled: true,
    createdAt: '2026-12-10',
  },
  {
    id: 'pm-2',
    key: 'وقت المذاكرة اليومي',
    value: 'من الساعة 8:00 مساءً إلى 10:30 مساءً.',
    enabled: true,
    createdAt: '2026-12-11',
  },
];

export const INITIAL_LEARNED_COMMANDS: LearnedCommandRule[] = [
  {
    id: 'lc-1',
    triggerPhrase: 'افتح الدراسة',
    toolName: 'app.open',
    parameters: { appName: 'مكتبة المحاضرات' },
    enabled: true,
    createdAt: '2026-12-10',
  },
];

export const SEED_APPS: DeviceApp[] = [
  {
    id: 'app-notes',
    name: 'الملاحظات',
    englishName: 'Notes',
    packageId: 'com.sada.notes',
    category: 'إنتاجية',
    supportsSearch: true,
    sampleItems: ['ملخص نظم التشغيل', 'أفكار مشروع التخرج'],
  },
  {
    id: 'app-whatsapp',
    name: 'واتساب',
    englishName: 'WhatsApp',
    packageId: 'com.whatsapp',
    category: 'تواصل',
    supportsSearch: true,
    sampleItems: ['مجموعة الدراسة', 'أحمد العتيبي'],
  },
  {
    id: 'app-calendar',
    name: 'التقويم',
    englishName: 'Calendar',
    packageId: 'com.android.calendar',
    category: 'تنظيم',
    supportsSearch: true,
    sampleItems: ['اختبار قواعد البيانات - الأحد', 'تسليم مشروع الشبكات'],
  },
  {
    id: 'app-camera',
    name: 'الكاميرا',
    englishName: 'Camera',
    packageId: 'com.android.camera2',
    category: 'أدوات',
    supportsSearch: false,
    sampleItems: ['التقاط صورة', 'مسح صفحة كتاب ضوئياً (OCR)'],
  },
  {
    id: 'app-files',
    name: 'مدير الملفات',
    englishName: 'Files',
    packageId: 'com.android.documentsui',
    category: 'ملفات',
    supportsSearch: true,
    sampleItems: ['مجلد المحاضرات', 'مجلد المذاكرة'],
  },
];

export const INITIAL_TASKS: ScheduledTask[] = [
  {
    id: 'task-1',
    title: 'مراجعة الفصل الثالث — نظم التشغيل',
    type: 'study_session',
    dueAt: Date.now() + 40 * 60 * 1000,
    createdAt: Date.now() - 15 * 60 * 1000,
    completed: false,
    triggered: false,
    linkedDocTitle: 'محاضرات_نظم_التشغيل_الفصل_الثالث.pdf',
  },
  {
    id: 'task-2',
    title: 'تذكير بحل اختبار قواعد البيانات القصير',
    type: 'reminder',
    dueAt: Date.now() + 110 * 60 * 1000,
    createdAt: Date.now() - 25 * 60 * 1000,
    completed: false,
    triggered: false,
    linkedDocTitle: 'Database_Management_System.pdf',
  },
];

/**
 * Model-Agnostic Tool API Registry (Tenth decision / Modification #5)
 * Whether FunctionGemma 270M, Qwen 0.5B, or rules invoke the tool, the contract stays identical.
 */
export const TOOL_API_REGISTRY: ToolApiDefinition[] = [
  {
    name: 'system.time',
    category: 'system',
    arabicLabel: 'قراءة الوقت والتاريخ',
    description: 'دالة فورية ضمن Fast Engine دون استدعاء نموذج لغوي.',
    riskLevel: 'low_read',
    requiresConfirmation: false,
    requiresBiometric: false,
    parametersSchema: { format: 'string (ar|en)' },
  },
  {
    name: 'app.open',
    category: 'system',
    arabicLabel: 'فتح تطبيق عبر Android Intent',
    description: 'فتح تطبيق مسموح به عبر واجهات النظام الرسمية.',
    riskLevel: 'low_read',
    requiresConfirmation: false,
    requiresBiometric: false,
    parametersSchema: { appName: 'string', packageId: 'string' },
  },
  {
    name: 'reminder.create',
    category: 'tasks',
    arabicLabel: 'إنشاء تذكير أو منبه',
    description: 'كتابة مهمة مجدولة في SQLite + WorkManager.',
    riskLevel: 'reversible_write',
    requiresConfirmation: false,
    requiresBiometric: false,
    parametersSchema: { title: 'string', datetime: 'ISO-8601', type: 'reminder|alarm|study_session' },
  },
  {
    name: 'note.create',
    category: 'files',
    arabicLabel: 'حفظ ملاحظة محلية',
    description: 'إنشاء مستند ملاحظة وفهرسته في Knowledge Engine.',
    riskLevel: 'reversible_write',
    requiresConfirmation: false,
    requiresBiometric: false,
    parametersSchema: { title: 'string', content: 'string', subject: 'string' },
  },
  {
    name: 'study.search',
    category: 'study',
    arabicLabel: 'البحث الهجين في الكتب والمحاضرات',
    description: 'استرجاع المقاطع مع اسم الملف ورقم الصفحة عبر FTS5 + Embeddings.',
    riskLevel: 'low_read',
    requiresConfirmation: false,
    requiresBiometric: false,
    parametersSchema: { query: 'string', pageFilter: 'number?' },
  },
  {
    name: 'study.quiz',
    category: 'study',
    arabicLabel: 'توليد اختبار قصير من الملفات',
    description: 'طرح أسئلة مرتبطة بمصدر محدد وتحديث نقاط الضعف.',
    riskLevel: 'low_read',
    requiresConfirmation: false,
    requiresBiometric: false,
    parametersSchema: { subject: 'string?' },
  },
  {
    name: 'file.delete',
    category: 'files',
    arabicLabel: 'حذف ملفات أو مجلد',
    description: 'عملية حساسة غير قابلة للتراجع تتطلب تأكيداً ثم AndroidX BiometricPrompt.',
    riskLevel: 'sensitive_external',
    requiresConfirmation: true,
    requiresBiometric: true,
    parametersSchema: { folder: 'string', count: 'number' },
  },
  {
    name: 'whatsapp.send',
    category: 'integrations',
    arabicLabel: 'إرسال رسالة خارجية (WhatsApp)',
    description: 'إجراء بأثر خارجي يتطلب تأكيد المستلم والنص ثم BiometricPrompt.',
    riskLevel: 'sensitive_external',
    requiresConfirmation: true,
    requiresBiometric: true,
    parametersSchema: { recipient: 'string', message: 'string' },
  },
];

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  voiceMode: 'push_to_talk',
  asrEngine: 'sherpa_onnx_int8',
  ttsEngine: 'android_tts',
  neuralVoiceName: 'Kore',
  localVoiceURI: '',
  ttsPitch: 1.0,
  androidTtsArabicAvailable: true,
  autoSpeakResponse: true,
  ttsRate: 1.0,
  sttLanguage: 'multi',
  keepRawAudio: false,

  intentModel: 'sada_intent_classifier_v1',
  toolModel: 'function_gemma_270m_ft',
  conversationModel: 'local_compact_summary',
  knowledgeMode: 'hybrid_fts5_embeddings',

  connectionMode: 'smart',
  cloudAiEnabled: false,
  cloudPrivacyConsent: false,
  responseLanguage: 'match_user',

  deviceRamProfile: '4gb_economy',
  thermalThrottleActive: false,
  batterySaverActive: false,

  requireBiometricForSensitive: true,
  enabledTools: {
    'system.time': true,
    'app.open': true,
    'reminder.create': true,
    'note.create': true,
    'study.search': true,
    'study.quiz': true,
    'file.delete': true,
    'whatsapp.send': true,
  },
};

export const HOME_SHORTCUTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'كم الساعة؟ (درجة 0)',
    prompt: 'كم الساعة الآن؟',
  },
  {
    label: 'ذكرني بالمراجعة (درجة 1)',
    prompt: 'ذكرني بعد 15 دقيقة بمراجعة قواعد البيانات',
  },
  {
    label: 'اشرح صفحة 12 من محاضرتي (درجة 2)',
    prompt: 'اشرح الصفحة 12 من محاضرة قواعد البيانات',
  },
  {
    label: 'اشرح الجمود Deadlock (عربي/مختلط)',
    prompt: 'ما هي شروط حدوث الجمود Deadlock في نظم التشغيل؟',
  },
  {
    label: 'اختبار حساس + BiometricPrompt',
    prompt: 'احذف جميع الملفات الموجودة في مجلد المحاضرات',
  },
  {
    label: 'بحث إنترنت (درجة 4)',
    prompt: 'ابحث في الإنترنت عن حالة الطقس في الرياض',
  },
];

export const SPEC_2_CHECKLIST: Array<{ id: string; category: string; text: string }> = [
  {
    id: 'spec-1',
    category: 'MVP 1.0',
    text: 'تضييق MVP على المساعد التعليمي والشخصي مع Push-to-Talk وتأجيل Wake Word للخلفية إلى v2.0',
  },
  {
    id: 'spec-2',
    category: 'الأمان',
    text: 'حذف Speaker Verification واستبداله بـ AndroidX BiometricPrompt الظاهر للإجراءات الحساسة',
  },
  {
    id: 'spec-3',
    category: 'المعمارية',
    text: 'فصل فهم النوايا العربية عن استدعاء الأدوات (FunctionGemma / JSON Schema) عبر Tool API مستقل',
  },
  {
    id: 'spec-4',
    category: 'المعرفة',
    text: 'بحث هجين FTS5 + Embeddings ثنائي اللغة مع إظهار اسم الملف ورقم الصفحة وعدم اختلاق مصدر',
  },
  {
    id: 'spec-5',
    category: 'الصوت',
    text: 'Android TextToSpeech API افتراضياً مع فحص توفر العربية (isLanguageAvailable) + Sherpa-ONNX INT8',
  },
  {
    id: 'spec-6',
    category: 'السحابة',
    text: 'العمل بالكامل دون API سحابي، وعدم إرسال الملفات الخاصة لـ Gemini دون موافقة صريحة من المستخدم',
  },
];
