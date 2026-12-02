import { z } from 'zod';
import { sanitizeSlug, sanitizeText } from './content';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const LEARNING_SKILLS = [
  'reading',
  'writing',
  'listening',
  'speaking',
  'grammar',
  'vocab',
  'exam',
] as const;
export type LearningSkill = (typeof LEARNING_SKILLS)[number];

export const KANBAN_STATUSES = ['backlog', 'in-progress', 'review', 'mastered'] as const;
export type KanbanStatus = (typeof KANBAN_STATUSES)[number];

export const AI_PROVIDERS = ['gemini', 'claude'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const EXPLANATION_STYLES = ['detailed-tr', 'gradual-de', 'immersion-de'] as const;
export type ExplanationStyle = (typeof EXPLANATION_STYLES)[number];

export const GERMAN_ARTICLES = ['der', 'die', 'das', 'none'] as const;
export type GermanArticle = (typeof GERMAN_ARTICLES)[number];

export const DOCUMENT_KINDS = ['note', 'writing-practice', 'summary', 'imported'] as const;
export type LearningDocumentKind = (typeof DOCUMENT_KINDS)[number];

export const CONVERSATION_MODES = ['speaking-eval', 'roleplay', 'tutor-chat', 'shadowing'] as const;
export type LearningConversationMode = (typeof CONVERSATION_MODES)[number];

export const GEMINI_TEXT_MODELS = [
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
] as const;

export const CLAUDE_TEXT_MODELS = [
  'claude-sonnet-5-5',
  'claude-haiku-5-5',
  'claude-opus-5-5',
  'claude-sonnet-4-6',
] as const;

export const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
] as const;

export const MAX_LEARNING_DOCUMENT_BYTES = 250 * 1024;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const sanitizedString = (min: number, max: number) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? sanitizeText(value) : value),
    z.string().min(min).max(max),
  );

const optionalSanitizedString = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== 'string') return value;
      const cleaned = sanitizeText(value);
      return cleaned === '' ? undefined : cleaned;
    },
    z.string().max(max).optional(),
  );

const stringList = (maxItems: number, maxLen: number) =>
  z.array(sanitizedString(1, maxLen)).max(maxItems);

export const dailyScheduleBlockSchema = z.object({
  id: sanitizedString(1, 60),
  label: sanitizedString(2, 100),
  timeWindow: sanitizedString(3, 40),
  focus: sanitizedString(2, 180),
  targetMinutes: z.number().int().min(10).max(240),
});
export type DailyScheduleBlock = z.infer<typeof dailyScheduleBlockSchema>;

export const learningTrackSchema = z.object({
  schemaVersion: z.number().int().min(1).max(10),
  slug: z.string().min(2).max(80).regex(SLUG_PATTERN),
  title: sanitizedString(2, 120),
  subtitle: sanitizedString(4, 240),
  targetLanguage: sanitizedString(2, 40),
  nativeLanguage: sanitizedString(2, 40),
  currentLevel: z.enum(CEFR_LEVELS),
  targetLevel: z.enum(CEFR_LEVELS),
  targetDate: z.string().regex(DATE_PATTERN),
  dailyGoalMinutes: z.number().int().min(15).max(720),
  aiProvider: z.enum(AI_PROVIDERS),
  geminiModel: sanitizedString(3, 80),
  claudeModel: sanitizedString(3, 80),
  hybridSpeakingMode: z.boolean(),
  explanationStyle: z.enum(EXPLANATION_STYLES),
  xp: z.number().int().min(0).max(10_000_000),
  streakDays: z.number().int().min(0).max(3650),
  lastStudyDate: z.string().regex(DATE_PATTERN).optional(),
  enabledSkills: z.array(z.enum(LEARNING_SKILLS)).min(1).max(7),
  dailyBlocks: z.array(dailyScheduleBlockSchema).max(10),
  isPublicOverview: z.boolean(),
  updatedAt: z.string().max(40).optional(),
});
export type LearningTrack = z.infer<typeof learningTrackSchema>;

