import { ValidationError } from './validation.js';

export const LEARNING_TEXT_ACTIONS = new Set([
  'teach-lesson',
  'generate-reading',
  'grade-reading',
  'generate-writing-prompt',
  'evaluate-writing',
  'generate-listening',
  'lookup-word',
  'tutor-chat',
  'generate-exam-drill',
]);

export const LEARNING_SPEECH_ACTIONS = new Set([
  'evaluate-speech',
  'tts',
]);

export const AI_PROVIDERS = new Set(['gemini', 'claude']);
export const CEFR_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1']);
export const EXPLANATION_STYLES = new Set(['detailed-tr', 'gradual-de', 'immersion-de']);

export const GEMINI_TEXT_MODELS = new Set([
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
]);

export const CLAUDE_TEXT_MODELS = new Set([
  'claude-sonnet-5-5',
  'claude-haiku-5-5',
  'claude-opus-5-5',
  'claude-sonnet-4-6',
]);

export const GEMINI_TTS_MODELS = new Set([
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
]);

export const TTS_VOICE_NAMES = new Set(['Kore', 'Puck', 'Aoede', 'Charon', 'Fenrir']);

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const MAX_AUDIO_BASE64_CHARS = 4_500_000; // ~3.2 MB WAV ceiling

const assertObject = (value, field) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${field} must be an object.`, field);
  }
};

const cleanText = (value, { field, min = 0, max = 4000, required = true }) => {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ValidationError(`${field} is required.`, field);
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} must be a string.`, field);
  }
  const normalized = value.replace(/\r\n?/gu, '\n').normalize('NFKC').trim();
  if (CONTROL_CHARS.test(normalized)) {
    throw new ValidationError(`${field} contains unsupported control characters.`, field);
  }
  if (normalized.length < min || normalized.length > max) {
    throw new ValidationError(`${field} must be between ${min} and ${max} characters.`, field);
  }
  return normalized;
};

const validateSlugField = (value, field) => {
  const cleaned = cleanText(value, { field, min: 2, max: 80, required: true });
  if (!SLUG_PATTERN.test(cleaned)) {
    throw new ValidationError(`${field} must be a URL-safe slug.`, field);
  }
  return cleaned;
};

const validateEnum = (value, allowed, field, fallback) => {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback;
    throw new ValidationError(`${field} is required.`, field);
  }
  if (typeof value !== 'string' || !allowed.has(value)) {
    throw new ValidationError(`${field} has an unsupported value.`, field);
  }
  return value;
};

const validateHistory = (history) => {
  if (history === undefined || history === null) return [];
  if (!Array.isArray(history)) {
    throw new ValidationError('history must be an array.', 'history');
  }
  if (history.length > 20) {
    throw new ValidationError('history supports at most 20 recent turns.', 'history');
  }
  return history.map((turn, idx) => {
    assertObject(turn, `history[${idx}]`);
    const role = validateEnum(turn.role, new Set(['user', 'assistant']), `history[${idx}].role`);
    const text = cleanText(turn.text, { field: `history[${idx}].text`, min: 1, max: 4000 });
    return { role, text };
  });
};

const validateStringArray = (value, field, maxItems = 12, maxLen = 160) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new ValidationError(`${field} must be an array.`, field);
  }
  if (value.length > maxItems) {
    throw new ValidationError(`${field} supports at most ${maxItems} items.`, field);
  }
  return value.map((entry, idx) =>
    cleanText(entry, { field: `${field}[${idx}]`, min: 1, max: maxLen }),
  );
};

export const validatePublicLearningLookup = (data) => {
  assertObject(data, 'request');
  return {
    slug: validateSlugField(data.slug, 'slug'),
  };
};

