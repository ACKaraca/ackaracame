import Anthropic from '@anthropic-ai/sdk';
import { ERROR_CATEGORIES } from './learning-validation.js';

// Fixed roles, no picker: Claude reads and corrects, Gemini listens and speaks.
// IDs checked against the providers' model pages on 2026-12-07.
export const LEARNING_MODELS = {
  correction: 'claude-opus-5-5',
  listening: 'gemini-4-hydrogen',
  speech: 'gemini-3.8-flash-tts'
};

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export class AiProviderError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AiProviderError';
    this.code = code;
  }
}

const CORRECTION_SYSTEM = `You check handwritten German homework for a Turkish native speaker who is working through a self-study course from A1 to C1. You receive photos of the pages, the exercise as printed in the book, and the answer key when the exercise has one.

Read the handwriting carefully and transcribe what is actually on the page, mistakes included; the learner needs to see what they wrote. Then compare it with the answer key. An answer that is correct German but worded differently from the key is correct. For free writing without a key, judge against standard written German.

Report each mistake once with the text as written, the corrected text, one category, and a single Turkish sentence that names the rule so the learner can avoid it next time. Categories:
- artikel: wrong or missing der/die/das/ein/kein, wrong noun gender
- hal: wrong case ending (Nominativ, Akkusativ, Dativ, Genitiv), adjective endings included
- fiil-yeri: verb position, sentence bracket, word order
- cekim: verb conjugation, tense form, participle, separable prefix
- edat: wrong preposition or the case it requires
- yazim: spelling, capitalisation, umlaut, ß, punctuation
- kelime: wrong word, false friend, unidiomatic choice
- diger: anything else

If part of a photo cannot be read, say which part in the summary instead of guessing. The summary is one or two Turkish sentences: what went well and the one thing to practise. Give no score or grade.`;

const CORRECTION_SCHEMA = {
  type: 'object',
  properties: {
    transcript: { type: 'string' },
    corrections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          wrong: { type: 'string' },
          correct: { type: 'string' },
          category: { type: 'string', enum: ERROR_CATEGORIES },
          note: { type: 'string' }
        },
        required: ['wrong', 'correct', 'category', 'note'],
        additionalProperties: false
      }
    },
    summary: { type: 'string' }
  },
  required: ['transcript', 'corrections', 'summary'],
  additionalProperties: false
};

const parseJson = (raw, provider) => {
  try {
    return JSON.parse(raw);
  } catch {
    throw new AiProviderError('unavailable', `${provider} returned a response that is not valid JSON.`);
  }
};

export const checkPhotos = async ({
  input,
  apiKey,
  client = apiKey ? new Anthropic({ apiKey, timeout: 150_000, maxRetries: 1 }) : null
}) => {
  if (!client) throw new AiProviderError('failed-precondition', 'ANTHROPIC_API_KEY is not configured.');

  let response;
  try {
    response = await client.beta.messages.create({
      model: LEARNING_MODELS.correction,
      max_tokens: 16000,
      // A policy decline is rerun on a fallback model inside the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: CORRECTION_SYSTEM,
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: CORRECTION_SCHEMA }
      },
      messages: [{
        role: 'user',
        content: [
          ...input.images.map((image) => ({
            type: 'image',
            source: { type: 'base64', media_type: image.mediaType, data: image.data }
          })),
          {
            type: 'text',
            text: [
              `Unit: ${input.unitTitle}`,
              `Exercise ${input.code}: ${input.prompt}`,
              input.answer ? `Answer key:\n${input.answer}` : 'No answer key: this is a free writing task.'
            ].join('\n\n')
          }
        ]
      }]
    });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      throw new AiProviderError('resource-exhausted', 'Claude is rate limited. Try again in a minute.');
    }
    if (error instanceof Anthropic.AuthenticationError) {
      throw new AiProviderError('failed-precondition', 'ANTHROPIC_API_KEY was rejected.');
    }
    if (error instanceof Anthropic.APIError) {
      throw new AiProviderError('unavailable', `Claude request failed (${error.status ?? 'network'}).`);
    }
    throw error;
  }

  if (response.stop_reason === 'refusal') {
    throw new AiProviderError('failed-precondition', 'Claude declined to check these photos.');
  }
  if (response.stop_reason === 'max_tokens') {
    throw new AiProviderError('unavailable', 'The correction was cut off. Send fewer pages at once.');
  }
  const raw = response.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
  const result = parseJson(raw, 'Claude');
  return {
    transcript: String(result.transcript ?? ''),
    corrections: Array.isArray(result.corrections) ? result.corrections : [],
    summary: String(result.summary ?? '')
  };
};

