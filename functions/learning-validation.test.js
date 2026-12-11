import test from 'node:test';
import assert from 'node:assert/strict';
import { ValidationError } from './validation.js';
import { projectPublicLearning, validatePhotoCheck, validateSpeech } from './learning-validation.js';

const photo = { mediaType: 'image/jpeg', data: 'AAAA' };
const check = { unitTitle: 'Im Café', code: 'Ü3', prompt: 'Ergänzen Sie.', images: [photo] };

test('photo checks accept 1-6 supported images and an optional answer key', () => {
  assert.deepEqual(validatePhotoCheck(check), { ...check, answer: '' });
  assert.equal(validatePhotoCheck({ ...check, answer: ' der Tisch ' }).answer, 'der Tisch');
  assert.throws(() => validatePhotoCheck({ ...check, images: [] }), ValidationError);
  assert.throws(() => validatePhotoCheck({ ...check, images: Array(7).fill(photo) }), ValidationError);
  assert.throws(
    () => validatePhotoCheck({ ...check, images: [{ mediaType: 'image/svg+xml', data: 'AAAA' }] }),
    ValidationError
  );
  assert.throws(
    () => validatePhotoCheck({ ...check, images: [{ mediaType: 'image/png', data: 'not base64!' }] }),
    ValidationError
  );
  assert.throws(() => validatePhotoCheck({ ...check, prompt: '' }), ValidationError);
});

test('photo checks reject payloads above the callable body budget', () => {
  const big = { mediaType: 'image/jpeg', data: 'A'.repeat(2_400_000) };
  assert.throws(() => validatePhotoCheck({ ...check, images: Array(4).fill(big) }), /total size/u);
  assert.throws(
    () => validatePhotoCheck({ ...check, images: [{ ...big, data: 'A'.repeat(2_500_004) }] }),
    ValidationError
  );
});

test('speech requests are limited to the two fixed actions', () => {
  assert.deepEqual(validateSpeech({ action: 'tts', text: 'Guten Tag' }), { action: 'tts', text: 'Guten Tag' });
  assert.deepEqual(
    validateSpeech({ action: 'feedback', task: 'Stellen Sie sich vor.', audioBase64: 'UklGRg==' }),
    { action: 'feedback', task: 'Stellen Sie sich vor.', audioBase64: 'UklGRg==' }
  );
  assert.throws(() => validateSpeech({ action: 'tts', text: 'a'.repeat(1501) }), ValidationError);
  assert.throws(() => validateSpeech({ action: 'feedback', task: 'x' }), ValidationError);
  assert.throws(() => validateSpeech({ action: 'chat', text: 'x' }), ValidationError);
  assert.throws(() => validateSpeech({ action: 'tts', text: 'bad‮text' }), ValidationError);
});

test('the visitor projection exposes progress and published writing only', () => {
  const projection = projectPublicLearning({
    units: [
      { id: 'c1-u01', title: 'Hallo', words: [{ de: 'Tisch' }], startedAt: 'x', completedAt: 'y' },
      { id: 'c1-u02', title: 'Im Café', startedAt: 'x' },
      { id: 'c1-u03', title: 'Yüklendi ama başlanmadı' },
      { id: '../etc', startedAt: 'x' }
    ],
    days: [
      { date: '2026-12-08', minutes: 95, note: 'özel not' },
      { date: '2026-12-09', minutes: 0 },
      { date: 'bozuk', minutes: 10 }
    ],
    checks: [
      {
        id: 'k1', unitId: 'c1-u01', code: 'S1', prompt: 'Schreiben Sie.', transcript: 'Ich bin Ahmet.',
        corrections: [{ wrong: 'ich', correct: 'Ich', category: 'yazim', note: 'Büyük harf.', secret: 1 }],
        summary: 'özel özet', isPublic: true, createdAt: '2026-12-08T10:00:00.000Z'
      },
      { id: 'k2', unitId: 'c1-u01', transcript: 'gizli yazı', isPublic: false, createdAt: '2026-12-09T10:00:00.000Z' },
      { id: 'k3', unitId: 'c1-u01', transcript: 'bayraksız', createdAt: '2026-12-09T10:00:00.000Z' }
    ]
  });

  assert.deepEqual(projection.units, [{ id: 'c1-u01', done: true }, { id: 'c1-u02', done: false }]);
  assert.deepEqual(projection.days, [{ date: '2026-12-08', minutes: 95 }]);
  assert.deepEqual(projection.writings, [{
    id: 'k1',
    unitId: 'c1-u01',
    prompt: 'Schreiben Sie.',
    transcript: 'Ich bin Ahmet.',
    corrections: [{ wrong: 'ich', correct: 'Ich', category: 'yazim', note: 'Büyük harf.' }],
    createdAt: '2026-12-08T10:00:00.000Z'
  }]);
  const serialized = JSON.stringify(projection);
  for (const leak of ['gizli', 'bayraksız', 'özel', 'Im Café', 'Tisch', 'k2', 'k3']) {
    assert.equal(serialized.includes(leak), false, leak);
  }
});