export const learningItemSchema = z.object({
  id: z.string().min(2).max(100).regex(SLUG_PATTERN),
  trackSlug: z.string().min(2).max(80).regex(SLUG_PATTERN),
  level: z.enum(CEFR_LEVELS),
  unit: z.number().int().min(1).max(30),
  order: z.number().int().min(0).max(10000),
  skill: z.enum(LEARNING_SKILLS),
  status: z.enum(KANBAN_STATUSES),
  title: sanitizedString(2, 140),
  summary: sanitizedString(4, 400),
  grammarTargets: stringList(12, 120),
  vocabTargets: stringList(16, 120),
  turkishTrapNote: optionalSanitizedString(500),
  goetheTaskFormat: optionalSanitizedString(160),
  estimatedMinutes: z.number().int().min(5).max(600),
  masteryScore: z.number().int().min(0).max(100),
  dueAt: z.string().max(40).optional(),
  repetitions: z.number().int().min(0).max(1000),
  intervalDays: z.number().int().min(0).max(3650),
  easeFactor: z.number().min(1.3).max(4),
  isPublic: z.boolean(),
  ownerNotes: optionalSanitizedString(4000),
  updatedAt: z.string().max(40).optional(),
});
export type LearningItem = z.infer<typeof learningItemSchema>;

export const learningDocumentSchema = z.object({
  id: z.string().min(2).max(100).regex(SLUG_PATTERN),
  trackSlug: z.string().min(2).max(80).regex(SLUG_PATTERN),
  title: sanitizedString(2, 160),
  kind: z.enum(DOCUMENT_KINDS),
  level: z.enum(CEFR_LEVELS),
  itemId: z.string().max(100).optional(),
  prompt: optionalSanitizedString(2000),
  content: sanitizedString(1, 32000),
  aiFeedback: optionalSanitizedString(16000),
  score: z.number().int().min(0).max(100).optional(),
  providerUsed: z.enum(AI_PROVIDERS).optional(),
  tags: stringList(10, 40),
  isPublic: z.boolean(),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
});
export type LearningDocument = z.infer<typeof learningDocumentSchema>;

export const conversationTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: sanitizedString(1, 8000),
  translationTr: optionalSanitizedString(8000),
  pronunciationScore: z.number().int().min(0).max(100).optional(),
  corrections: stringList(10, 400).optional(),
  timestamp: z.string().max(40),
});
export type ConversationTurn = z.infer<typeof conversationTurnSchema>;

export const learningConversationSchema = z.object({
  id: z.string().min(2).max(100).regex(SLUG_PATTERN),
  trackSlug: z.string().min(2).max(80).regex(SLUG_PATTERN),
  title: sanitizedString(2, 160),
  mode: z.enum(CONVERSATION_MODES),
  level: z.enum(CEFR_LEVELS),
  itemId: z.string().max(100).optional(),
  providerUsed: sanitizedString(2, 60),
  turns: z.array(conversationTurnSchema).min(1).max(60),
  summaryFeedback: optionalSanitizedString(4000),
  averageScore: z.number().int().min(0).max(100).optional(),
  isPublic: z.boolean(),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
});
export type LearningConversation = z.infer<typeof learningConversationSchema>;

export const learningVocabCardSchema = z.object({
  id: z.string().min(2).max(100).regex(SLUG_PATTERN),
  trackSlug: z.string().min(2).max(80).regex(SLUG_PATTERN),
  level: z.enum(CEFR_LEVELS),
  article: z.enum(GERMAN_ARTICLES),
  word: sanitizedString(1, 100),
  plural: optionalSanitizedString(100),
  meaningTr: sanitizedString(1, 240),
  exampleDe: sanitizedString(1, 400),
  exampleTr: optionalSanitizedString(400),
  phoneticHint: optionalSanitizedString(160),
  tags: stringList(8, 40),
  repetitions: z.number().int().min(0).max(1000),
  intervalDays: z.number().int().min(0).max(3650),
  easeFactor: z.number().min(1.3).max(4),
  dueAt: z.string().max(40),
});
export type LearningVocabCard = z.infer<typeof learningVocabCardSchema>;

export const learningStudySessionSchema = z.object({
  id: z.string().min(2).max(100).regex(SLUG_PATTERN),
  trackSlug: z.string().min(2).max(80).regex(SLUG_PATTERN),
  date: z.string().regex(DATE_PATTERN),
  minutes: z.number().int().min(1).max(720),
  skill: z.enum(LEARNING_SKILLS),
  xpEarned: z.number().int().min(0).max(5000),
  itemId: z.string().max(100).optional(),
  completedBlockId: z.string().max(60).optional(),
  note: optionalSanitizedString(300),
  createdAt: z.string().max(40),
});
export type LearningStudySession = z.infer<typeof learningStudySessionSchema>;

