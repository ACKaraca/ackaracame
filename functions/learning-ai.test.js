import test from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import {
  AiProviderError,
  LEARNING_MODELS,
  chatSummary,
  checkPhotos,
  liveToken,
  speechFeedback,
  synthesizeSpeech
} from './learning-ai.js';

const input = {
  unitTitle: 'Im Café',
  code: 'Ü3',
  prompt: 'Ergänzen Sie den Artikel.',
  answer: '1. der Kaffee',
  images: [{ mediaType: 'image/jpeg', data: 'AAAA' }, { mediaType: 'image/png', data: 'BBBB' }]
};

const claudeClient = (reply, calls = []) => ({
  beta: { messages: { create: async (params) => { calls.push(params); return reply(); } } }
});

const correction = {
  transcript: '1. die Kaffee',
  corrections: [{ wrong: 'die Kaffee', correct: 'der Kaffee', category: 'artikel', note: 'Kaffee eril.' }],
  summary: 'Artikeller tekrar edilmeli.'
};

test('photo checks send every page plus the answer key to the fixed Claude model', async () => {
  const calls = [];
  const client = claudeClient(() => ({
    stop_reason: 'end_turn',
    content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(correction) }]
  }), calls);

  assert.deepEqual(await checkPhotos({ input, client }), correction);

  const [params] = calls;
  assert.equal(params.model, LEARNING_MODELS.correction);
  assert.equal(params.output_config.format.type, 'json_schema');
  const content = params.messages[0].content;
  assert.deepEqual(content.slice(0, 2).map((block) => block.source), [
    { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' },
    { type: 'base64', media_type: 'image/png', data: 'BBBB' }
  ]);
  assert.match(content[2].text, /Exercise Ü3: Ergänzen Sie den Artikel\./u);
  assert.match(content[2].text, /Answer key:\n1\. der Kaffee/u);
});

test('photo checks without a key are framed as free writing', async () => {
  const calls = [];
  const client = claudeClient(() => ({
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: JSON.stringify(correction) }]
  }), calls);
  await checkPhotos({ input: { ...input, answer: '' }, client });
  assert.match(calls[0].messages[0].content[2].text, /No answer key/u);
});

test('photo checks surface missing keys, refusals, truncation and provider errors as typed errors', async () => {
  await assert.rejects(checkPhotos({ input, apiKey: '' }), { code: 'failed-precondition' });
  await assert.rejects(
    checkPhotos({ input, client: claudeClient(() => ({ stop_reason: 'refusal', content: [] })) }),
    { code: 'failed-precondition' }
  );
  await assert.rejects(
    checkPhotos({ input, client: claudeClient(() => ({ stop_reason: 'max_tokens', content: [] })) }),
    { code: 'unavailable' }
  );
  await assert.rejects(
    checkPhotos({
      input,
      client: claudeClient(() => { throw new Anthropic.RateLimitError(429, {}, 'slow down', new Headers()); })
    }),
    { code: 'resource-exhausted' }
  );
  await assert.rejects(
    checkPhotos({
      input,
      client: claudeClient(() => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] }))
    }),
    AiProviderError
  );
});

const geminiFetch = (content, calls = [], status = 200) => async (url, init) => {
  calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
  return {
    ok: status === 200,
    status,
    json: async () => ({ steps: [{ type: 'thought' }, { type: 'model_output', content }] }),
    text: async () => ''
  };
};

test('speech feedback sends the recording to Gemini and returns notes without scores', async () => {
  const calls = [];
  const reply = { transcript: 'Ich heiße Ahmet.', notes: ['"heiße": ß uzun s.'], improved: 'Ich heiße Ahmet.' };
  const result = await speechFeedback({
    input: { task: 'Stellen Sie sich vor.', audioBase64: 'UklGRg==' },
    apiKey: 'key',
    fetchImpl: geminiFetch([{ type: 'text', text: JSON.stringify(reply) }], calls)
  });

  assert.deepEqual(result, reply);
  const [{ url, headers, body }] = calls;
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
  assert.equal(headers['x-goog-api-key'], 'key');
  assert.equal(body.model, LEARNING_MODELS.listening);
  assert.equal(body.store, false);
  assert.deepEqual(body.input[1], { type: 'audio', data: 'UklGRg==', mime_type: 'audio/wav' });
  assert.deepEqual(Object.keys(body.response_format.schema.properties), ['transcript', 'notes', 'improved']);
});