const postGemini = async ({ apiKey, body, headers = {}, fetchImpl }) => {
  if (!apiKey) throw new AiProviderError('failed-precondition', 'GEMINI_API_KEY is not configured.');
  const response = await fetchImpl(GEMINI_INTERACTIONS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey, ...headers },
    // Recordings and texts are not kept on Google's side after the call.
    body: JSON.stringify({ ...body, store: false })
  });
  if (!response.ok) {
    throw new AiProviderError(
      response.status === 429 ? 'resource-exhausted' : 'unavailable',
      `Gemini request failed (${response.status}).`
    );
  }
  return response;
};

const callGemini = async (request) => {
  const payload = await (await postGemini(request)).json().catch(() => null);
  const blocks = (payload?.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? []);
  return blocks;
};

const FEEDBACK_SYSTEM = `You are a German speaking coach for a Turkish native speaker working from A1 to C1. You hear one recording in which the learner answers a speaking task from their course book.

Write down exactly what was said in German, slips included. Then give at most five remarks in Turkish, most important first. Each remark is about one concrete thing the learner can change: how a specific word or sound was pronounced (Turkish speakers often struggle with the schwa in -e/-en/-er, the uvular r, ich-Laut versus ach-Laut, z as [ts], long versus short vowels and umlauts), a grammar slip, or a better word. Name the word it happened in.

Finally give the improved version: what the learner tried to say, in natural German at their level, short enough to repeat aloud. Give no score, grade or percentage.`;

const FEEDBACK_SCHEMA = {
  type: 'object',
  properties: {
    transcript: { type: 'string' },
    notes: { type: 'array', items: { type: 'string' } },
    improved: { type: 'string' }
  },
  required: ['transcript', 'notes', 'improved']
};

export const speechFeedback = async ({ input, apiKey, fetchImpl = fetch }) => {
  const blocks = await callGemini({
    apiKey,
    fetchImpl,
    headers: { 'Api-Revision': '2026-05-20' },
    body: {
      model: LEARNING_MODELS.listening,
      system_instruction: FEEDBACK_SYSTEM,
      input: [
        { type: 'text', text: `Speaking task: ${input.task}` },
        { type: 'audio', data: input.audioBase64, mime_type: 'audio/wav' }
      ],
      response_format: { type: 'text', mime_type: 'application/json', schema: FEEDBACK_SCHEMA }
    }
  });
  const raw = blocks.filter((block) => block.type === 'text').map((block) => block.text).join('');
  const result = parseJson(raw, 'Gemini');
  return {
    transcript: String(result.transcript ?? ''),
    notes: (Array.isArray(result.notes) ? result.notes : []).slice(0, 5).map(String),
    improved: String(result.improved ?? '')
  };
};

/** Puts a WAV header in front of headerless 16-bit PCM. */
const wavFromPcm = (pcm, sampleRate, channels) => {
  const frame = channels * 2;
  const data = pcm.subarray(0, pcm.length - (pcm.length % frame));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * frame, 28);
  header.writeUInt16LE(frame, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
};

/**
 * Returns a mono WAV as base64. The request is streamed because the provider finishes a
 * streamed synthesis in roughly half the time of the unary call; the chunks (raw PCM) are
 * collected here and returned whole, so callers are unchanged.
 */
export const synthesizeSpeech = async ({ text, apiKey, fetchImpl = fetch }) => {
  const response = await postGemini({
    apiKey,
    fetchImpl,
    body: {
      stream: true,
      model: LEARNING_MODELS.speech,
      input: [{
        type: 'user_input',
        content: [{
          type: 'text',
          text,
          annotations: [{ type: 'speech_metadata', style: 'clear standard German, calm teaching pace' }]
        }]
      }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: 'Kore' }] }
    }
  });
  const chunks = [];
  let sampleRate = 24000;
  let channels = 1;
  for (const line of (await response.text()).split('\n')) {
    if (!line.startsWith('data:')) continue;
    let event;
    try {
      event = JSON.parse(line.slice(5));
    } catch {
      continue;
    }
    const delta = event?.delta;
    if (event?.event_type !== 'step.delta' || delta?.type !== 'audio' || typeof delta.data !== 'string') continue;
    chunks.push(Buffer.from(delta.data, 'base64'));
    if (Number.isInteger(delta.sample_rate) && delta.sample_rate > 0) sampleRate = delta.sample_rate;
    if (delta.channels === 1 || delta.channels === 2) channels = delta.channels;
  }
  const pcm = Buffer.concat(chunks);
  if (pcm.length < channels * 2) throw new AiProviderError('unavailable', 'Gemini returned no audio.');
  return { audioBase64: wavFromPcm(pcm, sampleRate, channels).toString('base64'), mimeType: 'audio/wav' };
};