export interface PublicLearningTrackProjection {
  track: Omit<LearningTrack, 'aiProvider' | 'geminiModel' | 'claudeModel' | 'hybridSpeakingMode'>;
  items: Array<Omit<LearningItem, 'ownerNotes'>>;
  documents: LearningDocument[];
  conversations: LearningConversation[];
  stats: {
    totalMinutes: number;
    todayMinutes: number;
    vocabCount: number;
    dueVocabCount: number;
    sessionCount: number;
  };
}

export interface AiProviderStatus {
  geminiConfigured: boolean;
  claudeConfigured: boolean;
  geminiTextModels: readonly string[];
  claudeTextModels: readonly string[];
  geminiTtsModels: readonly string[];
}

export interface AiLessonPayload {
  title: string;
  level: CefrLevel;
  overviewTr: string;
  grammarRules: Array<{
    ruleTitle: string;
    explanationTr: string;
    turkishComparison: string;
    formula: string;
  }>;
  examples: Array<{
    de: string;
    tr: string;
    breakdown: string;
    pronunciationTip: string;
  }>;
  commonTrapsForTurkishSpeakers: string[];
  miniQuiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanationTr: string;
  }>;
}

export interface AiReadingPayload {
  title: string;
  level: CefrLevel;
  passageDe: string;
  glossVocabulary: Array<{
    word: string;
    article: GermanArticle;
    plural: string;
    meaningTr: string;
  }>;
  questions: Array<{
    questionDe: string;
    questionTr: string;
    options: string[];
    correctIndex: number;
    explanationTr: string;
  }>;
}

export interface AiWritingFeedback {
  overallScore: number;
  cefrEstimate: string;
  taskCompletion: number;
  grammarAccuracy: number;
  vocabularyRange: number;
  cohesion: number;
  summaryTr: string;
  corrections: Array<{
    original: string;
    corrected: string;
    ruleTr: string;
    errorType: string;
  }>;
  c1UpgradeDe: string;
  suggestedVocabCards: Array<{
    word: string;
    article: GermanArticle;
    plural: string;
    meaningTr: string;
    exampleDe: string;
  }>;
}

export interface AiListeningPayload {
  title: string;
  level: CefrLevel;
  format: 'monologue' | 'dialogue';
  transcriptDe: string;
  translationTr: string;
  dictationTargetDe: string;
  questions: Array<{
    questionDe: string;
    options: string[];
    correctIndex: number;
    explanationTr: string;
  }>;
}

export interface AiWordLookup {
  word: string;
  baseForm: string;
  article: GermanArticle;
  plural: string;
  partOfSpeech: string;
  meaningTr: string;
  exampleDe: string;
  exampleTr: string;
  phoneticHint: string;
}

export interface AiSpeechAssessment {
  mode: 'gemini-audio' | 'hybrid-gemini-claude' | 'claude-text-only';
  transcriptDe: string;
  overallScore: number;
  pronunciationScore: number;
  fluencyScore: number;
  grammarScore: number;
  phoneticIssues: Array<{
    targetSound: string;
    heardIssue: string;
    howToFixTr: string;
    practiceWord: string;
  }>;
  grammarFeedbackTr: string;
  correctedGerman: string;
  nextReplyDe: string;
  nextReplyTr: string;
  acousticMeasured: boolean;
}

export interface AiTutorTurn {
  replyDe: string;
  replyTr: string;
  corrections: string[];
  followUpQuestionDe: string;
  vocabHighlights: Array<{
    word: string;
    article: GermanArticle;
    meaningTr: string;
  }>;
}

export interface Sm2State {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
}

export type Sm2Quality = 0 | 1 | 2 | 3 | 4 | 5;

export interface Sm2Result extends Sm2State {
  dueAt: string;
}

/** Computes next spaced-repetition interval using SM-2. */
export const calculateSm2Review = (
  state: Sm2State,
  quality: Sm2Quality,
  nowMs: number = Date.now(),
): Sm2Result => {
  const clampedEase = Math.max(1.3, state.easeFactor);
  let repetitions = state.repetitions;
  let intervalDays = state.intervalDays;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * clampedEase);
    repetitions += 1;
  }

  const nextEase = Math.max(
    1.3,
    Number((clampedEase + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)),
  );

  const dueAt = new Date(nowMs + intervalDays * 24 * 60 * 60 * 1000).toISOString();
  return {
    repetitions,
    intervalDays,
    easeFactor: nextEase,
    dueAt,
  };
};

