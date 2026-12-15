import { z } from 'zod';

/** Last day the university accepts the language certificate. */
export const DEADLINE = '2027-04-30';

/** One unit a day, six a week; every seventh day of a volume is a review day. */
export const VOLUMES = [
  { volume: 1, level: 'A1–A2', start: '2026-12-08', days: 21 },
  { volume: 2, level: 'B1', start: '2026-12-29', days: 21 },
  { volume: 3, level: 'B2', start: '2027-01-19', days: 28 },
  { volume: 4, level: 'C1', start: '2027-02-16', days: 28 },
] as const;

export const unitsInVolume = (days: number) => days - Math.floor(days / 7);
const unitNumberForDay = (day: number) => day - Math.floor(day / 7);

export const ERROR_CATEGORIES = ['artikel', 'hal', 'fiil-yeri', 'cekim', 'edat', 'yazim', 'kelime', 'diger'] as const;
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ErrorCategory, string> = {
  artikel: 'Artikel',
  hal: 'Hal',
  'fiil-yeri': 'Fiil yeri',
  cekim: 'Çekim',
  edat: 'Edat',
  yazim: 'Yazım',
  kelime: 'Kelime',
  diger: 'Diğer',
};

const line = (max: number) => z.string().trim().min(1).max(max);

/** The file the book ships for each unit. Documented in docs/almanca-unite-semasi.md. */
export const unitSchema = z.object({
  id: z.string().regex(/^c[1-4]-u\d{2}$/),
  volume: z.number().int().min(1).max(4),
  day: z.number().int().min(1).max(28),
  title: line(120),
  words: z.array(z.object({
    de: line(80),
    article: z.enum(['der', 'die', 'das']).nullable().default(null),
    plural: z.string().trim().max(80).default(''),
    ipa: z.string().trim().max(80).default(''),
    tr: line(160),
    example: z.string().trim().max(300).default(''),
  }).strict()).max(100).default([]),
  exercises: z.array(z.object({ code: line(20), prompt: line(4000), answer: line(8000) }).strict()).max(40).default([]),
  audio: z.array(z.object({
    code: line(20),
    title: line(120),
    lines: z.array(line(600)).min(1).max(60),
    dictation: z.boolean().default(false),
  }).strict()).max(12).default([]),
  speaking: z.array(z.object({ task: line(1500) }).strict()).max(10).default([]),
  writing: z.array(z.object({ code: line(20), task: line(4000) }).strict()).max(10).default([]),
}).strict().superRefine((unit, context) => {
  const plan = VOLUMES[unit.volume - 1];
  if (!plan) return;
  const fail = (path: string, message: string) => context.addIssue({ code: 'custom', path: [path], message });
  if (!unit.id.startsWith(`c${unit.volume}-`)) fail('id', `id "c${unit.volume}-" ile başlamalı (volume ${unit.volume}).`);
  if (unit.day > plan.days) fail('day', `Cilt ${unit.volume} ${plan.days} gün sürer.`);
  else if (unit.day % 7 === 0) fail('day', 'Her 7. gün tekrar günüdür; ünite olamaz.');
  else if (Number(unit.id.slice(4)) !== unitNumberForDay(unit.day)) {
    fail('id', `${unit.day}. günün ünitesi u${String(unitNumberForDay(unit.day)).padStart(2, '0')} olmalı.`);
  }
  const codes = [...unit.exercises, ...unit.writing].map((item) => item.code);
  if (new Set(codes).size !== codes.length) fail('exercises', 'Alıştırma ve yazma kodları ünite içinde benzersiz olmalı.');
  if (new Set(unit.audio.map((item) => item.code)).size !== unit.audio.length) fail('audio', 'Ses kodları ünite içinde benzersiz olmalı.');
});

export type Unit = z.output<typeof unitSchema>;
export interface StoredUnit extends Unit { startedAt: string | null; completedAt: string | null }

export interface Card {
  id: string;
  unitId: string;
  kind: 'word' | 'error';
  /** Shown first: the Turkish meaning, or the sentence as it was written wrong. */
  front: string;
  back: string;
  meta: string;
  example: string;
  reps: number;
  intervalDays: number;
  ease: number;
  dueAt: string;
}