export const validateLearningAiTask = (data) => {
  assertObject(data, 'request');
  const action = validateEnum(data.action, LEARNING_TEXT_ACTIONS, 'action');
  const provider = validateEnum(data.provider, AI_PROVIDERS, 'provider', 'gemini');
  const level = validateEnum(data.level, CEFR_LEVELS, 'level', 'A1');
  const explanationStyle = validateEnum(
    data.explanationStyle,
    EXPLANATION_STYLES,
    'explanationStyle',
    'detailed-tr',
  );

  const defaultModel = provider === 'claude' ? 'claude-sonnet-5-5' : 'gemini-4-neon';
  const allowedModels = provider === 'claude' ? CLAUDE_TEXT_MODELS : GEMINI_TEXT_MODELS;
  const model = validateEnum(data.model, allowedModels, 'model', defaultModel);

  return {
    action,
    provider,
    model,
    level,
    explanationStyle,
    targetLanguage: cleanText(data.targetLanguage, {
      field: 'targetLanguage',
      min: 2,
      max: 40,
      required: false,
    }) || 'Deutsch (Almanca)',
    topicTitle: cleanText(data.topicTitle, {
      field: 'topicTitle',
      min: 2,
      max: 200,
      required: false,
    }),
    grammarTargets: validateStringArray(data.grammarTargets, 'grammarTargets'),
    vocabTargets: validateStringArray(data.vocabTargets, 'vocabTargets', 16, 120),
    promptText: cleanText(data.promptText, {
      field: 'promptText',
      min: 1,
      max: 4000,
      required: false,
    }),
    userText: cleanText(data.userText, {
      field: 'userText',
      min: 1,
      max: 16000,
      required: false,
    }),
    passageText: cleanText(data.passageText, {
      field: 'passageText',
      min: 1,
      max: 16000,
      required: false,
    }),
    word: cleanText(data.word, {
      field: 'word',
      min: 1,
      max: 100,
      required: false,
    }),
    history: validateHistory(data.history),
  };
};

export const validateLearningAiSpeech = (data) => {
  assertObject(data, 'request');
  const action = validateEnum(data.action, LEARNING_SPEECH_ACTIONS, 'action');
  const level = validateEnum(data.level, CEFR_LEVELS, 'level', 'A1');
  const explanationStyle = validateEnum(
    data.explanationStyle,
    EXPLANATION_STYLES,
    'explanationStyle',
    'detailed-tr',
  );

  if (action === 'tts') {
    const text = cleanText(data.text, { field: 'text', min: 1, max: 3500 });
    const ttsModel = validateEnum(data.ttsModel, GEMINI_TTS_MODELS, 'ttsModel', 'gemini-3.8-flash-tts');
    const voiceName = validateEnum(data.voiceName, TTS_VOICE_NAMES, 'voiceName', 'Kore');
    return { action, level, explanationStyle, text, ttsModel, voiceName };
  }

  const provider = validateEnum(data.provider, AI_PROVIDERS, 'provider', 'gemini');
  const hybridClaudeCoaching = Boolean(data.hybridClaudeCoaching);
  const geminiModel = validateEnum(data.geminiModel, GEMINI_TEXT_MODELS, 'geminiModel', 'gemini-4-neon');
  const claudeModel = validateEnum(data.claudeModel, CLAUDE_TEXT_MODELS, 'claudeModel', 'claude-sonnet-5-5');
  const expectedPhrase = cleanText(data.expectedPhrase, {
    field: 'expectedPhrase',
    min: 1,
    max: 1000,
    required: false,
  });
  const scenarioPrompt = cleanText(data.scenarioPrompt, {
    field: 'scenarioPrompt',
    min: 1,
    max: 1500,
    required: false,
  });
  const transcriptText = cleanText(data.transcriptText, {
    field: 'transcriptText',
    min: 1,
    max: 4000,
    required: false,
  });

  let audioBase64;
  let audioMimeType;
  if (data.audioBase64 !== undefined && data.audioBase64 !== null && data.audioBase64 !== '') {
    if (typeof data.audioBase64 !== 'string' || data.audioBase64.length > MAX_AUDIO_BASE64_CHARS) {
      throw new ValidationError('audioBase64 exceeds the allowed payload limit.', 'audioBase64');
    }
    if (!/^[A-Za-z0-9+/=]+$/u.test(data.audioBase64)) {
      throw new ValidationError('audioBase64 must be valid base64 data.', 'audioBase64');
    }
    audioBase64 = data.audioBase64;
    audioMimeType = validateEnum(
      data.audioMimeType,
      new Set(['audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/ogg', 'audio/webm']),
      'audioMimeType',
      'audio/wav',
    );
  }

  if (!audioBase64 && !transcriptText) {
    throw new ValidationError('Either audioBase64 or transcriptText is required.', 'audioBase64');
  }

  return {
    action,
    level,
    explanationStyle,
    provider,
    hybridClaudeCoaching,
    geminiModel,
    claudeModel,
    expectedPhrase,
    scenarioPrompt,
    transcriptText,
    audioBase64,
    audioMimeType,
    history: validateHistory(data.history),
  };
};

/**
 * Projects a learning track and its related records for unauthenticated public visitors.
 * Strictly drops private ownerNotes, and NEVER exposes documents/conversations where isPublic !== true
 * (including hiding their counts).
 */
