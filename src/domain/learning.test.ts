import { describe, expect, it } from 'vitest';
import example from '../../docs/almanca-ornek-unite.json';
import {
  appendTurn,
  cardsForUnit,
  currentStreak,
  diffWords,
  plannedUnits,
  recordsForCheck,
  reviewCard,
  unitSchema,
  volumeProgress,
  type Card,
  type Check,
} from './learning';

describe('unit files', () => {
  it('accepts the documented example', () => {
    const unit = unitSchema.parse(example);
    expect(unit.id).toBe('c1-u01');
    expect(unit.words).toHaveLength(10);
  });

  it('ties the unit id to the volume and study day', () => {
    const issues = (patch: object) => {
      const result = unitSchema.safeParse({ ...example, ...patch });
      return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
    };
    expect(issues({ id: 'c1-u07', day: 8 })).toEqual([]);
    expect(issues({ id: 'c1-u18', day: 20 })).toEqual([]);
    expect(issues({ id: 'c1-u07', day: 7 })).toEqual(['day']);
    expect(issues({ id: 'c1-u08', day: 8 })).toEqual(['id']);
    expect(issues({ id: 'c2-u01' })).toEqual(['id']);
    expect(issues({ id: 'c1-u19', day: 22 })).toEqual(['day']);
    expect(issues({ writing: [{ code: '1·A', task: 'x' }] })).toEqual(['exercises']);
    const track = { code: 'Ses 1.1', title: 'x', lines: ['a'] };
    expect(issues({ audio: [track, track] })).toEqual(['audio']);
    expect(issues({ dictation: [{ text: 'a' }] })).toEqual(['']);
    expect(issues({ level: 'A1' })).toEqual(['']);
    const word = { de: 'Wort', tr: 'kelime' };
    expect(issues({ words: Array(100).fill(word) })).toEqual([]);
    expect(issues({ words: Array(101).fill(word) })).toEqual(['words']);
  });

  it('turns words into cards that show Turkish first and the article with the noun', () => {
    const cards = cardsForUnit(unitSchema.parse(example), '2026-12-08T09:00:00.000Z');
    expect(cards[1]).toMatchObject({
      id: 'c1-u01-w02', kind: 'word', front: 'şehir', back: 'die Stadt', meta: 'çoğul: die Städte  [ʃtat]', reps: 0,
    });
    expect(cards[4]?.back).toBe('heißen');
  });

  it('keeps the book audio labels and marks only the dictation track', () => {
    const { audio } = unitSchema.parse(example);
    expect(audio.map((track) => [track.code, track.dictation])).toEqual([['Ses 1.1', false], ['Ses 1.2', false], ['Ses 1.3', true]]);
  });
});

describe('review schedule', () => {
  const card: Card = {
    id: 'c1-u01-w01', unitId: 'c1-u01', kind: 'word', front: 'isim', back: 'der Name', meta: '', example: '',
    reps: 0, intervalDays: 0, ease: 2.5, dueAt: '2026-12-08T09:00:00.000Z',
  };
  const now = Date.parse('2026-12-08T09:00:00.000Z');

  it('spaces a known card 1, 6, then ×ease days', () => {
    const first = reviewCard(card, true, now);
    const second = reviewCard(first, true, now);
    const third = reviewCard(second, true, now);
    expect([first.intervalDays, second.intervalDays, third.intervalDays]).toEqual([1, 6, 15]);
    expect(first.dueAt).toBe('2026-12-09T09:00:00.000Z');
  });

  it('brings a missed card back in ten minutes and starts it over', () => {
    const missed = reviewCard({ ...card, reps: 3, intervalDays: 15 }, false, now);
    expect(missed).toMatchObject({ reps: 0, intervalDays: 0, ease: 2.3, dueAt: '2026-12-08T09:10:00.000Z' });
    expect(reviewCard({ ...card, ease: 1.3 }, false, now).ease).toBe(1.3);
  });
});

