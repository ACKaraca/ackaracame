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

test('speech requests are limited to the fixed actions', () => {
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
    ],
    chats: [
      {
        id: 's1', date: '2026-12-10', minutes: 7, note: ' Sipariş verme çalışıldı. ', isPublic: true,
        summary: 'özel özet', points: ['özel madde'], turns: [{ who: 'me', text: 'özel döküm' }],
        audio: 'learning/almanca/chats/s1.webm', createdAt: '2026-12-10T10:00:00.000Z'
      },
      { id: 's2', date: '2026-12-11', minutes: 99, note: 'Yol tarifi.', isPublic: true, createdAt: '2026-12-11T10:00:00.000Z' },
      { id: 's3', date: '2026-12-12', minutes: 5, note: 'gizli sohbet', isPublic: false },
      { id: 's4', date: '2026-12-12', minutes: 5, note: '', isPublic: true },
      { id: 's5', date: 'bozuk', minutes: 5, note: 'gizli tarih', isPublic: true }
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
  assert.deepEqual(projection.chats, [
    { date: '2026-12-11', minutes: 60, note: 'Yol tarifi.' },
    { date: '2026-12-10', minutes: 7, note: 'Sipariş verme çalışıldı.' }
  ]);
  const serialized = JSON.stringify(projection);
  for (const leak of ['gizli', 'bayraksız', 'özel', 'Im Café', 'Tisch', 'k2', 'k3', 's1', 'webm']) {
    assert.equal(serialized.includes(leak), false, leak);
  }
});

test('live conversation requests accept the two modes and a bounded transcript', () => {
  assert.deepEqual(validateSpeech({ action: 'liveToken', mode: 'push' }), { action: 'liveToken', mode: 'push' });
  assert.deepEqual(validateSpeech({ action: 'liveToken', mode: 'open', model: 'other' }), { action: 'liveToken', mode: 'open' });
  assert.throws(() => validateSpeech({ action: 'liveToken', mode: 'video' }), ValidationError);

  const turns = [{ who: 'me', text: ' Ich möchte ein Kaffee. ' }, { who: 'lena', text: 'einen Kaffee' }];
  assert.deepEqual(validateSpeech({ action: 'chatSummary', minutes: 7, turns }), {
    action: 'chatSummary',
    minutes: 7,
    turns: [{ who: 'me', text: 'Ich möchte ein Kaffee.' }, { who: 'lena', text: 'einen Kaffee' }]
  });
  assert.throws(() => validateSpeech({ action: 'chatSummary', minutes: 7, turns: [] }), ValidationError);
  assert.throws(() => validateSpeech({ action: 'chatSummary', minutes: 0, turns }), ValidationError);
  assert.throws(() => validateSpeech({ action: 'chatSummary', minutes: 7, turns: [{ who: 'system', text: 'x' }] }), ValidationError);
  assert.throws(
    () => validateSpeech({ action: 'chatSummary', minutes: 7, turns: Array(20).fill({ who: 'me', text: 'a'.repeat(3500) }) }),
    /total size/u
  );
});
