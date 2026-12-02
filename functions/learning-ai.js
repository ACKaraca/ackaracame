const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const CLAUDE_ENDPOINT = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

export class AiProviderError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AiProviderError';
    this.code = code;
  }
}

export const extractJsonFromText = (rawText) => {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new AiProviderError('invalid-response', 'AI model returned an empty response.');
  }
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/iu);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new AiProviderError('invalid-response', 'AI model returned malformed JSON.');
  }
};

/** Wraps raw 16-bit mono PCM bytes into a standard 44-byte RIFF/WAVE header. */
export const wrapPcm16ToWav = (pcmBuffer, sampleRate = 24000, channels = 1) => {
  const dataSize = pcmBuffer.byteLength;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
};

export const callGeminiJson = async ({
  apiKey,
  model = 'gemini-4-neon',
  systemPrompt,
  userParts,
  temperature = 0.4,
  fetchImpl = fetch,
}) => {
  if (!apiKey) {
    throw new AiProviderError('failed-precondition', 'GEMINI_API_KEY is not configured.');
  }

  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: userParts }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
      },
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.error?.message || `Gemini HTTP ${response.status}`;
    throw new AiProviderError('unavailable', `Gemini request failed: ${detail}`);
  }

  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  return extractJsonFromText(text);
};

export const callClaudeJson = async ({
  apiKey,
  model = 'claude-sonnet-5-5',
  systemPrompt,
  userPrompt,
  maxTokens = 4096,
  temperature = 0.4,
  fetchImpl = fetch,
}) => {
  if (!apiKey) {
    throw new AiProviderError('failed-precondition', 'ANTHROPIC_API_KEY is not configured.');
  }

  const response = await fetchImpl(CLAUDE_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature,
      system: `${systemPrompt}\n\nIMPORTANT: Return ONLY valid JSON with no markdown commentary outside JSON.`,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.error?.message || `Claude HTTP ${response.status}`;
    throw new AiProviderError('unavailable', `Claude request failed: ${detail}`);
  }

  const text = payload?.content
    ?.filter((block) => block.type === 'text')
    .map((block) => block.text || '')
    .join('')
    .trim();

  return extractJsonFromText(text);
};

export const callGeminiTts = async ({
  apiKey,
  model = 'gemini-3.8-flash-tts',
  text,
  voiceName = 'Kore',
  fetchImpl = fetch,
}) => {
  if (!apiKey) {
    throw new AiProviderError('failed-precondition', 'GEMINI_API_KEY is not configured for TTS.');
  }

  const tryModels = model === 'gemini-3.8-flash-tts'
    ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']
    : [model];

  let lastError = null;
  for (const candidateModel of tryModels) {
    const url = `${GEMINI_BASE_URL}/${encodeURIComponent(candidateModel)}:generateContent`;
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
        },
      }),
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      lastError = new AiProviderError(
        'unavailable',
        payload?.error?.message || `Gemini TTS HTTP ${response.status}`,
      );
      continue;
    }

    const inline = payload?.candidates?.[0]?.content?.parts?.find((part) => part.inlineData)?.inlineData;
    if (!inline?.data) {
      lastError = new AiProviderError('invalid-response', 'Gemini TTS returned no audio payload.');
      continue;
    }

    const rawBytes = Buffer.from(inline.data, 'base64');
    const isAlreadyWav = rawBytes.subarray(0, 4).toString('ascii') === 'RIFF';
    if (isAlreadyWav) {
      return {
        audioBase64: inline.data,
        mimeType: 'audio/wav',
        modelUsed: candidateModel,
      };
    }

    const rateMatch = String(inline.mimeType || '').match(/rate=(\d+)/u);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const wavBuffer = wrapPcm16ToWav(rawBytes, sampleRate, 1);
    return {
      audioBase64: wavBuffer.toString('base64'),
      mimeType: 'audio/wav',
      modelUsed: candidateModel,
    };
  }

  throw lastError || new AiProviderError('unavailable', 'Gemini TTS failed.');
};

const styleInstruction = (explanationStyle) => {
  if (explanationStyle === 'detailed-tr') {
    return 'Explanation style: DETAILED TURKISH FOR ABSOLUTE BEGINNER. Explain every grammar concept, ending, and word order rule clearly in Turkish assuming zero prior German knowledge. Contrast Turkish (SOV, agglutinative, no gender) and English (L2 false friends) with German (V2/Satzklammer, der/die/das, cases).';
  }
  if (explanationStyle === 'gradual-de') {
    return 'Explanation style: GRADUAL BILINGUAL. Give explanations mostly in clear simple German matching the CEFR level, with concise Turkish notes for difficult grammar contrasts.';
  }
  return 'Explanation style: GERMAN IMMERSION. Conduct explanations in academic/natural German matching CEFR level, using Turkish only where a direct translation or Turkish L1 trap note is requested.';
};