export interface TrackAnalytics {
  overallMasteryPercent: number;
  daysRemaining: number;
  todayMinutes: number;
  todayGoalPercent: number;
  totalMinutes: number;
  dueItemsCount: number;
  dueVocabCount: number;
  byLevel: Record<CefrLevel, { total: number; mastered: number; avgMastery: number }>;
  bySkill: Record<LearningSkill, { total: number; avgMastery: number }>;
  statusCounts: Record<KanbanStatus, number>;
}

export const localDateKey = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const computeTrackAnalytics = (
  track: Pick<LearningTrack, 'targetDate' | 'dailyGoalMinutes'>,
  items: readonly LearningItem[],
  sessions: readonly LearningStudySession[],
  vocabCards: readonly LearningVocabCard[],
  nowMs: number = Date.now(),
): TrackAnalytics => {
  const today = localDateKey(new Date(nowMs));
  const targetMs = Date.parse(`${track.targetDate}T23:59:59Z`);
  const daysRemaining = Number.isFinite(targetMs)
    ? Math.max(0, Math.ceil((targetMs - nowMs) / (24 * 60 * 60 * 1000)))
    : 0;

  const byLevel = {
    A1: { total: 0, mastered: 0, avgMastery: 0 },
    A2: { total: 0, mastered: 0, avgMastery: 0 },
    B1: { total: 0, mastered: 0, avgMastery: 0 },
    B2: { total: 0, mastered: 0, avgMastery: 0 },
    C1: { total: 0, mastered: 0, avgMastery: 0 },
  } as TrackAnalytics['byLevel'];

  const levelSums: Record<CefrLevel, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };
  const skillSums: Record<LearningSkill, number> = {
    reading: 0,
    writing: 0,
    listening: 0,
    speaking: 0,
    grammar: 0,
    vocab: 0,
    exam: 0,
  };
  const bySkill = {
    reading: { total: 0, avgMastery: 0 },
    writing: { total: 0, avgMastery: 0 },
    listening: { total: 0, avgMastery: 0 },
    speaking: { total: 0, avgMastery: 0 },
    grammar: { total: 0, avgMastery: 0 },
    vocab: { total: 0, avgMastery: 0 },
    exam: { total: 0, avgMastery: 0 },
  } as TrackAnalytics['bySkill'];

  const statusCounts: Record<KanbanStatus, number> = {
    backlog: 0,
    'in-progress': 0,
    review: 0,
    mastered: 0,
  };

  let masterySum = 0;
  let dueItemsCount = 0;
  for (const item of items) {
    masterySum += item.masteryScore;
    statusCounts[item.status] += 1;
    byLevel[item.level].total += 1;
    if (item.status === 'mastered') byLevel[item.level].mastered += 1;
    levelSums[item.level] += item.masteryScore;
    bySkill[item.skill].total += 1;
    skillSums[item.skill] += item.masteryScore;
    if (item.dueAt && Date.parse(item.dueAt) <= nowMs && item.status !== 'mastered') {
      dueItemsCount += 1;
    }
  }

  for (const level of CEFR_LEVELS) {
    const count = byLevel[level].total;
    byLevel[level].avgMastery = count ? Math.round(levelSums[level] / count) : 0;
  }
  for (const skill of LEARNING_SKILLS) {
    const count = bySkill[skill].total;
    bySkill[skill].avgMastery = count ? Math.round(skillSums[skill] / count) : 0;
  }

  let todayMinutes = 0;
  let totalMinutes = 0;
  for (const session of sessions) {
    totalMinutes += session.minutes;
    if (session.date === today) todayMinutes += session.minutes;
  }

  const dueVocabCount = vocabCards.filter((card) => Date.parse(card.dueAt) <= nowMs).length;
  const overallMasteryPercent = items.length ? Math.round(masterySum / items.length) : 0;
  const todayGoalPercent = track.dailyGoalMinutes > 0
    ? Math.min(100, Math.round((todayMinutes / track.dailyGoalMinutes) * 100))
    : 0;

  return {
    overallMasteryPercent,
    daysRemaining,
    todayMinutes,
    todayGoalPercent,
    totalMinutes,
    dueItemsCount,
    dueVocabCount,
    byLevel,
    bySkill,
    statusCounts,
  };
};

