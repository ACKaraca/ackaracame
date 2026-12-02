import { describe, expect, it } from 'vitest';
import { DEFAULT_GERMAN_ITEMS, DEFAULT_GERMAN_TRACK, DEFAULT_GERMAN_VOCAB_STARTER } from '../data/germanCurriculum';
import {
  calculateSm2Review,
  computeTrackAnalytics,
  createClonedTrackDraft,
  learningItemSchema,
  learningTrackSchema,
  localDateKey,
  parseImportedMarkdown,
} from './learning';

describe('learning domain & curriculum', () => {
  it('validates the default A1-C1 German track and all 30 curriculum modules', () => {
    expect(() => learningTrackSchema.parse(DEFAULT_GERMAN_TRACK)).not.toThrow();
    expect(DEFAULT_GERMAN_ITEMS).toHaveLength(30);
    for (const item of DEFAULT_GERMAN_ITEMS) {
      expect(() => learningItemSchema.parse(item)).not.toThrow();
    }
    expect(DEFAULT_GERMAN_VOCAB_STARTER.length).toBeGreaterThanOrEqual(10);
  });

  it('computes SM-2 intervals for both passing and failing grades', () => {
    const now = Date.UTC(2026, 11, 1, 12, 0, 0);
    const firstPass = calculateSm2Review({ repetitions: 0, intervalDays: 0, easeFactor: 2.5 }, 4, now);
    expect(firstPass.repetitions).toBe(1);
    expect(firstPass.intervalDays).toBe(1);

    const secondPass = calculateSm2Review(firstPass, 5, now);
    expect(secondPass.repetitions).toBe(2);
    expect(secondPass.intervalDays).toBe(6);

    const lapse = calculateSm2Review(secondPass, 1, now);
    expect(lapse.repetitions).toBe(0);
    expect(lapse.intervalDays).toBe(1);
    expect(lapse.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  it('computes level mastery, daily goal percentage, and due vocabulary count', () => {
    const now = new Date(2026, 11, 2, 14, 0, 0).getTime();
    const today = localDateKey(new Date(now));
    const items = DEFAULT_GERMAN_ITEMS.map((item, idx) =>
      idx === 0 ? { ...item, status: 'mastered' as const, masteryScore: 100 } : item,
    );
    const sessions = [
      {
        id: 'sess-1',
        trackSlug: DEFAULT_GERMAN_TRACK.slug,
        date: today,
        minutes: 180,
        skill: 'grammar' as const,
        xpEarned: 180,
        createdAt: new Date(now).toISOString(),
      },
    ];
    const analytics = computeTrackAnalytics(
      DEFAULT_GERMAN_TRACK,
      items,
      sessions,
      DEFAULT_GERMAN_VOCAB_STARTER,
      now,
    );

    expect(analytics.todayMinutes).toBe(180);
    expect(analytics.todayGoalPercent).toBe(50);
    expect(analytics.statusCounts.mastered).toBe(1);
    expect(analytics.dueVocabCount).toBe(DEFAULT_GERMAN_VOCAB_STARTER.length);
    expect(analytics.daysRemaining).toBeGreaterThan(0);
  });

  it('clones a track for a new subject with reset progress and clean slug', () => {
    const { track, items } = createClonedTrackDraft(DEFAULT_GERMAN_TRACK, DEFAULT_GERMAN_ITEMS, {
      title: 'İspanyolca A1–B2',
      subtitle: 'Hızlı İspanyolca çalışma alanı',
      targetLanguage: 'Español',
      targetDate: '2027-08-01',
      dailyGoalMinutes: 120,
      copyItems: true,
      enabledSkills: ['reading', 'speaking', 'grammar'],
    });

    expect(track.slug).toBe('ispanyolca-a1-b2');
    expect(track.xp).toBe(0);
    expect(track.streakDays).toBe(0);
    expect(track.enabledSkills).toEqual(['reading', 'speaking', 'grammar']);
    expect(items).toHaveLength(DEFAULT_GERMAN_ITEMS.length);
    expect(items.every((item) => item.trackSlug === track.slug && item.masteryScore === 0)).toBe(true);
  });

  it('imports Markdown notes into a private document and suggested Kanban items', () => {
    const { document, suggestedItems } = parseImportedMarkdown(
      '# A1 Hafta 1 Notları\n- der die das kuralları\n- Präsens fiil çekimi',
      { trackSlug: 'almanca-yolculugu', level: 'A1' },
    );

    expect(document.isPublic).toBe(false);
    expect(document.title).toBe('A1 Hafta 1 Notları');
    expect(suggestedItems.length).toBe(3);
    expect(suggestedItems[0]?.status).toBe('backlog');
  });
});