export interface Correction { wrong: string; correct: string; category: ErrorCategory; note: string }
export interface ErrorEntry extends Correction { id: string; unitId: string; code: string; createdAt: string }
export interface Check {
  id: string;
  unitId: string;
  code: string;
  prompt: string;
  transcript: string;
  corrections: Correction[];
  summary: string;
  isPublic: boolean;
  createdAt: string;
}
export interface StudyDay { id: string; date: string; minutes: number }

/** Hold-to-talk, or an open microphone where the provider detects the end of a turn. */
export type ChatMode = 'push' | 'open';
export interface ChatTurn { who: 'me' | 'lena'; text: string }
/** One spoken conversation. Visitors get date, minutes and note only, and only while isPublic. */
export interface Chat {
  id: string;
  date: string;
  minutes: number;
  /** One or two sentences for visitors. */
  note: string;
  /** For the owner: what was covered and what to repeat. */
  summary: string;
  points: string[];
  turns: ChatTurn[];
  /** Storage path of the recording, or '' when the browser could not record. */
  audio: string;
  isPublic: boolean;
  createdAt: string;
}

export interface OwnerData {
  units: StoredUnit[];
  cards: Card[];
  errors: ErrorEntry[];
  checks: Check[];
  days: StudyDay[];
  chats: Chat[];
}
export type Kind = keyof OwnerData;

const correctionSchema = z.object({
  wrong: z.string(),
  correct: z.string(),
  category: z.enum(ERROR_CATEGORIES).catch('diger'),
  note: z.string(),
});

export const checkResultSchema = z.object({
  transcript: z.string(),
  corrections: z.array(correctionSchema),
  summary: z.string(),
});
export type CheckResult = z.output<typeof checkResultSchema>;

export const speechFeedbackSchema = z.object({ transcript: z.string(), notes: z.array(z.string()), improved: z.string() });
export type SpeechFeedback = z.output<typeof speechFeedbackSchema>;

export const liveTokenSchema = z.object({ token: z.string().min(1), model: z.string().min(1), maxMinutes: z.number().int().min(1).max(60) });
export type LiveToken = z.output<typeof liveTokenSchema>;

export const chatSummarySchema = z.object({ note: z.string(), summary: z.string(), points: z.array(z.string()) });
export type ChatSummary = z.output<typeof chatSummarySchema>;

/** Speech recognition delivers a turn in fragments; consecutive fragments of one speaker are one turn. */
export const appendTurn = (turns: readonly ChatTurn[], who: ChatTurn['who'], fragment: string): ChatTurn[] => {
  if (!fragment) return [...turns];
  const last = turns.at(-1);
  return last?.who === who
    ? [...turns.slice(0, -1), { who, text: last.text + fragment }]
    : [...turns, { who, text: fragment.trimStart() }];
};

/** What visitors get. Mirrors projectPublicLearning in functions/learning-validation.js. */
export const publicLearningSchema = z.object({
  units: z.array(z.object({ id: z.string(), done: z.boolean() })),
  days: z.array(z.object({ date: z.string(), minutes: z.number() })),
  writings: z.array(z.object({
    id: z.string(),
    unitId: z.string(),
    prompt: z.string(),
    transcript: z.string(),
    corrections: z.array(correctionSchema),
    createdAt: z.string(),
  })),
  // Absent from a Functions release older than the page.
  chats: z.array(z.object({ date: z.string(), minutes: z.number(), note: z.string() })).default([]),
});
export type PublicLearning = z.output<typeof publicLearningSchema>;

const DAY_MS = 24 * 60 * 60 * 1000;
const newCard = { reps: 0, intervalDays: 0, ease: 2.5 };

export const cardsForUnit = (unit: Unit, now: string): Card[] => unit.words.map((word, index) => ({
  id: `${unit.id}-w${String(index + 1).padStart(2, '0')}`,
  unitId: unit.id,
  kind: 'word',
  front: word.tr,
  back: word.article ? `${word.article} ${word.de}` : word.de,
  meta: [word.plural && `çoğul: ${word.plural}`, word.ipa].filter(Boolean).join('  '),
  example: word.example,
  ...newCard,
  dueAt: now,
}));

