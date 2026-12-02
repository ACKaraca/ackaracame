import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  learningConversationSchema,
  learningDocumentSchema,
  learningItemSchema,
  learningStudySessionSchema,
  learningTrackSchema,
  learningVocabCardSchema,
  type AiProvider,
  type AiProviderStatus,
  type AiSpeechAssessment,
  type CefrLevel,
  type ExplanationStyle,
  type LearningConversation,
  type LearningDocument,
  type LearningItem,
  type LearningStudySession,
  type LearningTrack,
  type LearningVocabCard,
  type PublicLearningTrackProjection,
} from '../../domain/learning';
import {
  DEFAULT_GERMAN_ITEMS,
  DEFAULT_GERMAN_TRACK,
  DEFAULT_GERMAN_VOCAB_STARTER,
} from '../../data/germanCurriculum';
import { getFirebaseServices, requireFirebaseServices } from './client';
import { getPublicFirebaseServices, requirePublicFirebaseServices } from './publicClient';

const stripUndefined = <T extends Record<string, unknown>>(obj: T): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) result[key] = value;
  }
  return result;
};

export interface OwnerLearningBundle {
  track: LearningTrack;
  tracks: LearningTrack[];
  items: LearningItem[];
  documents: LearningDocument[];
  conversations: LearningConversation[];
  vocabCards: LearningVocabCard[];
  sessions: LearningStudySession[];
  seededFromDefault: boolean;
}

interface PublicLearningResponse {
  ok: true;
  projection: PublicLearningTrackProjection | null;
}

export const fetchPublicLearningTrack = async (
  slug: string,
): Promise<PublicLearningTrackProjection | null> => {
  const services = getPublicFirebaseServices();
  if (!services) return null;

  const callable = httpsCallable<{ slug: string }, PublicLearningResponse>(
    services.functions,
    'getPublicLearningTrack',
    { limitedUseAppCheckTokens: true },
  );
  const response = await callable({ slug });
  if (!response.data?.ok) return null;
  return response.data.projection ?? null;
};

export const loadOwnerLearningBundle = async (slug: string): Promise<OwnerLearningBundle> => {
  const { db } = requireFirebaseServices();

  const [tracksSnap, trackSnap, itemsSnap, docsSnap, convsSnap, vocabSnap, sessionsSnap] =
    await Promise.all([
      getDocs(collection(db, 'learningTracks')),
      getDoc(doc(db, 'learningTracks', slug)),
      getDocs(query(collection(db, 'learningItems'), where('trackSlug', '==', slug))),
      getDocs(query(collection(db, 'learningDocuments'), where('trackSlug', '==', slug))),
      getDocs(query(collection(db, 'learningConversations'), where('trackSlug', '==', slug))),
      getDocs(query(collection(db, 'learningVocab'), where('trackSlug', '==', slug))),
      getDocs(query(collection(db, 'learningSessions'), where('trackSlug', '==', slug))),
    ]);

  const tracks = tracksSnap.docs
    .map((snapshot) => learningTrackSchema.safeParse(snapshot.data()))
    .filter((parsed): parsed is { success: true; data: LearningTrack } => parsed.success)
    .map((parsed) => parsed.data);

  if (!trackSnap.exists()) {
    const starterTrack =
      slug === DEFAULT_GERMAN_TRACK.slug
        ? DEFAULT_GERMAN_TRACK
        : {
            ...DEFAULT_GERMAN_TRACK,
            slug,
            title: slug.replace(/-/g, ' '),
            xp: 0,
            streakDays: 0,
          };
    const starterItems = slug === DEFAULT_GERMAN_TRACK.slug ? DEFAULT_GERMAN_ITEMS : [];
    const starterVocab = slug === DEFAULT_GERMAN_TRACK.slug ? DEFAULT_GERMAN_VOCAB_STARTER : [];

    return {
      track: starterTrack,
      tracks: tracks.length ? tracks : [starterTrack],
      items: starterItems,
      documents: [],
      conversations: [],
      vocabCards: starterVocab,
      sessions: [],
      seededFromDefault: true,
    };
  }

  const parsedTrack = learningTrackSchema.parse(trackSnap.data());

  const items = itemsSnap.docs
    .map((snapshot) => learningItemSchema.safeParse(snapshot.data()))
    .filter((parsed): parsed is { success: true; data: LearningItem } => parsed.success)
    .map((parsed) => parsed.data)
    .sort((a, b) => a.order - b.order);

  const documents = docsSnap.docs
    .map((snapshot) => learningDocumentSchema.safeParse(snapshot.data()))
    .filter((parsed): parsed is { success: true; data: LearningDocument } => parsed.success)
    .map((parsed) => parsed.data)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const conversations = convsSnap.docs
    .map((snapshot) => learningConversationSchema.safeParse(snapshot.data()))
    .filter((parsed): parsed is { success: true; data: LearningConversation } => parsed.success)
    .map((parsed) => parsed.data)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const vocabCards = vocabSnap.docs
    .map((snapshot) => learningVocabCardSchema.safeParse(snapshot.data()))
    .filter((parsed): parsed is { success: true; data: LearningVocabCard } => parsed.success)
    .map((parsed) => parsed.data);

  const sessions = sessionsSnap.docs
    .map((snapshot) => learningStudySessionSchema.safeParse(snapshot.data()))
    .filter((parsed): parsed is { success: true; data: LearningStudySession } => parsed.success)
    .map((parsed) => parsed.data)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    track: parsedTrack,
    tracks: tracks.length ? tracks : [parsedTrack],
    items,
    documents,
    conversations,
    vocabCards,
    sessions,
    seededFromDefault: false,
  };
};

