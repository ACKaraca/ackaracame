import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AiProviderError,
  callGeminiTts,
  runLearningSpeechEvaluation,
  runLearningTextTask,
  wrapPcm16ToWav,
} from './learning-ai.js';

const okJsonResponse = (body) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

test('runLearningTextTask routes to Gemini REST API and parses JSON response', async () => {
  let calledUrl = '';
  const mockFetch = async (url) => {
    calledUrl = String(url);
    return okJsonResponse({
      candidates: [
        {
          content: {
            parts: [{ text: '{"title":"A1 Ders","level":"A1","overviewTr":"Merhaba"}' }],
          },
        },
      ],
    });
  };

  const out = await runLearningTextTask({
    input: {
      action: 'teach-lesson',
      provider: 'gemini',
      model: 'gemini-4-neon',
      level: 'A1',
      explanationStyle: 'detailed-tr',
      targetLanguage: 'Deutsch',
      topicTitle: 'Alfabe',
      grammarTargets: [],
      vocabTargets: [],
      history: [],
    },
    geminiApiKey: 'test-gemini-key',
    anthropicApiKey: '',
    fetchImpl: mockFetch,
  });

  assert.match(calledUrl, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-4-neon:generateContent/u);
  assert.equal(out.providerUsed, 'gemini');
  assert.equal(out.result.title, 'A1 Ders');
});

test('runLearningTextTask routes to Claude Messages API with anthropic-version header', async () => {
  let capturedHeaders = null;
  const mockFetch = async (_url, init) => {
    capturedHeaders = init.headers;
    return okJsonResponse({
      content: [
        {
          type: 'text',
          text: '```json\n{"overallScore":88,"cefrEstimate":"B1","summaryTr":"Harika"}\n```',
        },
      ],
    });
  };

  const out = await runLearningTextTask({
    input: {
      action: 'evaluate-writing',
      provider: 'claude',
      model: 'claude-sonnet-5-5',
      level: 'B1',
      explanationStyle: 'detailed-tr',
      targetLanguage: 'Deutsch',
      topicTitle: 'Nebensätze',
      grammarTargets: [],
      vocabTargets: [],
      userText: 'Ich lerne Deutsch, weil ich in Berlin studieren möchte.',
      history: [],
    },
    geminiApiKey: '',
    anthropicApiKey: 'test-claude-key',
    fetchImpl: mockFetch,
  });

  assert.equal(capturedHeaders['anthropic-version'], '2023-06-01');
  assert.equal(capturedHeaders['x-api-key'], 'test-claude-key');
  assert.equal(out.providerUsed, 'claude');
  assert.equal(out.result.overallScore, 88);
});

test('runLearningSpeechEvaluation uses Hybrid Gemini Audio + Claude Coaching when configured', async () => {
  const urls = [];
  const mockFetch = async (url) => {
    urls.push(String(url));
    if (String(url).includes('generativelanguage.googleapis.com')) {
      return okJsonResponse({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    mode: 'gemini-audio',
                    transcriptDe: 'Ich heiße Ahmet.',
                    overallScore: 80,
                    pronunciationScore: 84,
                    fluencyScore: 82,
                    grammarScore: 74,
                    phoneticIssues: [],
                    grammarFeedbackTr: 'Gemini note',
                    correctedGerman: 'Ich heiße Ahmet.',
                    nextReplyDe: 'Freut mich!',
                    nextReplyTr: 'Memnun oldum!',
                    acousticMeasured: true,
                  }),
                },
              ],
            },
          },
        ],
      });
    }
    return okJsonResponse({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            grammarScore: 90,
            grammarFeedbackTr: 'Claude koçluk açıklaması',
            correctedGerman: 'Ich heiße Ahmet.',
            nextReplyDe: 'Freut mich sehr, Ahmet!',
            nextReplyTr: 'Çok memnun oldum, Ahmet!',
          }),
        },
      ],
    });
  };

  const result = await runLearningSpeechEvaluation({
    input: {
      action: 'evaluate-speech',
      level: 'A1',
      explanationStyle: 'detailed-tr',
      provider: 'claude',
      hybridClaudeCoaching: true,
      geminiModel: 'gemini-4-neon',
      claudeModel: 'claude-sonnet-5-5',
      audioBase64: 'UklGRg==',
      audioMimeType: 'audio/wav',
      history: [],
    },
    geminiApiKey: 'g-key',
    anthropicApiKey: 'c-key',
    fetchImpl: mockFetch,
  });

  assert.equal(urls.length, 2);
  assert.equal(result.mode, 'hybrid-gemini-claude');
  assert.equal(result.acousticMeasured, true);
  assert.equal(result.grammarFeedbackTr, 'Claude koçluk açıklaması');
});

test('callGeminiTts wraps raw PCM audio into a valid RIFF WAV payload', async () => {
  const pcm = Buffer.from([0x01, 0x00, 0x02, 0x00]);
  const mockFetch = async () =>
    okJsonResponse({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/L16;rate=24000',
                  data: pcm.toString('base64'),
                },
              },
            ],
          },
        },
      ],
    });

  const audio = await callGeminiTts({
    apiKey: 'g-key',
    model: 'gemini-3.8-flash-tts',
    text: 'Hallo Welt',
    fetchImpl: mockFetch,
  });

  const decoded = Buffer.from(audio.audioBase64, 'base64');
  assert.equal(audio.mimeType, 'audio/wav');
  assert.equal(decoded.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(decoded.byteLength, 44 + pcm.byteLength);

  const wrapped = wrapPcm16ToWav(pcm, 16000, 1);
  assert.equal(wrapped.subarray(8, 12).toString('ascii'), 'WAVE');
});

test('runLearningTextTask fails clearly when API key is missing', async () => {
  await assert.rejects(
    () =>
      runLearningTextTask({
        input: {
          action: 'teach-lesson',
          provider: 'claude',
          model: 'claude-sonnet-5-5',
          level: 'A1',
          explanationStyle: 'detailed-tr',
          targetLanguage: 'Deutsch',
          grammarTargets: [],
          vocabTargets: [],
          history: [],
        },
        geminiApiKey: '',
        anthropicApiKey: '',
      }),
    AiProviderError,
  );
});
