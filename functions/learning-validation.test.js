import assert from 'node:assert/strict';
import test from 'node:test';
import {
  projectPublicLearningTrack,
  validateLearningAiSpeech,
  validateLearningAiTask,
  validatePublicLearningLookup,
} from './learning-validation.js';
import { ValidationError } from './validation.js';

test('validatePublicLearningLookup accepts clean slugs and rejects malformed ones', () => {
  assert.deepEqual(validatePublicLearningLookup({ slug: 'almanca-yolculugu' }), {
    slug: 'almanca-yolculugu',
  });
  assert.throws(
    () => validatePublicLearningLookup({ slug: '../secret' }),
    ValidationError,
  );
});

test('validateLearningAiTask enforces allow-listed actions, providers, and models', () => {
  const valid = validateLearningAiTask({
    action: 'teach-lesson',
    provider: 'claude',
    model: 'claude-sonnet-5-5',
    level: 'A1',
    explanationStyle: 'detailed-tr',
    topicTitle: 'Artikel ve Präsens',
  });
  assert.equal(valid.provider, 'claude');
  assert.equal(valid.model, 'claude-sonnet-5-5');

  assert.throws(
    () =>
      validateLearningAiTask({
        action: 'unknown-action',
        provider: 'gemini',
      }),
    ValidationError,
  );

  assert.throws(
    () =>
      validateLearningAiTask({
        action: 'teach-lesson',
        provider: 'claude',
        model: 'gpt-4o',
      }),
    ValidationError,
  );
});

test('validateLearningAiSpeech validates audio base64 or transcript requirement', () => {
  assert.throws(
    () => validateLearningAiSpeech({ action: 'evaluate-speech', provider: 'gemini' }),
    ValidationError,
  );

  const tts = validateLearningAiSpeech({
    action: 'tts',
    text: 'Guten Morgen!',
    voiceName: 'Kore',
  });
  assert.equal(tts.action, 'tts');
  assert.equal(tts.voiceName, 'Kore');
});

test('projectPublicLearningTrack strips ownerNotes and excludes private documents and conversations', () => {
  const projection = projectPublicLearningTrack({
    track: {
      schemaVersion: 1,
      slug: 'almanca-yolculugu',
      title: 'Almanca Yolculuğu',
      subtitle: 'A1-C1',
      targetLanguage: 'Deutsch',
      nativeLanguage: 'Türkçe',
      currentLevel: 'A1',
      targetLevel: 'C1',
      targetDate: '2027-03-31',
      dailyGoalMinutes: 360,
      aiProvider: 'claude',
      geminiModel: 'gemini-4-neon',
      claudeModel: 'claude-sonnet-5-5',
      hybridSpeakingMode: true,
      explanationStyle: 'detailed-tr',
      xp: 120,
      streakDays: 3,
      enabledSkills: ['reading', 'speaking'],
      dailyBlocks: [],
      isPublicOverview: true,
    },
    items: [
      {
        id: 'item-1',
        trackSlug: 'almanca-yolculugu',
        level: 'A1',
        unit: 1,
        order: 1,
        skill: 'grammar',
        status: 'in-progress',
        title: 'Artikel',
        summary: 'der die das',
        grammarTargets: [],
        vocabTargets: [],
        estimatedMinutes: 60,
        masteryScore: 40,
        isPublic: true,
        ownerNotes: 'SECRET OWNER NOTE',
      },
      {
        id: 'item-2',
        trackSlug: 'almanca-yolculugu',
        level: 'A1',
        unit: 2,
        order: 2,
        skill: 'grammar',
        status: 'backlog',
        title: 'Private Task',
        summary: 'hidden',
        grammarTargets: [],
        vocabTargets: [],
        estimatedMinutes: 30,
        masteryScore: 0,
        isPublic: false,
      },
    ],
    documents: [
      {
        id: 'doc-private',
        trackSlug: 'almanca-yolculugu',
        title: 'Secret Draft',
        kind: 'note',
        level: 'A1',
        content: 'Do not leak this text.',
        tags: [],
        isPublic: false,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'doc-public',
        trackSlug: 'almanca-yolculugu',
        title: 'Shared Essay',
        kind: 'writing-practice',
        level: 'A1',
        content: 'Ich lerne Deutsch.',
        tags: [],
        isPublic: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    conversations: [
      {
        id: 'conv-private',
        trackSlug: 'almanca-yolculugu',
        title: 'Private Speech',
        mode: 'speaking-eval',
        level: 'A1',
        providerUsed: 'gemini-audio',
        turns: [{ role: 'user', text: 'Private speech', timestamp: '2026-12-01T00:00:00.000Z' }],
        isPublic: false,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    sessions: [],
    vocabCards: [],
  });

  assert.ok(projection);
  assert.equal('aiProvider' in projection.track, false);
  assert.equal(projection.items.length, 1);
  assert.equal('ownerNotes' in projection.items[0], false);
  assert.equal(projection.documents.length, 1);
  assert.equal(projection.documents[0].id, 'doc-public');
  assert.equal(projection.conversations.length, 0);
});
