export type WorkspaceDestination = 'home' | 'study' | 'knowledge' | 'tasks' | 'settings';

export type VoiceState =
  | 'IDLE'
  | 'LISTENING'
  | 'TRANSCRIBING'
  | 'THINKING'
  | 'SPEAKING'
  | 'INTERRUPTED'
  | 'WAITING_CLARIFICATION'
  | 'EXECUTING'
  | 'ERROR_RECOVERY';

export type IntelligenceDegree = 0 | 1 | 2 | 3 | 4;

export type EngineName =
  | 'Fast Engine'
  | 'Intent / Small AI Engine'
  | 'Tool / Action Engine'
  | 'Knowledge Engine (RAG + FTS5)'
  | 'Memory Engine'
  | 'Conversation Engine'
  | 'Research Engine'
  | 'Voice / Push-to-Talk Engine';

export type RiskLevel = 'low_read' | 'reversible_write' | 'sensitive_external';

export type DocumentSourceType = 'pdf' | 'docx' | 'txt' | 'note' | 'ocr' | 'web_saved';

export interface DocumentPage {
  pageNumber: number;
  heading?: string;
  text: string;
}

export interface KnowledgeTopic {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface StudyDocument {
  id: string;
  title: string;
  subject: string;
  topicId?: string;
  folder: 'المذاكرة' | 'المحاضرات' | 'ملفات عامة' | 'نتائج الويب';
  sourceType: DocumentSourceType;
  language: 'ar' | 'en' | 'mixed';
  updatedAt: string;
  ocrUsed?: boolean;
  sourceUrl?: string;
  volatility?: 'static' | 'volatile';
  pages: DocumentPage[];
}

export interface VectorChunk {
  id: string;
  docId: string;
  docTitle: string;
  subject: string;
  topicId?: string;
  folder: string;
  sourceType: DocumentSourceType;
  pageNumber: number;
  heading?: string;
  text: string;
  vector: number[];
}

export interface RagSearchResult {
  chunk: VectorChunk;
  ftsScore: number;
  semanticScore: number;
  combinedScore: number;
  matchedTerms: string[];
  crossLanguageMatched: boolean;
}

export interface FormalDialogueRule {
  id: string;
  triggers: string[];
  category: 'سلام' | 'ترحيب' | 'مجاملة' | 'تعريف' | 'وداع';
  response: string;
  language: 'ar' | 'en';
}

export interface PersonalMemoryFact {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  createdAt: string;
}

export interface LearnedCommandRule {
  id: string;
  triggerPhrase: string;
  toolName: string;
  parameters: Record<string, string>;
  enabled: boolean;
  createdAt: string;
}

export interface StudyQuizQuestion {
  id: string;
  docId: string;
  docTitle: string;
  pageNumber: number;
  subject: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyWeakness {
  id: string;
  subject: string;
  topic: string;
  docTitle: string;
  pageNumber: number;
  mistakes: number;
  lastReviewedAt: string;
  recommendedAction: string;
}

export interface StudyPlanItem {
  id: string;
  subject: string;
  topic: string;
  docTitle: string;
  targetDate: string;
  durationMinutes: number;
  completed: boolean;
}

export interface ScheduledTask {
  id: string;
  title: string;
  type: 'alarm' | 'reminder' | 'study_session';
  dueAt: number;
  createdAt: number;
  completed: boolean;
  triggered: boolean;
  linkedDocTitle?: string;
}

export interface DeviceApp {
  id: string;
  name: string;
  englishName: string;
  packageId: string;
  category: string;
  supportsSearch: boolean;
  sampleItems: string[];
}

export interface ToolActionInvocation {
  id: string;
  tool: string;
  parameters: Record<string, string | number | boolean>;
  status: 'completed' | 'awaiting_confirmation' | 'awaiting_biometric' | 'cancelled' | 'failed';
  riskLevel: RiskLevel;
  requires_confirmation: boolean;
  requires_biometric: boolean;
  impactSummary: string;
  verificationNote?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userRequest: string;
  toolName: string;
  parametersSummary: string;
  riskLevel: RiskLevel;
  biometricVerified: boolean;
  resultStatus: 'executed' | 'cancelled' | 'blocked' | 'failed';
  verificationResult: string;
}

export interface MessageSourceCitation {
  title: string;
  page?: number;
  pageRangeLabel?: string;
  excerpt?: string;
  origin: 'local' | 'web';
  url?: string;
  date?: string;
  volatile?: boolean;
}

export interface SadaUnifiedMessage {
  message_id: string;
  timestamp: string;
  userText: string;
  inputMode?: 'text' | 'voice';
  voiceDurationSec?: number;
  detectedLanguage: 'ar' | 'en' | 'mixed';
  type: 'answer' | 'action' | 'clarification' | 'progress' | 'error';
  degree: IntelligenceDegree;
  engineUsed: EngineName;
  text: string;
  language: 'ar' | 'en' | 'mixed';
  speech: {
    enabled: boolean;
    interruptible: boolean;
  };
  sources: MessageSourceCitation[];
  actions: ToolActionInvocation[];
  ui: {
    component:
      | 'text'
      | 'reminder_card'
      | 'study_citation_card'
      | 'quiz_card'
      | 'action_card'
      | 'biometric_gate_card';
    metadata?: Record<string, string | number | boolean>;
  };
  ragMatches?: RagSearchResult[];
  pipelineSteps?: Array<{
    step: string;
    engine: string;
    durationMs: number;
    detail: string;
  }>;
}

export interface PendingSensitiveAction {
  id: string;
  tool: string;
  parameters: Record<string, string | number | boolean>;
  riskLevel: RiskLevel;
  impactDescription: string;
  userPromptText: string;
  step: 'awaiting_user_confirm' | 'awaiting_biometric';
}

export interface PendingSlotClarification {
  intentType: 'task';
  collectedSlots: Record<string, string>;
  missingSlots: string[];
  originalText: string;
}

export interface WorkingContext {
  lastDocTitle: string | null;
  lastDocPage: number | null;
  lastExcerpt: string | null;
  lastWebQuery: string | null;
  lastWebSummary: string | null;
  lastWebSource: string | null;
  lastWebUrl: string | null;
  pendingClarification: PendingSlotClarification | null;
  pendingSensitive: PendingSensitiveAction | null;
  turnCount: number;
}

export interface ChatSession {
  id: string;
  title: string;
  topicId: string | null;
  messages: SadaUnifiedMessage[];
  context: WorkingContext;
  createdAt: string;
  updatedAt: string;
}

export interface DiagnosticsErrorEntry {
  id: string;
  timestamp: string;
  category: 'file_parse' | 'network' | 'voice' | 'routing';
  message: string;
}

export interface DiagnosticsState {
  routeCounts: {
    fast: number;
    knowledge: number;
    research: number;
    conversation: number;
  };
  latencySamples: {
    ragMs: number[];
    responseMs: number[];
    voiceMs: number[];
  };
  errorLog: DiagnosticsErrorEntry[];
}

export interface PlatformConfig {
  // MVP Voice & Speech (Push-to-Talk default; Wake Word deferred to v2.0)
  voiceMode: 'push_to_talk' | 'v2_wake_preview';
  asrEngine: 'sherpa_onnx_int8' | 'web_speech_hybrid';
  ttsEngine: 'android_tts' | 'neural_cloud_tts' | 'piper_optional';
  neuralVoiceName: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  localVoiceURI: string;
  ttsPitch: number;
  androidTtsArabicAvailable: boolean;
  autoSpeakResponse: boolean;
  ttsRate: number;
  sttLanguage: 'multi' | 'ar' | 'en';
  keepRawAudio: false; // Privacy Guard: never store raw audio in MVP