export const seedTrackBundleToFirestore = async (
  track: LearningTrack,
  items: readonly LearningItem[],
  vocabCards: readonly LearningVocabCard[],
): Promise<void> => {
  const { db } = requireFirebaseServices();
  const batch = writeBatch(db);
  const parsedTrack = learningTrackSchema.parse({ ...track, updatedAt: new Date().toISOString() });
  batch.set(doc(db, 'learningTracks', parsedTrack.slug), stripUndefined(parsedTrack));

  for (const item of items) {
    const parsedItem = learningItemSchema.parse(item);
    batch.set(doc(db, 'learningItems', parsedItem.id), stripUndefined(parsedItem));
  }
  for (const card of vocabCards) {
    const parsedCard = learningVocabCardSchema.parse(card);
    batch.set(doc(db, 'learningVocab', parsedCard.id), stripUndefined(parsedCard));
  }
  await batch.commit();
};

export const saveLearningTrack = async (track: LearningTrack): Promise<LearningTrack> => {
  const { db } = requireFirebaseServices();
  const next = learningTrackSchema.parse({ ...track, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, 'learningTracks', next.slug), stripUndefined(next));
  return next;
};

export const saveLearningItem = async (item: LearningItem): Promise<LearningItem> => {
  const { db } = requireFirebaseServices();
  const next = learningItemSchema.parse({ ...item, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, 'learningItems', next.id), stripUndefined(next));
  return next;
};

export const deleteLearningItem = async (itemId: string): Promise<void> => {
  const { db } = requireFirebaseServices();
  await deleteDoc(doc(db, 'learningItems', itemId));
};

export const saveLearningDocument = async (
  documentData: LearningDocument,
): Promise<LearningDocument> => {
  const { db } = requireFirebaseServices();
  const next = learningDocumentSchema.parse({
    ...documentData,
    updatedAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'learningDocuments', next.id), stripUndefined(next));
  return next;
};

export const deleteLearningDocument = async (docId: string): Promise<void> => {
  const { db } = requireFirebaseServices();
  await deleteDoc(doc(db, 'learningDocuments', docId));
};

export const saveLearningConversation = async (
  conversation: LearningConversation,
): Promise<LearningConversation> => {
  const { db } = requireFirebaseServices();
  const next = learningConversationSchema.parse({
    ...conversation,
    updatedAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'learningConversations', next.id), stripUndefined(next));
  return next;
};

export const deleteLearningConversation = async (convId: string): Promise<void> => {
  const { db } = requireFirebaseServices();
  await deleteDoc(doc(db, 'learningConversations', convId));
};

export const saveLearningVocabCard = async (
  card: LearningVocabCard,
): Promise<LearningVocabCard> => {
  const { db } = requireFirebaseServices();
  const next = learningVocabCardSchema.parse(card);
  await setDoc(doc(db, 'learningVocab', next.id), stripUndefined(next));
  return next;
};

export const saveLearningStudySession = async (
  session: LearningStudySession,
): Promise<LearningStudySession> => {
  const { db } = requireFirebaseServices();
  const next = learningStudySessionSchema.parse(session);
  await setDoc(doc(db, 'learningSessions', next.id), stripUndefined(next));
  return next;
};