describe('photo check records', () => {
  it('writes one notebook entry and one card per correction', () => {
    const check: Check = {
      id: 'kabc', unitId: 'c1-u01', code: 'Ü2', prompt: 'p', transcript: 't', summary: 's', isPublic: false,
      createdAt: '2026-12-08T10:00:00.000Z',
      corrections: [{ wrong: 'die Name', correct: 'der Name', category: 'artikel', note: 'Name eril.' }],
    };
    const { errors, cards } = recordsForCheck(check);
    expect(errors).toEqual([{ ...check.corrections[0], id: 'kabc-e1', unitId: 'c1-u01', code: 'Ü2', createdAt: check.createdAt }]);
    expect(cards[0]).toMatchObject({ id: 'kabc-e1', kind: 'error', front: 'die Name', back: 'der Name', meta: 'Artikel', example: 'Name eril.' });
  });
});

describe('progress', () => {
  it('counts the streak back from today, or from yesterday before today is studied', () => {
    const days = [
      { date: '2026-12-08', minutes: 60 },
      { date: '2026-12-09', minutes: 45 },
      { date: '2026-12-10', minutes: 0 },
      { date: '2026-12-11', minutes: 30 },
    ];
    expect(currentStreak(days, '2026-12-09')).toBe(2);
    expect(currentStreak(days, '2026-12-10')).toBe(2);
    expect(currentStreak(days, '2026-12-11')).toBe(1);
    expect(currentStreak(days, '2026-12-13')).toBe(0);
  });

  it('lays out 18, 18, 24 and 24 units', () => {
    const progress = volumeProgress([{ id: 'c1-u01', done: true }, { id: 'c1-u02', done: false }, { id: 'c4-u24', done: true }]);
    expect(progress.map((volume) => volume.units.length)).toEqual([18, 18, 24, 24]);
    expect(progress[0]?.units.slice(0, 3)).toEqual(['done', 'started', 'todo']);
    expect(progress[3]?.units.at(-1)).toBe('done');
  });
});

describe('dictation diff', () => {
  const states = (expected: string, typed: string) => diffWords(expected, typed).map((token) => `${token.state}:${token.word}`);

  it('ignores punctuation but not capitalisation', () => {
    expect(states('Guten Tag, ich heiße Ahmet.', 'Guten Tag ich heiße Ahmet')).toEqual(
      ['ok:Guten', 'ok:Tag,', 'ok:ich', 'ok:heiße', 'ok:Ahmet.'],
    );
    expect(states('Die Stadt ist groß.', 'Die stadt ist groß.')).toEqual(
      ['ok:Die', 'extra:stadt', 'missing:Stadt', 'ok:ist', 'ok:groß.'],
    );
  });

  it('marks missing and extra words', () => {
    expect(states('Ich wohne in Istanbul.', 'Ich wohne Istanbul sehr')).toEqual(
      ['ok:Ich', 'ok:wohne', 'missing:in', 'ok:Istanbul.', 'extra:sehr'],
    );
    expect(states('Hallo', '')).toEqual(['missing:Hallo']);
  });
});

describe('conversation transcript', () => {
  it('joins the fragments of one speaker and starts a new turn when the speaker changes', () => {
    let turns = appendTurn([], 'me', ' Ich möchte');
    turns = appendTurn(turns, 'me', ' einen Kaffee.');
    turns = appendTurn(turns, 'lena', 'Prima!');
    turns = appendTurn(turns, 'lena', '');
    turns = appendTurn(turns, 'me', 'Danke.');
    expect(turns).toEqual([
      { who: 'me', text: 'Ich möchte einen Kaffee.' },
      { who: 'lena', text: 'Prima!' },
      { who: 'me', text: 'Danke.' },
    ]);
  });
});

describe('plan position', () => {
  const plan = { start: '2026-12-08', days: 21 };

  it('counts one unit a day and none on the weekly review day', () => {
    expect(plannedUnits(plan, '2026-12-08')).toBe(1);
    expect(plannedUnits(plan, '2026-12-13')).toBe(6);
    expect(plannedUnits(plan, '2026-12-14')).toBe(6);
    expect(plannedUnits(plan, '2026-12-15')).toBe(7);
    expect(plannedUnits(plan, '2026-12-28')).toBe(18);
  });

  it('is unknown outside the dates of the volume', () => {
    expect(plannedUnits(plan, '2026-12-07')).toBeNull();
    expect(plannedUnits(plan, '2026-12-29')).toBeNull();
  });
});