  // Independent Pluggable Models ("SADA is a platform, not a single model")
  intentModel: 'sada_intent_classifier_v1' | 'rules_only';
  toolModel: 'function_gemma_270m_ft' | 'qwen_0_5b_tool' | 'deterministic_parser';
  conversationModel: 'local_compact_summary' | 'gemini_flash_cloud';
  knowledgeMode: 'hybrid_fts5_embeddings' | 'fts5_only';

  // Hybrid & Privacy Controls
  connectionMode: 'offline' | 'smart' | 'online';
  cloudAiEnabled: boolean;
  cloudPrivacyConsent: boolean; // Must explicitly consent before sending excerpts to Cloud AI
  responseLanguage: 'match_user' | 'ar' | 'en';

  // Device RAM & Thermal Policy (4GB vs 6GB RAM)
  deviceRamProfile: '4gb_economy' | '6gb_balanced' | '8gb_performance';
  thermalThrottleActive: boolean;
  batterySaverActive: boolean;

  // Tool & Biometric Safety
  requireBiometricForSensitive: boolean;
  enabledTools: Record<string, boolean>;
}

export interface ToolApiDefinition {
  name: string;
  category: 'system' | 'study' | 'tasks' | 'files' | 'integrations';
  arabicLabel: string;
  description: string;
  riskLevel: RiskLevel;
  requiresConfirmation: boolean;
  requiresBiometric: boolean;
  parametersSchema: Record<string, string>;
}