const buildTextTaskPrompts = (input) => {
  const baseSystem = [
    `You are an elite personal language tutor teaching ${input.targetLanguage} to a native Turkish speaker (who also knows English) aiming to reach C1 (Goethe-Zertifikat C1 / TestDaF / DSH) for a Master's program in Germany.`,
    `Current target CEFR level: ${input.level}.`,
    styleInstruction(input.explanationStyle),
    'Always include articles (der/die/das) + plural forms for German nouns.',
    'Watch for Turkish-speaker interference traps: Schwa [ə], uvular R, ich/ach-Laut, z=[ts], V2 word order, Satzklammer, trennbare Verben, and English false friends (bekommen, aktuell, eventuell, Gymnasium, fast).',
  ].join(' ');

  const topic = input.topicTitle || `${input.level} Almanca Pratiği`;
  const grammar = input.grammarTargets.join(', ') || 'seviye grameri';
  const vocab = input.vocabTargets.join(', ') || 'temel kelimeler';

  switch (input.action) {
    case 'teach-lesson':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Create a comprehensive, step-by-step lesson for module "${topic}" at CEFR ${input.level}.
Focus grammar: ${grammar}. Focus vocabulary: ${vocab}.
Return valid JSON matching:
{
  "title": string,
  "level": "${input.level}",
  "overviewTr": string,
  "grammarRules": [{ "ruleTitle": string, "explanationTr": string, "turkishComparison": string, "formula": string }],
  "examples": [{ "de": string, "tr": string, "breakdown": string, "pronunciationTip": string }],
  "commonTrapsForTurkishSpeakers": [string],
  "miniQuiz": [{ "question": string, "options": [string, string, string, string], "correctIndex": 0|1|2|3, "explanationTr": string }]
}
Include 2-4 grammarRules, 4-6 examples, 3 traps, and 3-4 miniQuiz questions.`,
      };

    case 'generate-reading':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Generate an engaging CEFR ${input.level} German reading passage for topic "${topic}" (grammar: ${grammar}).
Length: A1 ~80-120 words, A2 ~130-180, B1 ~220-280, B2 ~320-400, C1 ~420-520 words (academic/Master's relevance for B2/C1).
Return valid JSON matching:
{
  "title": string,
  "level": "${input.level}",
  "passageDe": string,
  "glossVocabulary": [{ "word": string, "article": "der"|"die"|"das"|"none", "plural": string, "meaningTr": string }],
  "questions": [{ "questionDe": string, "questionTr": string, "options": [string, string, string, string], "correctIndex": 0|1|2|3, "explanationTr": string }]
}
Include 6-10 glossVocabulary items and 4 Goethe-style comprehension questions.`,
      };

    case 'grade-reading':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Given the German passage:\n"""\n${input.passageText || ''}\n"""\nAnd the learner's summary/answer:\n"""\n${input.userText || ''}\n"""\nEvaluate comprehension at CEFR ${input.level} and return JSON:
{
  "score": number (0-100),
  "feedbackTr": string,
  "missedDetails": [string],
  "modelAnswerDe": string
}`,
      };

    case 'generate-writing-prompt':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Create a Goethe-Zertifikat / TestDaF aligned writing task at CEFR ${input.level} for topic "${topic}".
Return JSON:
{
  "title": string,
  "promptDe": string,
  "promptTr": string,
  "requiredPointsTr": [string],
  "targetWordCount": number,
  "usefulRedemittel": [{ "de": string, "tr": string }]
}`,
      };

    case 'evaluate-writing':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Evaluate the learner's German writing at target CEFR ${input.level}.
Task prompt: ${input.promptText || topic}
Learner text:
"""
${input.userText || ''}
"""
Return JSON:
{
  "overallScore": number (0-100),
  "cefrEstimate": string,
  "taskCompletion": number (0-100),
  "grammarAccuracy": number (0-100),
  "vocabularyRange": number (0-100),
  "cohesion": number (0-100),
  "summaryTr": string,
  "corrections": [{ "original": string, "corrected": string, "ruleTr": string, "errorType": string }],
  "c1UpgradeDe": string,
  "suggestedVocabCards": [{ "word": string, "article": "der"|"die"|"das"|"none", "plural": string, "meaningTr": string, "exampleDe": string }]
}`,
      };

    case 'generate-listening':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Create a CEFR ${input.level} German listening script for topic "${topic}" suitable for TTS playback (clean spoken German without stage directions).
Return JSON:
{
  "title": string,
  "level": "${input.level}",
  "format": "monologue"|"dialogue",
  "transcriptDe": string,
  "translationTr": string,
  "dictationTargetDe": string,
  "questions": [{ "questionDe": string, "options": [string, string, string, string], "correctIndex": 0|1|2|3, "explanationTr": string }]
}
Make dictationTargetDe one clear representative sentence (8-18 words) from the script and provide 3-4 comprehension questions.`,
      };

    case 'lookup-word':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Analyze the German word/phrase "${input.word || ''}" in context: "${input.passageText?.slice(0, 500) || topic}" for a Turkish learner at ${input.level}.