export const projectPublicLearningTrack = ({
  track,
  items = [],
  documents = [],
  conversations = [],
  sessions = [],
  vocabCards = [],
  nowMs = Date.now(),
}) => {
  if (!track || track.isPublicOverview === false) return null;

  const today = new Date(nowMs).toISOString().slice(0, 10);
  let totalMinutes = 0;
  let todayMinutes = 0;
  for (const session of sessions) {
    const mins = Number.isFinite(session.minutes) ? session.minutes : 0;
    totalMinutes += mins;
    if (session.date === today) todayMinutes += mins;
  }

  const dueVocabCount = vocabCards.filter(
    (card) => typeof card.dueAt === 'string' && Date.parse(card.dueAt) <= nowMs,
  ).length;

  const publicItems = items
    .filter((item) => item && item.isPublic !== false)
    .map((item) => ({
      id: item.id,
      trackSlug: item.trackSlug,
      level: item.level,
      unit: item.unit,
      order: item.order,
      skill: item.skill,
      status: item.status,
      title: item.title,
      summary: item.summary,
      grammarTargets: Array.isArray(item.grammarTargets) ? item.grammarTargets : [],
      vocabTargets: Array.isArray(item.vocabTargets) ? item.vocabTargets : [],
      ...(item.turkishTrapNote ? { turkishTrapNote: item.turkishTrapNote } : {}),
      ...(item.goetheTaskFormat ? { goetheTaskFormat: item.goetheTaskFormat } : {}),
      estimatedMinutes: item.estimatedMinutes,
      masteryScore: item.masteryScore,
      ...(item.dueAt ? { dueAt: item.dueAt } : {}),
      repetitions: item.repetitions ?? 0,
      intervalDays: item.intervalDays ?? 0,
      easeFactor: item.easeFactor ?? 2.5,
      isPublic: true,
      ...(item.updatedAt ? { updatedAt: item.updatedAt } : {}),
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const publicDocuments = documents
    .filter((doc) => doc && doc.isPublic === true)
    .map((doc) => ({
      id: doc.id,
      trackSlug: doc.trackSlug,
      title: doc.title,
      kind: doc.kind,
      level: doc.level,
      ...(doc.itemId ? { itemId: doc.itemId } : {}),
      ...(doc.prompt ? { prompt: doc.prompt } : {}),
      content: doc.content,
      ...(doc.aiFeedback ? { aiFeedback: doc.aiFeedback } : {}),
      ...(typeof doc.score === 'number' ? { score: doc.score } : {}),
      ...(doc.providerUsed ? { providerUsed: doc.providerUsed } : {}),
      tags: Array.isArray(doc.tags) ? doc.tags : [],
      isPublic: true,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    }));

  const publicConversations = conversations
    .filter((conv) => conv && conv.isPublic === true)
    .map((conv) => ({
      id: conv.id,
      trackSlug: conv.trackSlug,
      title: conv.title,
      mode: conv.mode,
      level: conv.level,
      ...(conv.itemId ? { itemId: conv.itemId } : {}),
      providerUsed: conv.providerUsed,
      turns: Array.isArray(conv.turns) ? conv.turns : [],
      ...(conv.summaryFeedback ? { summaryFeedback: conv.summaryFeedback } : {}),
      ...(typeof conv.averageScore === 'number' ? { averageScore: conv.averageScore } : {}),
      isPublic: true,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
    }));

  return {
    track: {
      schemaVersion: track.schemaVersion,
      slug: track.slug,
      title: track.title,
      subtitle: track.subtitle,
      targetLanguage: track.targetLanguage,
      nativeLanguage: track.nativeLanguage,
      currentLevel: track.currentLevel,
      targetLevel: track.targetLevel,
      targetDate: track.targetDate,
      dailyGoalMinutes: track.dailyGoalMinutes,
      explanationStyle: track.explanationStyle,
      xp: track.xp ?? 0,
      streakDays: track.streakDays ?? 0,
      ...(track.lastStudyDate ? { lastStudyDate: track.lastStudyDate } : {}),
      enabledSkills: Array.isArray(track.enabledSkills) ? track.enabledSkills : [],
      dailyBlocks: Array.isArray(track.dailyBlocks) ? track.dailyBlocks : [],
      isPublicOverview: true,
      ...(track.updatedAt ? { updatedAt: track.updatedAt } : {}),
    },
    items: publicItems,
    documents: publicDocuments,
    conversations: publicConversations,
    stats: {
      totalMinutes,
      todayMinutes,
      vocabCount: vocabCards.length,
      dueVocabCount,
      sessionCount: sessions.length,
    },
  };
};