export interface LearningAiTaskRequest {
  action:
    | 'teach-lesson'
    | 'generate-reading'
    | 'grade-reading'
    | 'generate-writing-prompt'
    | 'evaluate-writing'
    | 'generate-listening'
    | 'lookup-word'
    | 'tutor-chat'
    | 'generate-exam-drill';
  provider: AiProvider;
  model?: string;
  level: CefrLevel;
  explanationStyle: ExplanationStyle;
  targetLanguage?: string;
  topicTitle?: string;
  grammarTargets?: string[];
  vocabTargets?: string[];
  promptText?: string;
  userText?: string;
  passageText?: string;
  word?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export interface LearningAiTaskResponse<T = Record<string, unknown>> {
  ok: true;
  providerUsed: AiProvider;
  modelUsed: string;
  result: T;
}

export const fetchLearningAiStatus = async (): Promise<AiProviderStatus | null> => {
  const services = getFirebaseServices();
  if (!services) return null;
  const callable = httpsCallable<Record<string, never>, AiProviderStatus & { ok: boolean }>(
    services.functions,
    'learningAiStatus',
    { limitedUseAppCheckTokens: true },
  );
  const res = await callable({});
  if (!res.data?.ok) return null;
  return {
    geminiConfigured: Boolean(res.data.geminiConfigured),
    claudeConfigured: Boolean(res.data.claudeConfigured),
    geminiTextModels: res.data.geminiTextModels ?? [],
    claudeTextModels: res.data.claudeTextModels ?? [],
    geminiTtsModels: res.data.geminiTtsModels ?? [],
  };
};

export const invokeLearningAiTask = async <T = Record<string, unknown>>(
  payload: LearningAiTaskRequest,
): Promise<LearningAiTaskResponse<T>> => {
  const { functions } = requirePublicFirebaseServices();
  const callable = httpsCallable<LearningAiTaskRequest, LearningAiTaskResponse<T>>(
    functions,
    'learningAiTask',
    { limitedUseAppCheckTokens: true },
  );
  const response = await callable(payload);
  if (!response.data?.ok) throw new Error('AI yanıtı alınamadı.');
  return response.data;
};

export interface LearningSpeechEvalRequest {
  action: 'evaluate-speech';
  level: CefrLevel;
  explanationStyle: ExplanationStyle;
  provider: AiProvider;
  hybridClaudeCoaching: boolean;
  geminiModel?: string;
  claudeModel?: string;
  expectedPhrase?: string;
  scenarioPrompt?: string;
  transcriptText?: string;
  audioBase64?: string;
  audioMimeType?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export const invokeLearningSpeechEval = async (
  payload: LearningSpeechEvalRequest,
): Promise<AiSpeechAssessment> => {
  const { functions } = requirePublicFirebaseServices();
  const callable = httpsCallable<
    LearningSpeechEvalRequest,
    { ok: true; evaluation: AiSpeechAssessment }
  >(functions, 'learningAiSpeech', { limitedUseAppCheckTokens: true });
  const response = await callable(payload);
  if (!response.data?.ok || !response.data.evaluation) {
    throw new Error('Konuşma değerlendirmesi alınamadı.');
  }
  return response.data.evaluation;
};

export interface LearningTtsRequest {
  action: 'tts';
  level: CefrLevel;
  explanationStyle: ExplanationStyle;
  text: string;
  ttsModel?: string;
  voiceName?: 'Kore' | 'Puck' | 'Aoede' | 'Charon' | 'Fenrir';
}

export const invokeLearningTts = async (
  payload: LearningTtsRequest,
): Promise<{ audioBase64: string; mimeType: string; modelUsed: string }> => {
  const { functions } = requirePublicFirebaseServices();
  const callable = httpsCallable<
    LearningTtsRequest,
    { ok: true; audioBase64: string; mimeType: string; modelUsed: string }
  >(functions, 'learningAiSpeech', { limitedUseAppCheckTokens: true });
  const response = await callable(payload);
  if (!response.data?.ok || !response.data.audioBase64) {
    throw new Error('Ses üretimi tamamlanamadı.');
  }
  return {
    audioBase64: response.data.audioBase64,
    mimeType: response.data.mimeType || 'audio/wav',
    modelUsed: response.data.modelUsed || 'gemini-3.8-flash-tts',
  };
};