Return JSON:
{
  "word": string,
  "baseForm": string,
  "article": "der"|"die"|"das"|"none",
  "plural": string,
  "partOfSpeech": string,
  "meaningTr": string,
  "exampleDe": string,
  "exampleTr": string,
  "phoneticHint": string
}`,
      };

    case 'tutor-chat': {
      const historyLines = input.history
        .map((turn) => `${turn.role === 'user' ? 'Öğrenci' : 'Öğretmen'}: ${turn.text}`)
        .join('\n');
      return {
        systemPrompt: baseSystem,
        userPrompt: `Continue this German tutoring/roleplay conversation at CEFR ${input.level}.
Topic: ${topic}. Scenario: ${input.promptText || 'Genel Almanca pratik ve soru-cevap'}.
Recent conversation:
${historyLines || '(Yeni sohbet)'}
Latest learner message: "${input.userText || ''}"
Reply encouragingly in German (matched to ${input.level}), gently correct any German mistakes in Turkish, and ask a natural follow-up question.
Return JSON:
{
  "replyDe": string,
  "replyTr": string,
  "corrections": [string],
  "followUpQuestionDe": string,
  "vocabHighlights": [{ "word": string, "article": "der"|"die"|"das"|"none", "meaningTr": string }]
}`,
      };
    }

    case 'generate-exam-drill':
      return {
        systemPrompt: baseSystem,
        userPrompt: `Create a realistic Goethe-Zertifikat ${input.level} mini exam drill focusing on "${topic}".
Return JSON:
{
  "examLevel": "${input.level}",
  "title": string,
  "readingSnippetDe": string,
  "questions": [{ "questionDe": string, "options": [string, string, string, string], "correctIndex": 0|1|2|3, "explanationTr": string }],
  "writingMiniTask": { "promptDe": string, "promptTr": string, "minWords": number },
  "speakingMiniTask": { "promptDe": string, "promptTr": string, "sampleStarterDe": string }
}`,
      };

    default:
      throw new AiProviderError('invalid-argument', `Unsupported action: ${input.action}`);
  }
};

export const runLearningTextTask = async ({
  input,
  geminiApiKey,
  anthropicApiKey,
  fetchImpl = fetch,
}) => {
  const { systemPrompt, userPrompt } = buildTextTaskPrompts(input);

  if (input.provider === 'claude') {
    const result = await callClaudeJson({
      apiKey: anthropicApiKey,
      model: input.model,
      systemPrompt,
      userPrompt,
      fetchImpl,
    });
    return { providerUsed: 'claude', modelUsed: input.model, result };
  }

  const result = await callGeminiJson({
    apiKey: geminiApiKey,
    model: input.model,
    systemPrompt,
    userParts: [{ text: userPrompt }],
    fetchImpl,
  });
  return { providerUsed: 'gemini', modelUsed: input.model, result };
};

export const runLearningSpeechEvaluation = async ({
  input,
  geminiApiKey,
  anthropicApiKey,
  fetchImpl = fetch,
}) => {
  const historySummary = input.history
    .map((turn) => `${turn.role}: ${turn.text}`)
    .join('\n');

  const baseSystem = [
    `You are a German pronunciation & speaking examiner (Goethe/TestDaF) for a native Turkish speaker at CEFR ${input.level}.`,
    styleInstruction(input.explanationStyle),
    'Pay close attention to Turkish L1 phonetic interference: Schwa [ə] reduction in -e/-er/-en, uvular R [ʁ], ich-Laut [ç] vs ach-Laut [x], z=[ts], sp/st=[ʃp/ʃt], umlauts ä/ö/ü, and long vs short vowels.',
  ].join(' ');

  // Text-only Claude fallback (explicitly marked acousticMeasured: false)
  if (!input.audioBase64) {
    const prompt = `Evaluate this transcribed/typed German speaking turn (NOTE: no raw audio was sent, evaluate grammar/vocabulary/naturalness only, set acousticMeasured: false).