test('speech synthesis streams the request and joins the PCM chunks into one WAV', async () => {
  const calls = [];
  const parts = [Buffer.from([1, 0, 2, 0, 3]), Buffer.from([0, 4, 0])];
  const delta = (data) => `event: step.delta\ndata: ${JSON.stringify({
    index: 0,
    delta: { mime_type: 'audio/l16', data: data.toString('base64'), channels: 1, sample_rate: 24000, type: 'audio' },
    event_type: 'step.delta'
  })}\n`;
  const stream = [
    'event: step.start\ndata: {"index":0,"step":{"type":"model_output"},"event_type":"step.start"}\n',
    ...parts.map(delta),
    'event: step.delta\ndata: {"index":0,"delta":{"type":"text","text":"x"},"event_type":"step.delta"}\n',
    'data: not json\n',
    'event: step.stop\ndata: {"index":0,"event_type":"step.stop"}\n'
  ].join('\n');
  const result = await synthesizeSpeech({
    text: 'der Tisch',
    apiKey: 'key',
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return { ok: true, status: 200, text: async () => stream };
    }
  });

  const wav = Buffer.from(result.audioBase64, 'base64');
  assert.equal(result.mimeType, 'audio/wav');
  assert.equal(wav.toString('ascii', 0, 4) + wav.toString('ascii', 8, 16) + wav.toString('ascii', 36, 40), 'RIFFWAVEfmt data');
  assert.deepEqual([wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)], [1, 24000, 16]);
  // A sample split across two chunks is kept whole.
  assert.deepEqual([...wav.subarray(44)], [1, 0, 2, 0, 3, 0, 4, 0]);
  assert.equal(wav.readUInt32LE(40), 8);
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(calls[0].body.stream, true);
  assert.equal(calls[0].body.store, false);
  assert.equal(calls[0].body.model, LEARNING_MODELS.speech);
  assert.equal(calls[0].body.input[0].content[0].text, 'der Tisch');
  assert.deepEqual(calls[0].body.response_format, { type: 'audio' });
});

test('Gemini failures are typed', async () => {
  await assert.rejects(synthesizeSpeech({ text: 'x', apiKey: '' }), { code: 'failed-precondition' });
  await assert.rejects(
    synthesizeSpeech({ text: 'x', apiKey: 'key', fetchImpl: geminiFetch([], [], 429) }),
    { code: 'resource-exhausted' }
  );
  await assert.rejects(
    synthesizeSpeech({ text: 'x', apiKey: 'key', fetchImpl: geminiFetch([]) }),
    { code: 'unavailable' }
  );
});

test('a live token is single-use, short-lived and locked to the model and the teacher', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ name: 'auth_tokens/abc' }) };
  };
  const now = Date.parse('2026-12-15T10:00:00.000Z');

  assert.deepEqual(
    await liveToken({ mode: 'push', apiKey: 'key', fetchImpl, now }),
    { token: 'auth_tokens/abc', model: LEARNING_MODELS.live, maxMinutes: 10 }
  );
  await liveToken({ mode: 'open', apiKey: 'key', fetchImpl, now });

  const [{ url, headers, body }, open] = calls;
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/auth_tokens');
  assert.equal(headers['x-goog-api-key'], 'key');
  assert.equal(body.uses, 1);
  assert.equal(body.newSessionExpireTime, '2026-12-15T10:01:00.000Z');
  assert.equal(body.expireTime, '2026-12-15T10:12:00.000Z');
  const setup = body.bidiGenerateContentSetup;
  assert.equal(setup.model, `models/${LEARNING_MODELS.live}`);
  assert.match(setup.systemInstruction.parts[0].text, /Lena/u);
  assert.deepEqual(setup.inputAudioTranscription, {});
  assert.deepEqual(setup.outputAudioTranscription, {});
  // Hold-to-talk turns voice detection off; the open microphone keeps the provider default.
  assert.equal(setup.realtimeInputConfig.automaticActivityDetection.disabled, true);
  assert.equal('realtimeInputConfig' in open.body.bidiGenerateContentSetup, false);
});

test('a live token request fails closed without a key, a token or provider capacity', async () => {
  const reply = (status, payload) => async () => ({ ok: status === 200, status, json: async () => payload });
  await assert.rejects(liveToken({ mode: 'open', apiKey: '' }), { code: 'failed-precondition' });
  await assert.rejects(liveToken({ mode: 'open', apiKey: 'key', fetchImpl: reply(429, {}) }), { code: 'resource-exhausted' });
  await assert.rejects(liveToken({ mode: 'open', apiKey: 'key', fetchImpl: reply(200, {}) }), { code: 'unavailable' });
});

test('a conversation summary sends the transcript as text and caps what comes back', async () => {
  const calls = [];
  const reply = { note: ' Alışveriş diyaloğu çalışıldı. ', summary: 'Sipariş verme çalışıldı.', points: Array(12).fill('ein Kaffee') };
  const result = await chatSummary({
    input: { minutes: 7, turns: [{ who: 'me', text: 'Ich möchte ein Kaffee.' }, { who: 'lena', text: 'einen Kaffee' }] },
    apiKey: 'key',
    fetchImpl: geminiFetch([{ type: 'text', text: JSON.stringify(reply) }], calls)
  });

  assert.deepEqual(result, { note: 'Alışveriş diyaloğu çalışıldı.', summary: reply.summary, points: Array(8).fill('ein Kaffee') });
  const [{ body }] = calls;
  assert.equal(body.model, LEARNING_MODELS.listening);
  assert.equal(body.store, false);
  assert.equal(body.input[0].text, 'Duration: 7 min\nLearner: Ich möchte ein Kaffee.\nLena: einen Kaffee');
  assert.deepEqual(Object.keys(body.response_format.schema.properties), ['note', 'summary', 'points']);
});