/** A photo check becomes notebook entries plus one review card per mistake. */
export const recordsForCheck = (check: Check): { errors: ErrorEntry[]; cards: Card[] } => {
  const entries = check.corrections.map((correction, index) => ({
    ...correction,
    id: `${check.id}-e${index + 1}`,
    unitId: check.unitId,
    code: check.code,
    createdAt: check.createdAt,
  }));
  return {
    errors: entries,
    cards: entries.map((entry) => ({
      id: entry.id,
      unitId: entry.unitId,
      kind: 'error',
      front: entry.wrong,
      back: entry.correct,
      meta: CATEGORY_LABELS[entry.category],
      example: entry.note,
      ...newCard,
      dueAt: entry.createdAt,
    })),
  };
};

/** SM-2 with two grades: a known card walks 1, 6, then ×ease days; a missed one returns in ten minutes. */
export const reviewCard = (card: Card, knew: boolean, nowMs = Date.now()): Card => {
  if (!knew) {
    return { ...card, reps: 0, intervalDays: 0, ease: Math.max(1.3, Number((card.ease - 0.2).toFixed(2))), dueAt: new Date(nowMs + 10 * 60 * 1000).toISOString() };
  }
  const intervalDays = card.reps === 0 ? 1 : card.reps === 1 ? 6 : Math.round(card.intervalDays * card.ease);
  return { ...card, reps: card.reps + 1, intervalDays, dueAt: new Date(nowMs + intervalDays * DAY_MS).toISOString() };
};

export const dateKey = (date = new Date()) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const utcDay = (key: string) => Date.parse(`${key}T00:00:00Z`);
export const addDays = (key: string, days: number) => new Date(utcDay(key) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utcDay(to) - utcDay(from)) / DAY_MS);

/** Consecutive study days ending today; a day not yet studied today does not break the run. */
export const currentStreak = (days: readonly { date: string; minutes: number }[], today: string) => {
  const studied = new Set(days.filter((day) => day.minutes > 0).map((day) => day.date));
  let cursor = studied.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (studied.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
};

/** Units the plan expects finished by the end of `today`; null outside the volume's dates. */
export const plannedUnits = (plan: { start: string; days: number }, today: string) => {
  const day = daysBetween(plan.start, today) + 1;
  return day < 1 || day > plan.days ? null : unitNumberForDay(day);
};

export type UnitState = 'done' | 'started' | 'todo';

/** One entry per unit of each volume, in book order. */
export const volumeProgress = (units: readonly { id: string; done: boolean }[]) => {
  const byId = new Map(units.map((unit) => [unit.id, unit.done]));
  return VOLUMES.map((plan) => ({
    ...plan,
    units: Array.from({ length: unitsInVolume(plan.days) }, (_, index): UnitState => {
      const done = byId.get(`c${plan.volume}-u${String(index + 1).padStart(2, '0')}`);
      return done === undefined ? 'todo' : done ? 'done' : 'started';
    }),
  }));
};

export const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} sa${rest ? ` ${rest} dk` : ''}` : `${rest} dk`;
};

export interface DiffToken { word: string; state: 'ok' | 'missing' | 'extra' }

const bare = (word: string) => word.replace(/[.,!?;:"„“”‚‘’()–-]/gu, '');

/** Word diff for dictation: punctuation is ignored, capitalisation is not (German nouns). */
export const diffWords = (expected: string, typed: string): DiffToken[] => {
  const a = expected.trim().split(/\s+/u).filter(Boolean);
  const b = typed.trim().split(/\s+/u).filter(Boolean);
  const same = (i: number, j: number) => bare(a[i] ?? '') === bare(b[j] ?? '');
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lcs[i]![j] = same(i, j) ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) {
      tokens.push({ word: a[i]!, state: 'ok' });
      i += 1;
      j += 1;
    } else if (j < b.length && (i === a.length || lcs[i]![j + 1]! >= lcs[i + 1]![j]!)) {
      tokens.push({ word: b[j]!, state: 'extra' });
      j += 1;
    } else {
      tokens.push({ word: a[i]!, state: 'missing' });
      i += 1;
    }
  }
  return tokens;
};