export interface CloneTrackOptions {
  title: string;
  subtitle: string;
  targetLanguage: string;
  targetDate: string;
  dailyGoalMinutes: number;
  copyItems: boolean;
  enabledSkills: LearningSkill[];
}

export const createClonedTrackDraft = (
  sourceTrack: LearningTrack,
  sourceItems: readonly LearningItem[],
  options: CloneTrackOptions,
): { track: LearningTrack; items: LearningItem[] } => {
  const baseSlug = sanitizeSlug(options.title) || `track-${Date.now()}`;
  const slug = baseSlug.slice(0, 72);
  const nowIso = new Date().toISOString();

  const track: LearningTrack = {
    ...sourceTrack,
    slug,
    title: sanitizeText(options.title).slice(0, 120) || sourceTrack.title,
    subtitle: sanitizeText(options.subtitle).slice(0, 240) || sourceTrack.subtitle,
    targetLanguage: sanitizeText(options.targetLanguage).slice(0, 40) || sourceTrack.targetLanguage,
    currentLevel: 'A1',
    targetDate: DATE_PATTERN.test(options.targetDate) ? options.targetDate : sourceTrack.targetDate,
    dailyGoalMinutes: Math.min(720, Math.max(15, options.dailyGoalMinutes)),
    xp: 0,
    streakDays: 0,
    lastStudyDate: undefined,
    enabledSkills: options.enabledSkills.length ? options.enabledSkills : sourceTrack.enabledSkills,
    isPublicOverview: true,
    updatedAt: nowIso,
  };

  const items: LearningItem[] = options.copyItems
    ? sourceItems.map((item, idx) => ({
        ...item,
        id: `${slug}-u${item.unit}-${idx + 1}`,
        trackSlug: slug,
        status: 'backlog',
        masteryScore: 0,
        repetitions: 0,
        intervalDays: 0,
        easeFactor: 2.5,
        dueAt: undefined,
        ownerNotes: undefined,
        isPublic: true,
        updatedAt: nowIso,
      }))
    : [];

  return { track, items };
};

export interface MarkdownImportResult {
  document: LearningDocument;
  suggestedItems: LearningItem[];
}

/** Converts pasted Markdown/NotebookLM/Gemini notes into a private LearningDocument + optional Kanban tasks. */
export const parseImportedMarkdown = (
  rawText: string,
  options: {
    trackSlug: string;
    level: CefrLevel;
    defaultTitle?: string;
  },
): MarkdownImportResult => {
  const cleaned = sanitizeText(rawText).slice(0, 32000);
  const lines = cleaned.split('\n');
  const firstHeading = lines.find((line) => /^#{1,3}\s+/.test(line));
  const title = sanitizeText(
    (firstHeading ? firstHeading.replace(/^#{1,3}\s+/, '') : options.defaultTitle) || 'İçe Aktarılan Çalışma Notu',
  ).slice(0, 140);

  const nowIso = new Date().toISOString();
  const docSlug = `${sanitizeSlug(title).slice(0, 50) || 'not'}-${Date.now().toString(36)}`;

  const document: LearningDocument = {
    id: docSlug,
    trackSlug: options.trackSlug,
    title,
    kind: 'imported',
    level: options.level,
    content: cleaned || title,
    tags: ['imported', options.level.toLowerCase()],
    isPublic: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const headings = lines
    .filter((line) => /^#{1,3}\s+/.test(line) || /^[-*]\s+.{6,}/.test(line))
    .slice(0, 12);

  const suggestedItems: LearningItem[] = headings.map((line, idx) => {
    const label = sanitizeText(line.replace(/^#{1,3}\s+/, '').replace(/^[-*]\s+/, '')).slice(0, 120);
    return {
      id: `${options.trackSlug}-imp-${Date.now().toString(36)}-${idx + 1}`,
      trackSlug: options.trackSlug,
      level: options.level,
      unit: 1,
      order: 900 + idx,
      skill: 'grammar',
      status: 'backlog',
      title: label || `İçe Aktarılan Modül ${idx + 1}`,
      summary: `${title} notundan oluşturulan çalışma görevi.`,
      grammarTargets: [label],
      vocabTargets: [],
      estimatedMinutes: 45,
      masteryScore: 0,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      isPublic: true,
      updatedAt: nowIso,
    };
  });

  return { document, suggestedItems };
};
