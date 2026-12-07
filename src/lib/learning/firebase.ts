import type { Functions } from 'firebase/functions';
import {
  checkResultSchema,
  publicLearningSchema,
  speechFeedbackSchema,
  type Kind,
  type OwnerData,
  type PublicLearning,
} from '../../domain/learning';
import type { OwnerBackend } from './backend';

const ROOT = 'learning/almanca';

const call = async (functions: Functions, name: string, data: unknown, timeout = 70_000) => {
  const { httpsCallable } = await import('firebase/functions');
  const result = await httpsCallable<unknown, unknown>(functions, name, { limitedUseAppCheckTokens: true, timeout })(data);
  return result.data;
};

export const loadPublic = async (): Promise<PublicLearning | null> => {
  const { getPublicFirebaseServices } = await import('../firebase/publicClient');
  const services = getPublicFirebaseServices();
  if (!services) return null;
  return publicLearningSchema.parse(await call(services.functions, 'getPublicLearningTrack', {}));
};

/** Owner data plane. Firestore rules and the callables both require the verified owner session. */
export const createOwnerBackend = async (): Promise<OwnerBackend> => {
  const [{ requireFirebaseServices }, firestore] = await Promise.all([
    import('../firebase/client'),
    import('firebase/firestore'),
  ]);
  const { db, functions } = requireFirebaseServices();
  const { collection, doc, getDocs, query, where, writeBatch } = firestore;
  const rows = async <T,>(kind: Kind, dueOnly = false) => {
    const source = collection(db, ROOT, kind);
    // Only cards that are due are read; the full deck grows to a few thousand.
    const snapshot = await getDocs(dueOnly ? query(source, where('dueAt', '<=', new Date().toISOString())) : source);
    return snapshot.docs.map((item) => item.data() as T);
  };

  return {
    load: async (): Promise<OwnerData> => {
      const [units, cards, errors, checks, days] = await Promise.all([
        rows<OwnerData['units'][number]>('units'),
        rows<OwnerData['cards'][number]>('cards', true),
        rows<OwnerData['errors'][number]>('errors'),
        rows<OwnerData['checks'][number]>('checks'),
        rows<OwnerData['days'][number]>('days'),
      ]);
      return { units, cards, errors, checks, days };
    },
    save: async (kind, docs) => {
      // Firestore batches hold at most 500 writes.
      for (let start = 0; start < docs.length; start += 400) {
        const batch = writeBatch(db);
        docs.slice(start, start + 400).forEach((item) => batch.set(doc(db, ROOT, kind, item.id), item));
        await batch.commit();
      }
    },
    checkPhotos: async (input) => checkResultSchema.parse(await call(functions, 'learningCheckPhotos', input, 190_000)),
    speechFeedback: async (input) => (
      speechFeedbackSchema.parse(await call(functions, 'learningSpeech', { action: 'feedback', ...input }, 130_000))
    ),
    synthesize: async (text) => {
      const data = await call(functions, 'learningSpeech', { action: 'tts', text }, 130_000) as { audioBase64?: unknown };
      if (typeof data.audioBase64 !== 'string') throw new Error('Ses üretilemedi.');
      return data.audioBase64;
    },
  };
};
