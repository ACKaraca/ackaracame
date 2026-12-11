import test from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import {
  AiProviderError,
  LEARNING_MODELS,
  checkPhotos,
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
    json: async () => ({ steps: [{ type: 'thought' }, { type: 'model_output', content }] })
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

test('speech synthesis returns the WAV from the audio block', async () => {
  const calls = [];
  const result = await synthesizeSpeech({
    text: 'der Tisch',
    apiKey: 'key',
    fetchImpl: geminiFetch([{ type: 'audio', data: 'UklGRgAA', mime_type: 'audio/wav' }], calls)
  });
  assert.deepEqual(result, { audioBase64: 'UklGRgAA', mimeType: 'audio/wav' });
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