Expected target phrase (if shadowing): ${input.expectedPhrase || '(free speaking)'}
Scenario: ${input.scenarioPrompt || '(general practice)'}
Recent turns:\n${historySummary || '(none)'}
Learner utterance: "${input.transcriptText}"
Return JSON:
{
  "mode": "claude-text-only",
  "transcriptDe": string,
  "overallScore": number (0-100),
  "pronunciationScore": 0,
  "fluencyScore": number (0-100),
  "grammarScore": number (0-100),
  "phoneticIssues": [],
  "grammarFeedbackTr": string,
  "correctedGerman": string,
  "nextReplyDe": string,
  "nextReplyTr": string,
  "acousticMeasured": false
}`;

    const result = input.provider === 'claude' && anthropicApiKey
      ? await callClaudeJson({
          apiKey: anthropicApiKey,
          model: input.claudeModel,
          systemPrompt: baseSystem,
          userPrompt: prompt,
          fetchImpl,
        })
      : await callGeminiJson({
          apiKey: geminiApiKey,
          model: input.geminiModel,
          systemPrompt: baseSystem,
          userParts: [{ text: prompt }],
          fetchImpl,
        });

    return { ...result, mode: 'claude-text-only', acousticMeasured: false };
  }

  // Native audio assessment via Gemini
  const audioPrompt = `Listen carefully to the learner's German audio recording.
Target CEFR level: ${input.level}.
Expected sentence (if shadowing, otherwise empty): ${input.expectedPhrase || '(free speech)'}
Scenario: ${input.scenarioPrompt || '(general speaking)'}
Recent conversation:\n${historySummary || '(start)'}
Transcribe exactly what the speaker actually said in German (including slips), assess real acoustic pronunciation, fluency, and grammar, and reply naturally to continue the conversation.
Return JSON:
{
  "mode": "gemini-audio",
  "transcriptDe": string,
  "overallScore": number (0-100),
  "pronunciationScore": number (0-100),
  "fluencyScore": number (0-100),
  "grammarScore": number (0-100),
  "phoneticIssues": [{ "targetSound": string, "heardIssue": string, "howToFixTr": string, "practiceWord": string }],
  "grammarFeedbackTr": string,
  "correctedGerman": string,
  "nextReplyDe": string,
  "nextReplyTr": string,
  "acousticMeasured": true
}`;

  const geminiEval = await callGeminiJson({
    apiKey: geminiApiKey,
    model: input.geminiModel,
    systemPrompt: baseSystem,
    userParts: [
      { text: audioPrompt },
      {
        inlineData: {
          mimeType: input.audioMimeType || 'audio/wav',
          data: input.audioBase64,
        },
      },
    ],
    temperature: 0.25,
    fetchImpl,
  });

  // Hybrid Mode: Gemini measured the audio; if Claude is active + configured + hybrid requested, refine grammar/pedagogy with Claude
  if (input.provider === 'claude' && input.hybridClaudeCoaching && anthropicApiKey) {
    const claudeCoach = await callClaudeJson({
      apiKey: anthropicApiKey,
      model: input.claudeModel,
      systemPrompt: baseSystem,
      userPrompt: `Gemini listened to the learner's German audio and produced this acoustic transcript and initial check:
Transcript: "${geminiEval.transcriptDe || ''}"
Pronunciation score: ${geminiEval.pronunciationScore ?? 0}
Phonetic issues detected: ${JSON.stringify(geminiEval.phoneticIssues || [])}
Expected phrase (if any): ${input.expectedPhrase || '(free speech)'}
Scenario: ${input.scenarioPrompt || '(general speaking)'}
Recent conversation:\n${historySummary || '(start)'}

Provide deep, crystal-clear Turkish-explanatory grammar & phrasing coaching and an engaging German reply to keep the speaking exercise flowing.
Return JSON:
{
  "grammarScore": number (0-100),
  "grammarFeedbackTr": string,
  "correctedGerman": string,
  "nextReplyDe": string,
  "nextReplyTr": string
}`,
      fetchImpl,
    });

    const pronScore = Number(geminiEval.pronunciationScore ?? 70);
    const fluScore = Number(geminiEval.fluencyScore ?? 70);
    const gramScore = Number(claudeCoach.grammarScore ?? geminiEval.grammarScore ?? 70);

    return {
      ...geminiEval,
      mode: 'hybrid-gemini-claude',
      grammarScore: gramScore,
      overallScore: Math.round((pronScore + fluScore + gramScore) / 3),
      grammarFeedbackTr: claudeCoach.grammarFeedbackTr || geminiEval.grammarFeedbackTr,
      correctedGerman: claudeCoach.correctedGerman || geminiEval.correctedGerman,
      nextReplyDe: claudeCoach.nextReplyDe || geminiEval.nextReplyDe,
      nextReplyTr: claudeCoach.nextReplyTr || geminiEval.nextReplyTr,
      acousticMeasured: true,
    };
  }

  return {
    ...geminiEval,
    mode: 'gemini-audio',
    acousticMeasured: true,
  };
};
