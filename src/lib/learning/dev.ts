// Development only: a browser-local stand-in for Firestore and the callables.
// backend.ts imports this behind import.meta.env.DEV, so production builds drop it.
import example from '../../../docs/almanca-ornek-unite.json';
import {
  addDays,
  cardsForUnit,
  chatSummarySchema,
  checkResultSchema,
  dateKey,
  liveTokenSchema,
  publicLearningSchema,
  recordsForCheck,
  speechFeedbackSchema,
  unitSchema,
  type Check,
  type OwnerData,
  type PublicLearning,
} from '../../domain/learning';
import type { OwnerBackend } from './backend';

const KEY = 'almanca-dev-store-v3';
// Recordings live for the page only; the dev store has nowhere to keep audio.
const recordings = new Map<string, string>();

const seed = (): OwnerData => {
  const now = new Date().toISOString();
  const today = dateKey();
  const unit = unitSchema.parse(example);
  const check = (id: string, code: string, isPublic: boolean): Check => ({
    id,
    unitId: unit.id,
    code,
    prompt: code === '1·K' ? unit.writing[0]!.task : unit.exercises[0]!.prompt,
    transcript: code === '1·K'
      ? 'Hallo! Ich heiße Ahmet. Ich komme aus die Türkei. Ich wohne in Istanbul. ich bin Student. Tschüss!'
      : '1 bin · 2 bist · 3 ist · 4 sind · 5 Seid · 6 sind · 7 ist · 8 ist · 9 bist · 10 ist · 11 bin · 12 seid',
    corrections: code === '1·K'
      ? [
          { wrong: 'aus die Türkei', correct: 'aus der Türkei', category: 'edat', note: '"aus" her zaman Dativ ister: die Türkei → der Türkei.' },
          { wrong: 'ich bin Student', correct: 'Ich bin Student', category: 'yazim', note: 'Cümle büyük harfle başlar.' },
        ]
      : [{ wrong: 'Emre und Anna ist', correct: 'Emre und Anna sind', category: 'cekim', note: 'İki kişi çoğuldur: sie sind.' }],
    summary: 'Tekil çekimler doğru. Çoğul öznelerde "sind" kullanmayı tekrar et.',
    isPublic,
    createdAt: now,
  });
  const checks = [check('kdev1', '1·K', true), check('kdev2', '1·A', false)];
  const records = checks.map(recordsForCheck);
  return {
    units: [{ ...unit, startedAt: now, completedAt: null }],
    cards: [...cardsForUnit(unit, now), ...records.flatMap((record) => record.cards)],
    errors: records.flatMap((record) => record.errors),
    checks,
    days: [95, 140, 60].map((minutes, index) => {
      const date = addDays(today, index - 3);
      return { id: date, date, minutes };
    }),
    chats: [{
      id: 'sdev1',
      date: today,
      minutes: 6,
      note: 'Kafede sipariş verme diyaloğu çalışıldı.',
      summary: 'Kafede sipariş verdin. "Ich möchte" kalıbı oturdu; belirsiz artikelin Akkusativ hâlini tekrar et.',
      points: ['ein Kaffee → einen Kaffee: "möchten" Akkusativ ister, der → einen.'],
      turns: [
        { who: 'lena', text: 'Merhaba! Bugün kafede sipariş verelim. Was möchtest du trinken?' },
        { who: 'me', text: 'Ich möchte ein Kaffee, bitte.' },
        { who: 'lena', text: 'Çok iyi. Doğrusu: Ich möchte einen Kaffee. Tekrar eder misin?' },
      ],
      audio: '',
      isPublic: true,
      createdAt: now,
    }],
  };
};

const read = (): OwnerData => {
  const stored = window.localStorage.getItem(KEY);
  if (stored) return JSON.parse(stored) as OwnerData;
  const fresh = seed();
  window.localStorage.setItem(KEY, JSON.stringify(fresh));
  return fresh;
};

// Served by the dev-only middleware in vite.config.ts, which runs the real Functions code.
const post = async (path: string, body: unknown) => {
  const response = await fetch(`/__dev/learning/${path}`, { method: 'POST', body: JSON.stringify(body) });
  const data = await response.json() as { error?: string };
  if (!response.ok) throw new Error(data.error || 'İstek tamamlanamadı.');
  return data;
};

export const loadPublic = async (): Promise<PublicLearning> => publicLearningSchema.parse(await post('public', read()));

export const createOwnerBackend = async (): Promise<OwnerBackend> => ({
  load: async () => ({ ...read(), cards: read().cards.filter((card) => card.dueAt <= new Date().toISOString()) }),
  save: async (kind, docs) => {
    const store = read();
    const merged = new Map<string, { id: string }>(store[kind].map((item) => [item.id, item]));
    docs.forEach((item) => merged.set(item.id, item));
    window.localStorage.setItem(KEY, JSON.stringify({ ...store, [kind]: [...merged.values()] }));
  },
  checkPhotos: async (input) => checkResultSchema.parse(await post('check', input)),
  speechFeedback: async (input) => speechFeedbackSchema.parse(await post('speech', { action: 'feedback', ...input })),
  synthesize: async (text) => String((await post('speech', { action: 'tts', text }) as { audioBase64?: string }).audioBase64),
  liveToken: async (mode) => liveTokenSchema.parse(await post('speech', { action: 'liveToken', mode })),
  chatSummary: async (input) => chatSummarySchema.parse(await post('speech', { action: 'chatSummary', ...input })),
  saveRecording: async (id, audio) => {
    recordings.set(id, URL.createObjectURL(audio));
    return id;
  },
  recordingUrl: async (stored) => {
    const url = recordings.get(stored);
    if (!url) throw new Error('Yerel kayıt sayfa yenilenince silinir.');
    return url;
  },
});
