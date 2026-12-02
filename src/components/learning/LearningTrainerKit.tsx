import { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Brain,
  Check,
  GitCompare,
  Headphones,
  Loader2,
  Mic,
  PenTool,
  Plus,
  Save,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { sanitizeSlug } from '../../domain/content';
import {
  CLAUDE_TEXT_MODELS,
  GEMINI_TEXT_MODELS,
  calculateSm2Review,
  type AiLessonPayload,
  type AiListeningPayload,
  type AiProvider,
  type AiProviderStatus,
  type AiReadingPayload,
  type AiSpeechAssessment,
  type AiTutorTurn,
  type AiWordLookup,
  type AiWritingFeedback,
  type CefrLevel,
  type ConversationTurn,
  type GermanArticle,
  type LearningConversation,
  type LearningDocument,
  type LearningItem,
  type LearningSkill,
  type LearningTrack,
  type LearningVocabCard,
  type Sm2Quality,
} from '../../domain/learning';
import {
  AbComparisonGrid,
  type AbComparison,
  type AbSideResult,
} from './AbComparisonGrid';
import {
  isBrowserSpeechRecognitionSupported,
  playBase64Audio,
  speakGermanFallback,
  startBrowserDictation,
  type AudioPlaybackController,
} from '../../lib/audio/speechPlayer';
import {
  isMicrophoneRecordingSupported,
  startAudioRecorder,
  type ActiveAudioRecorder,
} from '../../lib/audio/wavRecorder';
import {
  invokeLearningAiTask,
  invokeLearningSpeechEval,
  invokeLearningTts,
} from '../../lib/firebase/learningRepository';

type KitMode = 'lesson' | 'reading' | 'writing' | 'listening' | 'speaking' | 'srs';

interface LearningTrainerKitProps {
  track: Pick<
    LearningTrack,
    | 'slug'
    | 'targetLanguage'
    | 'currentLevel'
    | 'explanationStyle'
    | 'aiProvider'
    | 'geminiModel'
    | 'claudeModel'
    | 'hybridSpeakingMode'
  >;
  activeItem: LearningItem | null;
  vocabCards: readonly LearningVocabCard[];
  isOwner: boolean;
  aiStatus: AiProviderStatus | null;
  onUpdateTrack?: (patch: Partial<LearningTrack>) => Promise<void>;
  onUpdateItemMastery?: (item: LearningItem, score: number) => Promise<void>;
  onSaveDocument?: (doc: LearningDocument) => Promise<void>;
  onSaveConversation?: (conv: LearningConversation) => Promise<void>;
  onSaveVocabCard?: (card: LearningVocabCard) => Promise<void>;
  onRecordPracticeSession?: (skill: LearningSkill, minutes: number, xp: number) => Promise<void>;
}

const currentEpochMs = () => Date.now();

const articleClass = (article: GermanArticle) => {
  if (article === 'der') return 'article-der';
  if (article === 'die') return 'article-die';
  if (article === 'das') return 'article-das';
  return '';
};

interface WritingPromptData {
  title: string;
  promptDe: string;
  promptTr: string;
  requiredPointsTr: string[];
  targetWordCount: number;
  usefulRedemittel: Array<{ de: string; tr: string }>;
}

export const LearningTrainerKit = ({
  track,
  activeItem,
  vocabCards,
  isOwner,
  aiStatus,
  onUpdateTrack,
  onUpdateItemMastery,
  onSaveDocument,
  onSaveConversation,
  onSaveVocabCard,
  onRecordPracticeSession,
}: LearningTrainerKitProps) => {
  const [kitMode, setKitMode] = useState<KitMode>('lesson');
  const [providerAOverride, setProviderAOverride] = useState<AiProvider | null>(null);
  const [modelAOverride, setModelAOverride] = useState<string | null>(null);
  const [abMode, setAbMode] = useState(false);
  const [providerBOverride, setProviderBOverride] = useState<AiProvider | null>(null);
  const [modelBOverride, setModelBOverride] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Lesson state
  const [lesson, setLesson] = useState<AiLessonPayload | null>(null);
  const [lessonAb, setLessonAb] = useState<AbComparison<AiLessonPayload> | null>(null);
  const [lessonAnswers, setLessonAnswers] = useState<Record<number, number>>({});

  // Reading state
  const [reading, setReading] = useState<AiReadingPayload | null>(null);
  const [readingAb, setReadingAb] = useState<AbComparison<AiReadingPayload> | null>(null);
  const [readingAnswers, setReadingAnswers] = useState<Record<number, number>>({});
  const [wordLookup, setWordLookup] = useState<AiWordLookup | null>(null);

  // Writing state
  const [writingPrompt, setWritingPrompt] = useState<WritingPromptData | null>(null);
  const [writingText, setWritingText] = useState('');
  const [writingFeedback, setWritingFeedback] = useState<AiWritingFeedback | null>(null);
  const [writingAb, setWritingAb] = useState<AbComparison<AiWritingFeedback> | null>(null);
  const [writingProviderUsed, setWritingProviderUsed] = useState<AiProvider | null>(null);

  // Listening state
  const [listening, setListening] = useState<AiListeningPayload | null>(null);
  const [listeningAb, setListeningAb] = useState<AbComparison<AiListeningPayload> | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [listeningAnswers, setListeningAnswers] = useState<Record<number, number>>({});
  const [dictationInput, setDictationInput] = useState('');
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsAudio, setTtsAudio] = useState<{ base64: string; mimeType: string } | null>(null);
  const playbackRef = useRef<AudioPlaybackController | null>(null);

  // Speaking & Tutor chat state
  const [speakingType, setSpeakingType] = useState<'shadowing' | 'roleplay'>('shadowing');
  const [shadowTarget, setShadowTarget] = useState(
    'Guten Tag! Ich lerne jeden Tag Deutsch, weil ich in Deutschland meinen Master machen möchte.',
  );
  const [scenarioPrompt, setScenarioPrompt] = useState(
    'Üniversite kayıt ofisinde veya kampüste kendini tanıtma ve ders programı hakkında soru sorma.',
  );
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recLevel, setRecLevel] = useState(0);
  const [speechEval, setSpeechEval] = useState<AiSpeechAssessment | null>(null);
  const [manualTranscript, setManualTranscript] = useState('');
  const [speakingTurns, setSpeakingTurns] = useState<ConversationTurn[]>([]);
  const [tutorAb, setTutorAb] = useState<AbComparison<AiTutorTurn> | null>(null);
  const [pendingTutorUserMsg, setPendingTutorUserMsg] = useState('');
  const recorderRef = useRef<ActiveAudioRecorder | null>(null);
  const dictationStopRef = useRef<(() => void) | null>(null);

  // SRS state
  const [srsNowMs, setSrsNowMs] = useState(currentEpochMs);
  const [srsIndex, setSrsIndex] = useState(0);
  const [srsFlipped, setSrsFlipped] = useState(false);
  const [drillCardIndex, setDrillCardIndex] = useState(0);
  const [drillResult, setDrillResult] = useState<string | null>(null);
  const [newWordDe, setNewWordDe] = useState('');
  const [newWordArticle, setNewWordArticle] = useState<GermanArticle>('der');
  const [newWordPlural, setNewWordPlural] = useState('');
  const [newWordTr, setNewWordTr] = useState('');
  const [newWordEx, setNewWordEx] = useState('');

  const geminiModels = aiStatus?.geminiTextModels.length ? aiStatus.geminiTextModels : GEMINI_TEXT_MODELS;
  const claudeModels = aiStatus?.claudeTextModels.length ? aiStatus.claudeTextModels : CLAUDE_TEXT_MODELS;
  const modelsForProvider = (provider: AiProvider) =>
    provider === 'claude' ? claudeModels : geminiModels;

  const activeProvider: AiProvider = providerAOverride ?? track.aiProvider;
  const defaultModelFor = (provider: AiProvider) => {
    const preferred = provider === 'claude' ? track.claudeModel : track.geminiModel;
    const list = modelsForProvider(provider);
    return list.includes(preferred) ? preferred : (list[0] ?? preferred);
  };
  const activeModel =
    modelAOverride && modelsForProvider(activeProvider).includes(modelAOverride)
      ? modelAOverride
      : defaultModelFor(activeProvider);

  const providerB: AiProvider =
    providerBOverride ?? (activeProvider === 'gemini' ? 'claude' : 'gemini');
  const modelB =
    modelBOverride && modelsForProvider(providerB).includes(modelBOverride)
      ? modelBOverride
      : defaultModelFor(providerB);

  const targetLevel: CefrLevel = activeItem?.level ?? track.currentLevel;

  const baseTaskPayload = {
    provider: activeProvider,
    model: activeModel,
    level: targetLevel,
    explanationStyle: track.explanationStyle,
    targetLanguage: track.targetLanguage,
    topicTitle: activeItem?.title ?? `${targetLevel} Almanca Çalışma`,
    grammarTargets: activeItem?.grammarTargets ?? [],
    vocabTargets: activeItem?.vocabTargets ?? [],
  };

  const runAbPair = async <T,>(
    extraPayload: Omit<Parameters<typeof invokeLearningAiTask>[0], 'provider' | 'model' | 'level' | 'explanationStyle' | 'targetLanguage' | 'topicTitle' | 'grammarTargets' | 'vocabTargets'>,
  ): Promise<AbComparison<T>> => {
    const runSide = async (
      slot: 'A' | 'B',
      provider: AiProvider,
      model: string,
    ): Promise<AbSideResult<T>> => {
      const startedAt = currentEpochMs();
      try {
        const res = await invokeLearningAiTask<T>({
          ...baseTaskPayload,
          ...extraPayload,
          provider,
          model,
        });
        return {
          slot,
          provider,
          model: res.modelUsed || model,
          latencyMs: Math.max(1, currentEpochMs() - startedAt),
          data: res.result,
        };
      } catch (err) {
        return {
          slot,
          provider,
          model,
          latencyMs: Math.max(1, currentEpochMs() - startedAt),
          error: err instanceof Error ? err.message : 'Model yanıt veremedi.',
        };
      }
    };

    const [a, b] = await Promise.all([
      runSide('A', activeProvider, activeModel),
      runSide('B', providerB, modelB),
    ]);
    return { a, b };
  };

  const modelSettingsDiffer =
    activeProvider !== track.aiProvider
    || (activeProvider === 'gemini' && activeModel !== track.geminiModel)
    || (activeProvider === 'claude' && activeModel !== track.claudeModel);

  const handlePersistModelDefault = async () => {
    if (!onUpdateTrack) return;
    await onUpdateTrack({
      aiProvider: activeProvider,
      ...(activeProvider === 'gemini' ? { geminiModel: activeModel } : { claudeModel: activeModel }),
    });
    setNoticeMsg(`Varsayılan model güncellendi: ${activeProvider} / ${activeModel}`);
  };

  const runTask = async <T,>(fn: () => Promise<T>) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setBusy(true);
    try {
      return await fn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const addVocabCard = async (input: {
    word: string;
    article: GermanArticle;
    plural?: string;
    meaningTr: string;
    exampleDe: string;
    exampleTr?: string;
    phoneticHint?: string;
  }) => {
    if (!onSaveVocabCard) return;
    const id = `vocab-${sanitizeSlug(input.word).slice(0, 40) || 'wort'}-${Date.now().toString(36)}`;
    await onSaveVocabCard({
      id,
      trackSlug: track.slug,
      level: targetLevel,
      article: input.article,
      word: input.word,
      plural: input.plural || undefined,
      meaningTr: input.meaningTr,
      exampleDe: input.exampleDe,
      exampleTr: input.exampleTr || undefined,
      phoneticHint: input.phoneticHint || undefined,
      tags: [targetLevel],
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      dueAt: new Date().toISOString(),
    });
    setNoticeMsg(`"${input.word}" kelime kartlarına eklendi.`);
  };

  const handleGenerateLesson = () =>
    runTask(async () => {
      if (abMode) {
        const ab = await runAbPair<AiLessonPayload>({ action: 'teach-lesson' });
        const first = ab.a.data ?? ab.b.data ?? null;
        setLessonAb({ ...ab, selectedSlot: ab.a.data ? 'A' : ab.b.data ? 'B' : undefined });
        setLesson(first);
        setLessonAnswers({});
        if (first) await onRecordPracticeSession?.('grammar', 15, 25);
        return;
      }
      const res = await invokeLearningAiTask<AiLessonPayload>({
        ...baseTaskPayload,
        action: 'teach-lesson',
      });
      setLessonAb(null);
      setLesson(res.result);
      setLessonAnswers({});
      await onRecordPracticeSession?.('grammar', 15, 25);
    });

  const handleGenerateReading = () =>
    runTask(async () => {
      if (abMode) {
        const ab = await runAbPair<AiReadingPayload>({ action: 'generate-reading' });
        const first = ab.a.data ?? ab.b.data ?? null;
        setReadingAb({ ...ab, selectedSlot: ab.a.data ? 'A' : ab.b.data ? 'B' : undefined });
        setReading(first);
        setReadingAnswers({});
        setWordLookup(null);
        return;
      }
      const res = await invokeLearningAiTask<AiReadingPayload>({
        ...baseTaskPayload,
        action: 'generate-reading',
      });
      setReadingAb(null);
      setReading(res.result);
      setReadingAnswers({});
      setWordLookup(null);
    });

  const handleWordClick = (rawWord: string) => {
    const clean = rawWord.replace(/[.,!?;:()"'„“»«]/g, '').trim();
    if (!clean || !isOwner) return;
    void runTask(async () => {
      const res = await invokeLearningAiTask<AiWordLookup>({
        ...baseTaskPayload,
        action: 'lookup-word',
        word: clean,
        passageText: reading?.passageDe ?? '',
      });
      setWordLookup(res.result);
    });
  };

  const handleGenerateWritingPrompt = () =>
    runTask(async () => {
      const res = await invokeLearningAiTask<WritingPromptData>({
        ...baseTaskPayload,
        action: 'generate-writing-prompt',
      });
      setWritingPrompt(res.result);
      setWritingFeedback(null);
    });

  const handleEvaluateWriting = () =>
    runTask(async () => {
      if (abMode) {
        const ab = await runAbPair<AiWritingFeedback>({
          action: 'evaluate-writing',
          promptText: writingPrompt?.promptDe ?? activeItem?.title,
          userText: writingText,
        });
        const chosen = ab.a.data ? ab.a : ab.b.data ? ab.b : null;
        setWritingAb({ ...ab, selectedSlot: chosen?.slot });
        setWritingFeedback(chosen?.data ?? null);
        setWritingProviderUsed(chosen?.provider ?? activeProvider);
        if (chosen?.data) {
          await onRecordPracticeSession?.(
            'writing',
            20,
            Math.max(20, Math.round(chosen.data.overallScore / 2)),
          );
          if (activeItem && onUpdateItemMastery) {
            await onUpdateItemMastery(activeItem, chosen.data.overallScore);
          }
        }
        return;
      }
      const res = await invokeLearningAiTask<AiWritingFeedback>({
        ...baseTaskPayload,
        action: 'evaluate-writing',
        promptText: writingPrompt?.promptDe ?? activeItem?.title,
        userText: writingText,
      });
      setWritingAb(null);
      setWritingFeedback(res.result);
      setWritingProviderUsed(res.providerUsed);
      await onRecordPracticeSession?.('writing', 20, Math.max(20, Math.round(res.result.overallScore / 2)));
      if (activeItem && onUpdateItemMastery) {
        await onUpdateItemMastery(activeItem, res.result.overallScore);
      }
    });

  const handleSaveWritingDoc = async () => {
    if (!onSaveDocument || !writingText.trim()) return;
    const nowIso = new Date().toISOString();
    await onSaveDocument({
      id: `writing-${sanitizeSlug(activeItem?.title ?? targetLevel).slice(0, 32)}-${Date.now().toString(36)}`,
      trackSlug: track.slug,
      title: writingPrompt?.title || `${targetLevel} Yazma Çalışması`,
      kind: 'writing-practice',
      level: targetLevel,
      itemId: activeItem?.id,
      prompt: writingPrompt?.promptDe,
      content: writingText.trim(),
      aiFeedback: writingFeedback
        ? `${writingFeedback.summaryTr}\n\nC1 Önerisi:\n${writingFeedback.c1UpgradeDe}`
        : undefined,
      score: writingFeedback?.overallScore,
      providerUsed: writingProviderUsed ?? activeProvider,
      tags: [targetLevel, 'writing'],
      isPublic: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setNoticeMsg('Yazı çalışması Dökümanlarım kasasına GİZLİ (🔒) olarak kaydedildi.');
  };

  const handleGenerateListening = () =>
    runTask(async () => {
      if (abMode) {
        const ab = await runAbPair<AiListeningPayload>({ action: 'generate-listening' });
        const first = ab.a.data ?? ab.b.data ?? null;
        setListeningAb({ ...ab, selectedSlot: ab.a.data ? 'A' : ab.b.data ? 'B' : undefined });
        setListening(first);
        setTtsAudio(null);
        setShowTranscript(false);
        setListeningAnswers({});
        setDictationInput('');
        return;
      }
      const res = await invokeLearningAiTask<AiListeningPayload>({
        ...baseTaskPayload,
        action: 'generate-listening',
      });
      setListeningAb(null);
      setListening(res.result);
      setTtsAudio(null);
      setShowTranscript(false);
      setListeningAnswers({});
      setDictationInput('');
    });

  const handlePlayListening = async (textToSpeak: string) => {
    playbackRef.current?.stop();
    if (!isOwner || !aiStatus?.geminiConfigured) {
      speakGermanFallback(textToSpeak, ttsRate);
      return;
    }

    if (ttsAudio && textToSpeak === listening?.transcriptDe) {
      playbackRef.current = playBase64Audio(ttsAudio.base64, ttsAudio.mimeType, { rate: ttsRate });
      return;
    }

    const result = await runTask(async () =>
      invokeLearningTts({
        action: 'tts',
        level: targetLevel,
        explanationStyle: track.explanationStyle,
        text: textToSpeak,
        voiceName: 'Kore',
      }),
    );

    if (result) {
      if (textToSpeak === listening?.transcriptDe) {
        setTtsAudio({ base64: result.audioBase64, mimeType: result.mimeType });
      }
      playbackRef.current = playBase64Audio(result.audioBase64, result.mimeType, { rate: ttsRate });
    } else {
      speakGermanFallback(textToSpeak, ttsRate);
    }
  };

  const submitSpeechAssessment = async (payload: {
    audioBase64?: string;
    audioMimeType?: string;
    transcriptText?: string;
  }) => {
    const assessment = await runTask(async () =>
      invokeLearningSpeechEval({
        action: 'evaluate-speech',
        level: targetLevel,
        explanationStyle: track.explanationStyle,
        provider: activeProvider,
        hybridClaudeCoaching: track.hybridSpeakingMode,
        geminiModel: activeProvider === 'gemini' ? activeModel : track.geminiModel,
        claudeModel: activeProvider === 'claude' ? activeModel : track.claudeModel,
        expectedPhrase: speakingType === 'shadowing' ? shadowTarget : undefined,
        scenarioPrompt: speakingType === 'roleplay' ? scenarioPrompt : undefined,
        history: speakingTurns.slice(-8).map((t) => ({ role: t.role, text: t.text })),
        ...payload,
      }),
    );

    if (!assessment) return;
    setSpeechEval(assessment);

    const nowIso = new Date().toISOString();
    setSpeakingTurns((prev) => [
      ...prev,
      {
        role: 'user',
        text: assessment.transcriptDe || payload.transcriptText || '(Ses kaydı)',
        pronunciationScore: assessment.acousticMeasured ? assessment.pronunciationScore : undefined,
        timestamp: nowIso,
      },
      {
        role: 'assistant',
        text: assessment.nextReplyDe,
        translationTr: assessment.nextReplyTr,
        corrections: assessment.correctedGerman ? [assessment.correctedGerman] : [],
        timestamp: nowIso,
      },
    ]);

    await onRecordPracticeSession?.('speaking', 10, Math.max(15, Math.round(assessment.overallScore / 3)));
    if (activeItem && onUpdateItemMastery) {
      await onUpdateItemMastery(activeItem, assessment.overallScore);
    }
  };

  const handleToggleRecording = async () => {
    if (recording && recorderRef.current) {
      setRecording(false);
      try {
        const wav = await recorderRef.current.stop();
        recorderRef.current = null;
        setRecLevel(0);
        await submitSpeechAssessment({
          audioBase64: wav.base64,
          audioMimeType: wav.mimeType,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Ses işlenemedi.');
      }
      return;
    }

    setErrorMsg(null);
    try {
      setRecSeconds(0);
      const activeRec = await startAudioRecorder({
        onLevel: setRecLevel,
        onTick: setRecSeconds,
        onAutoStop: (wav) => {
          setRecording(false);
          recorderRef.current = null;
          void submitSpeechAssessment({ audioBase64: wav.base64, audioMimeType: wav.mimeType });
        },
        onError: (err) => {
          setRecording(false);
          setErrorMsg(err.message);
        },
      });
      recorderRef.current = activeRec;
      setRecording(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Mikrofon açılamadı.');
    }
  };

  const handleSaveConversation = async () => {
    if (!onSaveConversation || !speakingTurns.length) return;
    const nowIso = new Date().toISOString();
    const scores = speakingTurns
      .map((t) => t.pronunciationScore)
      .filter((s): s is number => typeof s === 'number');
    const avg = scores.length
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : speechEval?.overallScore;

    await onSaveConversation({
      id: `conv-${sanitizeSlug(activeItem?.title ?? targetLevel).slice(0, 30)}-${Date.now().toString(36)}`,
      trackSlug: track.slug,
      title: `${targetLevel} ${speakingType === 'shadowing' ? 'Telaffuz' : 'Rol Yapma'} Oturumu`,
      mode: speakingType === 'shadowing' ? 'shadowing' : 'roleplay',
      level: targetLevel,
      itemId: activeItem?.id,
      providerUsed: speechEval?.mode || activeProvider,
      turns: speakingTurns,
      summaryFeedback: speechEval?.grammarFeedbackTr,
      averageScore: avg,
      isPublic: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setNoticeMsg('Konuşma oturumu Konuşmalarım kasasına GİZLİ (🔒) olarak kaydedildi.');
  };

  const handleTutorQuickReply = () =>
    runTask(async () => {
      const userMessage = manualTranscript.trim();
      if (!userMessage) return;
      if (abMode) {
        const ab = await runAbPair<AiTutorTurn>({
          action: 'tutor-chat',
          promptText: scenarioPrompt,
          userText: userMessage,
          history: speakingTurns.slice(-8).map((t) => ({ role: t.role, text: t.text })),
        });
        setPendingTutorUserMsg(userMessage);
        setTutorAb(ab);
        return;
      }
      const res = await invokeLearningAiTask<AiTutorTurn>({
        ...baseTaskPayload,
        action: 'tutor-chat',
        promptText: scenarioPrompt,
        userText: userMessage,
        history: speakingTurns.slice(-8).map((t) => ({ role: t.role, text: t.text })),
      });
      const nowIso = new Date().toISOString();
      setTutorAb(null);
      setSpeakingTurns((prev) => [
        ...prev,
        { role: 'user', text: userMessage, timestamp: nowIso },
        {
          role: 'assistant',
          text: `${res.result.replyDe} ${res.result.followUpQuestionDe}`,
          translationTr: res.result.replyTr,
          corrections: res.result.corrections,
          timestamp: nowIso,
        },
      ]);
      setManualTranscript('');
    });

  const handleAdoptTutorAb = (side: AbSideResult<AiTutorTurn>) => {
    if (!side.data) return;
    const nowIso = new Date().toISOString();
    setSpeakingTurns((prev) => [
      ...prev,
      { role: 'user', text: pendingTutorUserMsg || manualTranscript.trim(), timestamp: nowIso },
      {
        role: 'assistant',
        text: `${side.data!.replyDe} ${side.data!.followUpQuestionDe}`,
        translationTr: side.data!.replyTr,
        corrections: side.data!.corrections,
        timestamp: nowIso,
      },
    ]);
    setTutorAb((prev) => (prev ? { ...prev, selectedSlot: side.slot } : null));
    setManualTranscript('');
    setPendingTutorUserMsg('');
    setNoticeMsg(`Model ${side.slot} (${side.model}) yanıtı sohbete eklendi.`);
  };

  const dueVocab = vocabCards.filter((c) => Date.parse(c.dueAt) <= srsNowMs);
  const reviewQueue = dueVocab.length ? dueVocab : vocabCards;
  const currentCard = reviewQueue[srsIndex % Math.max(1, reviewQueue.length)];
  const nounCards = vocabCards.filter((c) => c.article !== 'none');
  const drillCard = nounCards[drillCardIndex % Math.max(1, nounCards.length)];

  const handleSm2Grade = async (quality: Sm2Quality) => {
    if (!currentCard || !onSaveVocabCard) return;
    const now = currentEpochMs();
    const next = calculateSm2Review(currentCard, quality, now);
    await onSaveVocabCard({ ...currentCard, ...next });
    setSrsNowMs(now);
    setSrsFlipped(false);
    setSrsIndex((prev) => prev + 1);
    await onRecordPracticeSession?.('vocab', 2, quality >= 3 ? 10 : 4);
  };

  const geminiAvailable = Boolean(aiStatus?.geminiConfigured);
  const claudeOnlySpeakingWarning =
    activeProvider === 'claude' && (!track.hybridSpeakingMode || !geminiAvailable);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {/* Active Module Context Banner + Direct Provider/Model Switcher & A/B Mode */}
      <section className="learning-panel">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.85rem' }}>
          <div>
            <span className="eyebrow">
              Aktif Modül · {activeItem ? `${activeItem.level} Ünite ${activeItem.unit}` : targetLevel}
            </span>
            <h2 style={{ margin: '0.2rem 0 0.25rem', fontSize: '1.3rem' }}>
              {activeItem?.title ?? 'Serbest Multimodal Çalışma'}
            </h2>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-soft)' }}>
              {activeItem?.grammarTargets.join(' · ') || 'Almanca A1–C1 tüm beceriler'}
            </p>
          </div>

          {!isOwner ? <span className="learning-pill">Saltokunur Önizleme</span> : null}
        </div>

        <div className="learning-model-bar" aria-label="AI Sağlayıcı, Model Seçici ve A/B Test Kontrolü">
          <div className="learning-model-slot learning-model-slot--a">
            <span className="learning-pill learning-pill--accent" style={{ padding: '0.15rem 0.5rem' }}>
              {abMode ? 'Model A' : 'Aktif Model'}
            </span>
            <select
              className="learning-select"
              aria-label="Model A sağlayıcı"
              value={activeProvider}
              onChange={(e) => {
                const nextProvider = e.target.value as AiProvider;
                setProviderAOverride(nextProvider);
                setModelAOverride(defaultModelFor(nextProvider));
              }}
            >
              <option value="gemini">Google Gemini</option>
              <option value="claude">Anthropic Claude</option>
            </select>
            <select
              className="learning-select"
              aria-label="Model A seçimi"
              value={activeModel}
              onChange={(e) => setModelAOverride(e.target.value)}
            >
              {modelsForProvider(activeProvider).map((modelId) => (
                <option key={modelId} value={modelId}>
                  {modelId}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className={`learning-btn learning-btn--sm${abMode ? ' learning-btn--signal' : ''}`}
            aria-pressed={abMode}
            onClick={() => setAbMode((prev) => !prev)}
          >
            <GitCompare size={14} /> {abMode ? 'A/B Modu Açık' : 'A/B Karşılaştır'}
          </button>

          {abMode ? (
            <div className="learning-model-slot learning-model-slot--b">
              <span className="learning-pill learning-pill--signal" style={{ padding: '0.15rem 0.5rem' }}>
                Model B
              </span>
              <select
                className="learning-select"
                aria-label="Model B sağlayıcı"
                value={providerB}
                onChange={(e) => {
                  const nextProvider = e.target.value as AiProvider;
                  setProviderBOverride(nextProvider);
                  setModelBOverride(defaultModelFor(nextProvider));
                }}
              >
                <option value="gemini">Google Gemini</option>
                <option value="claude">Anthropic Claude</option>
              </select>
              <select
                className="learning-select"
                aria-label="Model B seçimi"
                value={modelB}
                onChange={(e) => setModelBOverride(e.target.value)}
              >
                {modelsForProvider(providerB).map((modelId) => (
                  <option key={modelId} value={modelId}>
                    {modelId}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {isOwner && onUpdateTrack && modelSettingsDiffer ? (
            <button
              type="button"
              className="learning-btn learning-btn--sm"
              onClick={() => void handlePersistModelDefault()}
            >
              Varsayılan Kaydet
            </button>
          ) : null}
        </div>
      </section>

      {!isOwner ? (
        <div className="learning-notice">
          Ziyaretçi modundasınız. AI öğretici araçlarını, sesli telaffuz değerlendirmesini ve kişisel pratik kitini çalıştırmak için sağ üstten <strong>Sahip Girişi</strong> yapmanız gerekir; aşağıdaki kelime kartları ve örnek arayüz saltokunur görüntülenebilir.
        </div>
      ) : null}

      {errorMsg ? (
        <div className="learning-notice learning-notice--error" role="alert">
          {errorMsg}
        </div>
      ) : null}
      {noticeMsg ? (
        <div className="learning-notice" style={{ borderColor: 'var(--signal)', color: 'var(--signal)' }}>
          {noticeMsg}
        </div>
      ) : null}

      {/* 6 Mode Tabs */}
      <div className="learning-kit-tabs" role="tablist" aria-label="Eğitim Modülleri">
        {[
          { id: 'lesson', label: 'Sıfırdan Ders', icon: Sparkles },
          { id: 'reading', label: 'Okuma (Lesen)', icon: BookOpen },
          { id: 'writing', label: 'Yazma (Schreiben)', icon: PenTool },
          { id: 'listening', label: 'Dinleme (Hören)', icon: Headphones },
          { id: 'speaking', label: 'Konuşma & Telaffuz', icon: Mic },
          { id: 'srs', label: `Kelime & SRS (${dueVocab.length})`, icon: Brain },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={kitMode === tab.id}
              className={`learning-chip${kitMode === tab.id ? ' is-active' : ''}`}
              onClick={() => setKitMode(tab.id as KitMode)}
            >
              <Icon size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. LESSON TAB */}
      {kitMode === 'lesson' ? (
        <section className="learning-panel" style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0 }}>AI Öğretmen — Sıfırdan Detaylı Anlatım</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                Türkçe & İngilizce bilen biri için karşılaştırmalı kural anlatımı, telaffuz ipuçları ve kontrol testi.
              </p>
            </div>
            <button
              type="button"
              className="learning-btn learning-btn--primary"
              disabled={!isOwner || busy}
              onClick={handleGenerateLesson}
            >
              {busy ? <Loader2 size={16} /> : abMode ? <GitCompare size={16} /> : <Sparkles size={16} />}
              {abMode ? `A/B Dersi Anlat (${activeModel} vs ${modelB})` : `Dersi Anlat (${activeModel})`}
            </button>
          </div>

          {lessonAb ? (
            <AbComparisonGrid
              comparison={lessonAb}
              selectLabel="Bu Dersi Aktif Seç"
              onSelect={(side) => {
                if (!side.data) return;
                setLesson(side.data);
                setLessonAnswers({});
                setLessonAb((prev) => (prev ? { ...prev, selectedSlot: side.slot } : null));
              }}
              renderContent={(data) => (
                <>
                  <strong>{data.title} ({data.level})</strong>
                  <p style={{ margin: 0, fontSize: '0.88rem' }}>{data.overviewTr}</p>
                  {data.grammarRules.slice(0, 3).map((r, i) => (
                    <div key={i} className="learning-stat-card" style={{ padding: '0.7rem' }}>
                      <strong>{r.ruleTitle}</strong>
                      <code style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>{r.formula}</code>
                      <small>{r.explanationTr}</small>
                    </div>
                  ))}
                  {data.examples.slice(0, 2).map((ex, i) => (
                    <div key={i} style={{ fontSize: '0.84rem' }}>
                      <strong>{ex.de}</strong> — <span style={{ color: 'var(--ink-soft)' }}>{ex.tr}</span>
                    </div>
                  ))}
                </>
              )}
            />
          ) : null}

          {lesson ? (
            <div style={{ display: 'grid', gap: '1.1rem' }}>
              <div className="learning-notice">
                <strong>{lesson.title} ({lesson.level})</strong>
                <p style={{ margin: '0.4rem 0 0' }}>{lesson.overviewTr}</p>
              </div>

              <div className="learning-grid-2">
                {lesson.grammarRules.map((rule, idx) => (
                  <article key={idx} className="learning-stat-card">
                    <strong>{rule.ruleTitle}</strong>
                    <code style={{ fontSize: '0.82rem', color: 'var(--accent)' }}>{rule.formula}</code>
                    <p style={{ margin: 0, fontSize: '0.88rem' }}>{rule.explanationTr}</p>
                    <small style={{ color: 'var(--ink-soft)' }}>TR Karşılaştırma: {rule.turkishComparison}</small>
                  </article>
                ))}
              </div>

              <div>
                <h4 style={{ margin: '0 0 0.5rem' }}>Örnek Cümleler & Telaffuz</h4>
                <div style={{ display: 'grid', gap: '0.55rem' }}>
                  {lesson.examples.map((ex, idx) => (
                    <div key={idx} className="learning-schedule-item">
                      <div>
                        <strong>{ex.de}</strong>
                        <p>{ex.tr} · <em>{ex.breakdown}</em></p>
                        <small style={{ color: 'var(--signal)' }}>Telaffuz: {ex.pronunciationTip}</small>
                      </div>
                      <button
                        type="button"
                        className="learning-btn learning-btn--sm"
                        onClick={() => void handlePlayListening(ex.de)}
                      >
                        <Volume2 size={14} /> Dinle
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="learning-notice learning-notice--warn">
                <strong>Türkçe Konuşanlar İçin Kritik Tuzaklar:</strong>
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
                  {lesson.commonTrapsForTurkishSpeakers.map((trap, i) => (
                    <li key={i}>{trap}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 style={{ margin: '0 0 0.5rem' }}>Anlama Kontrolü (Mini Quiz)</h4>
                <div style={{ display: 'grid', gap: '0.75rem' }}>
                  {lesson.miniQuiz.map((q, qIdx) => {
                    const chosen = lessonAnswers[qIdx];
                    return (
                      <div key={qIdx} className="learning-stat-card">
                        <strong>{qIdx + 1}. {q.question}</strong>
                        <div className="learning-filter-group">
                          {q.options.map((opt, oIdx) => (
                            <button
                              key={oIdx}
                              type="button"
                              className={`learning-chip${chosen === oIdx ? ' is-active' : ''}`}
                              onClick={() => setLessonAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                        {chosen !== undefined ? (
                          <small style={{ color: chosen === q.correctIndex ? 'var(--signal)' : 'var(--danger)' }}>
                            {chosen === q.correctIndex ? 'Doğru! ' : 'Tekrar bak: '}
                            {q.explanationTr}
                          </small>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 2. READING TAB */}
      {kitMode === 'reading' ? (
        <section className="learning-panel" style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0 }}>Okuma (Lesen) & Tıkla-Öğren Sözlük</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                Metindeki herhangi bir kelimeye tıklayarak artikel (der/die/das), çoğul ve anlamını görüp SRS kartına ekleyebilirsiniz.
              </p>
            </div>
            <button
              type="button"
              className="learning-btn learning-btn--primary"
              disabled={!isOwner || busy}
              onClick={handleGenerateReading}
            >
              {busy ? <Loader2 size={16} /> : abMode ? <GitCompare size={16} /> : <BookOpen size={16} />}
              {abMode ? `A/B Okuma Üret (${targetLevel})` : `${targetLevel} Okuma Parçası Üret (${activeModel})`}
            </button>
          </div>

          {readingAb ? (
            <AbComparisonGrid
              comparison={readingAb}
              selectLabel="Bu Metni Seç"
              onSelect={(side) => {
                if (!side.data) return;
                setReading(side.data);
                setReadingAnswers({});
                setWordLookup(null);
                setReadingAb((prev) => (prev ? { ...prev, selectedSlot: side.slot } : null));
              }}
              renderContent={(data) => (
                <>
                  <strong>{data.title}</strong>
                  <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.65 }}>{data.passageDe}</p>
                  <small style={{ color: 'var(--ink-soft)' }}>
                    {data.questions.length} soru · {data.glossVocabulary.length} sözlük kelimesi
                  </small>
                </>
              )}
            />
          ) : null}

          {reading ? (
            <div style={{ display: 'grid', gap: '1rem' }}>
              <h4 style={{ margin: 0 }}>{reading.title}</h4>
              <div className="learning-passage">
                {reading.passageDe.split(/\s+/).map((token, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="learning-kit-word-btn"
                    onClick={() => handleWordClick(token)}
                  >
                    {token}
                  </button>
                ))}
              </div>

              {wordLookup ? (
                <div className="learning-notice" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center' }}>
                  <div>
                    <strong className={articleClass(wordLookup.article)}>
                      {wordLookup.article !== 'none' ? `${wordLookup.article} ` : ''}
                      {wordLookup.baseForm}
                    </strong>{' '}
                    {wordLookup.plural ? `(${wordLookup.plural})` : ''} — {wordLookup.meaningTr}
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
                      {wordLookup.exampleDe} · Telaffuz: {wordLookup.phoneticHint}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="learning-btn learning-btn--signal learning-btn--sm"
                    onClick={() =>
                      void addVocabCard({
                        word: wordLookup.baseForm,
                        article: wordLookup.article,
                        plural: wordLookup.plural,
                        meaningTr: wordLookup.meaningTr,
                        exampleDe: wordLookup.exampleDe,
                        exampleTr: wordLookup.exampleTr,
                        phoneticHint: wordLookup.phoneticHint,
                      })
                    }
                  >
                    <Plus size={14} /> SRS Kartı Ekle
                  </button>
                </div>
              ) : null}

              <div className="learning-grid-2">
                {reading.questions.map((q, qIdx) => {
                  const chosen = readingAnswers[qIdx];
                  return (
                    <div key={qIdx} className="learning-stat-card">
                      <strong>{qIdx + 1}. {q.questionDe}</strong>
                      <small style={{ color: 'var(--ink-soft)' }}>{q.questionTr}</small>
                      <div className="learning-filter-group">
                        {q.options.map((opt, oIdx) => (
                          <button
                            key={oIdx}
                            type="button"
                            className={`learning-chip${chosen === oIdx ? ' is-active' : ''}`}
                            onClick={() => setReadingAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {chosen !== undefined ? (
                        <small style={{ color: chosen === q.correctIndex ? 'var(--signal)' : 'var(--danger)' }}>
                          {q.explanationTr}
                        </small>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 3. WRITING TAB */}
      {kitMode === 'writing' ? (
        <section className="learning-panel" style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0 }}>Yazma (Schreiben) & AI Redaksiyon</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                Goethe/TestDaF formatında yazın; AI gramer hatalarını satır satır düzeltsin ve C1 seviyesine yükseltsin.
              </p>
            </div>
            <button
              type="button"
              className="learning-btn learning-btn--sm"
              disabled={!isOwner || busy}
              onClick={handleGenerateWritingPrompt}
            >
              Görev Konusu Üret ({targetLevel})
            </button>
          </div>

          {writingPrompt ? (
            <div className="learning-notice">
              <strong>{writingPrompt.title} (~{writingPrompt.targetWordCount} kelime)</strong>
              <p style={{ margin: '0.35rem 0' }}>{writingPrompt.promptDe}</p>
              <small style={{ color: 'var(--ink-soft)' }}>{writingPrompt.promptTr}</small>
            </div>
          ) : null}

          <textarea
            className="learning-textarea"
            rows={7}
            disabled={!isOwner}
            placeholder="Almanca metninizi buraya yazın..."
            value={writingText}
            onChange={(e) => setWritingText(e.target.value)}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
            <small style={{ color: 'var(--ink-soft)' }}>
              Kelime sayısı: {writingText.trim() ? writingText.trim().split(/\s+/).length : 0}
            </small>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="learning-btn learning-btn--primary"
                disabled={!isOwner || busy || !writingText.trim()}
                onClick={handleEvaluateWriting}
              >
                {busy ? <Loader2 size={16} /> : abMode ? <GitCompare size={16} /> : <Check size={16} />}
                {abMode ? `A/B Kontrol Et (${activeModel} vs ${modelB})` : `AI ile Kontrol Et (${activeModel})`}
              </button>
              <button
                type="button"
                className="learning-btn"
                disabled={!isOwner || !writingText.trim()}
                onClick={() => void handleSaveWritingDoc()}
              >
                <Save size={16} /> Dökümanlarım&apos;a Gizli Kaydet
              </button>
            </div>
          </div>

          {writingAb ? (
            <AbComparisonGrid
              comparison={writingAb}
              selectLabel="Bu Değerlendirmeyi Seç"
              onSelect={(side) => {
                if (!side.data) return;
                setWritingFeedback(side.data);
                setWritingProviderUsed(side.provider);
                setWritingAb((prev) => (prev ? { ...prev, selectedSlot: side.slot } : null));
              }}
              renderContent={(data) => (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    <span className="learning-pill learning-pill--signal">Genel: {data.overallScore}/100</span>
                    <span className="learning-pill learning-pill--accent">{data.cefrEstimate}</span>
                    <span className="learning-pill">Gramer: {data.grammarAccuracy}</span>
                    <span className="learning-pill">Kelime: {data.vocabularyRange}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.86rem' }}>{data.summaryTr}</p>
                  {data.corrections.slice(0, 4).map((c, i) => (
                    <div key={i} className="learning-stat-card" style={{ padding: '0.6rem', fontSize: '0.82rem' }}>
                      <span style={{ color: 'var(--danger)' }}>✗ {c.original}</span>
                      <span style={{ color: 'var(--signal)' }}>✓ {c.corrected}</span>
                      <small style={{ color: 'var(--ink-soft)' }}>{c.ruleTr}</small>
                    </div>
                  ))}
                  <div className="learning-notice" style={{ fontSize: '0.84rem' }}>
                    <strong>C1 Önerisi:</strong> {data.c1UpgradeDe}
                  </div>
                </>
              )}
            />
          ) : null}

          {writingFeedback ? (
            <div style={{ display: 'grid', gap: '0.85rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span className="learning-pill learning-pill--signal">Genel: {writingFeedback.overallScore}/100</span>
                <span className="learning-pill learning-pill--accent">Tahmini Seviye: {writingFeedback.cefrEstimate}</span>
                <span className="learning-pill">Gramer: {writingFeedback.grammarAccuracy}</span>
                <span className="learning-pill">Kelime: {writingFeedback.vocabularyRange}</span>
              </div>
              <div className="learning-notice">{writingFeedback.summaryTr}</div>
              {writingFeedback.corrections.map((c, idx) => (
                <div key={idx} className="learning-stat-card">
                  <div style={{ color: 'var(--danger)' }}>✗ {c.original}</div>
                  <div style={{ color: 'var(--signal)' }}>✓ {c.corrected}</div>
                  <small style={{ color: 'var(--ink-soft)' }}>
                    [{c.errorType}] {c.ruleTr}
                  </small>
                </div>
              ))}
              <div className="learning-notice">
                <strong>C1 Seviyesi İyileştirilmiş Versiyon:</strong>
                <p style={{ margin: '0.35rem 0 0' }}>{writingFeedback.c1UpgradeDe}</p>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 4. LISTENING TAB */}
      {kitMode === 'listening' ? (
        <section className="learning-panel" style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0 }}>Dinleme (Hören) & Dikte Pratiği</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                Gemini TTS ile doğal Almanca seslendirme; önce metni görmeden dinleyip soruları çözün.
              </p>
            </div>
            <button
              type="button"
              className="learning-btn learning-btn--primary"
              disabled={!isOwner || busy}
              onClick={handleGenerateListening}
            >
              {busy ? <Loader2 size={16} /> : abMode ? <GitCompare size={16} /> : <Headphones size={16} />}
              {abMode ? 'A/B Dinleme Metni Üret' : `Dinleme Parçası Üret (${activeModel})`}
            </button>
          </div>

          {listeningAb ? (
            <AbComparisonGrid
              comparison={listeningAb}
              selectLabel="Bu Metni TTS İle Çalış"
              onSelect={(side) => {
                if (!side.data) return;
                setListening(side.data);
                setTtsAudio(null);
                setShowTranscript(false);
                setListeningAnswers({});
                setDictationInput('');
                setListeningAb((prev) => (prev ? { ...prev, selectedSlot: side.slot } : null));
              }}
              renderContent={(data) => (
                <>
                  <strong>{data.title} ({data.format})</strong>
                  <p style={{ margin: 0, fontSize: '0.86rem' }}>{data.transcriptDe}</p>
                  <small style={{ color: 'var(--ink-soft)' }}>Dikte: {data.dictationTargetDe}</small>
                </>
              )}
            />
          ) : null}

          {listening ? (
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="learning-btn learning-btn--signal"
                  onClick={() => void handlePlayListening(listening.transcriptDe)}
                >
                  <Volume2 size={16} /> Sesli Dinle
                </button>
                {[0.75, 1, 1.15].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    className={`learning-chip${ttsRate === rate ? ' is-active' : ''}`}
                    onClick={() => {
                      setTtsRate(rate);
                      playbackRef.current?.setRate(rate);
                    }}
                  >
                    {rate}x
                  </button>
                ))}
                <button
                  type="button"
                  className="learning-btn learning-btn--sm"
                  onClick={() => setShowTranscript((v) => !v)}
                >
                  {showTranscript ? 'Transkripti Gizle' : 'Transkripti Göster'}
                </button>
              </div>

              {showTranscript ? (
                <div className="learning-notice">
                  <strong>{listening.title} ({listening.format})</strong>
                  <p style={{ margin: '0.4rem 0' }}>{listening.transcriptDe}</p>
                  <small style={{ color: 'var(--ink-soft)' }}>{listening.translationTr}</small>
                </div>
              ) : null}

              <div className="learning-stat-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <strong>Dikte Modu: Duyduğun Cümleyi Yaz</strong>
                  <button
                    type="button"
                    className="learning-btn learning-btn--sm"
                    onClick={() => void handlePlayListening(listening.dictationTargetDe)}
                  >
                    <Volume2 size={14} /> Hedef Cümleyi Çal
                  </button>
                </div>
                <input
                  className="learning-input"
                  placeholder="Duyduğunuz Almanca cümleyi yazın (ä, ö, ü, ß dahil)..."
                  value={dictationInput}
                  onChange={(e) => setDictationInput(e.target.value)}
                />
                {dictationInput.trim() ? (
                  <small style={{ color: dictationInput.trim().toLowerCase() === listening.dictationTargetDe.toLowerCase() ? 'var(--signal)' : 'var(--ink-soft)' }}>
                    Hedef: <strong>{listening.dictationTargetDe}</strong>
                  </small>
                ) : null}
              </div>

              <div className="learning-grid-2">
                {listening.questions.map((q, qIdx) => {
                  const chosen = listeningAnswers[qIdx];
                  return (
                    <div key={qIdx} className="learning-stat-card">
                      <strong>{qIdx + 1}. {q.questionDe}</strong>
                      <div className="learning-filter-group">
                        {q.options.map((opt, oIdx) => (
                          <button
                            key={oIdx}
                            type="button"
                            className={`learning-chip${chosen === oIdx ? ' is-active' : ''}`}
                            onClick={() => setListeningAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {chosen !== undefined ? (
                        <small style={{ color: chosen === q.correctIndex ? 'var(--signal)' : 'var(--danger)' }}>
                          {q.explanationTr}
                        </small>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 5. SPEAKING & PRONUNCIATION TAB */}
      {kitMode === 'speaking' ? (
        <section className="learning-panel" style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
            <div>
              <h3 style={{ margin: 0 }}>Konuşma & Telaffuz Koçu (Sprechen)</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                {activeProvider === 'claude' && track.hybridSpeakingMode && geminiAvailable
                  ? 'Hibrit Mod Aktif: Sesinizi Gemini akustik olarak değerlendirir, Claude gramer/ifade koçluğu yapar.'
                  : activeProvider === 'gemini'
                    ? 'Gemini Native Ses Modu: Ham ses kaydınız doğrudan dinlenir ve telaffuz + gramer puanlanır.'
                    : 'Not: Claude ses dosyası kabul etmez; akustik telaffuz için Gemini anahtarı gerekir.'}
              </p>
            </div>
            <div className="learning-filter-group">
              <button
                type="button"
                className={`learning-chip${speakingType === 'shadowing' ? ' is-active' : ''}`}
                onClick={() => setSpeakingType('shadowing')}
              >
                Shadowing (Telaffuz)
              </button>
              <button
                type="button"
                className={`learning-chip${speakingType === 'roleplay' ? ' is-active' : ''}`}
                onClick={() => setSpeakingType('roleplay')}
              >
                Rol Yapma & Sohbet
              </button>
            </div>
          </div>

          {claudeOnlySpeakingWarning ? (
            <div className="learning-notice learning-notice--warn" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <AlertTriangle size={18} />
              <span>
                Claude API ham ses girişi desteklemiyor. Yalnızca metin/tarayıcı diktesiyle gramer ve ifade kontrolü yapılır (akustik telaffuz ölçülmez). Akustik telaffuz için Gemini API aktif edin.
              </span>
            </div>
          ) : null}

          {speakingType === 'shadowing' ? (
            <div style={{ display: 'grid', gap: '0.55rem' }}>
              <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>Hedef Almanca Cümle:</label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  className="learning-input"
                  style={{ flex: '1 1 18rem' }}
                  disabled={!isOwner}
                  value={shadowTarget}
                  onChange={(e) => setShadowTarget(e.target.value)}
                />
                <button
                  type="button"
                  className="learning-btn learning-btn--sm"
                  onClick={() => void handlePlayListening(shadowTarget)}
                >
                  <Volume2 size={15} /> Örnek Telaffuzu Dinle
                </button>
              </div>
            </div>
          ) : (
            <label style={{ display: 'grid', gap: '0.35rem', fontSize: '0.84rem' }}>
              <span>Rol Yapma Senaryosu:</span>
              <input
                className="learning-input"
                disabled={!isOwner}
                value={scenarioPrompt}
                onChange={(e) => setScenarioPrompt(e.target.value)}
              />
            </label>
          )}

          {/* Big Mobile-Friendly Microphone Stage */}
          <div className="learning-mic-stage">
            <button
              type="button"
              className={`learning-mic-btn${recording ? ' is-recording' : ''}`}
              disabled={!isOwner || busy || !isMicrophoneRecordingSupported()}
              aria-label={recording ? 'Kaydı durdur ve gönder' : 'Ses kaydını başlat'}
              onClick={() => void handleToggleRecording()}
            >
              {recording ? <Square size={26} /> : <Mic size={28} />}
            </button>

            <div className="learning-level-meter" aria-hidden="true">
              <span style={{ width: `${Math.round(recLevel * 100)}%` }} />
            </div>

            <strong>
              {busy
                ? 'AI sesinizi ve telaffuzunuzu analiz ediyor…'
                : recording
                  ? `Kaydediliyor… ${recSeconds}s / 60s (Bitirmek için tekrar dokunun)`
                  : 'Konuşmak için mikrofona dokunun (16kHz WAV → AI)'}
            </strong>

            {!isMicrophoneRecordingSupported() ? (
              <small style={{ color: 'var(--amber)' }}>
                Bu tarayıcı mikrofon kaydını desteklemiyor; aşağıdaki metin kutusunu kullanabilirsiniz.
              </small>
            ) : null}
          </div>

          {/* Text / Browser Dictation Fallback */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
            <input
              className="learning-input"
              style={{ flex: '1 1 16rem' }}
              disabled={!isOwner}
              placeholder="Veya Almanca yazarak / dikte ile AI koça gönderin..."
              value={manualTranscript}
              onChange={(e) => setManualTranscript(e.target.value)}
            />
            {isBrowserSpeechRecognitionSupported() ? (
              <button
                type="button"
                className="learning-btn learning-btn--sm"
                disabled={!isOwner}
                onClick={() => {
                  dictationStopRef.current?.();
                  dictationStopRef.current = startBrowserDictation(
                    (txt) => setManualTranscript(txt),
                    (msg) => setErrorMsg(msg),
                  );
                }}
              >
                Tarayıcı Diktesi (DE)
              </button>
            ) : null}
            <button
              type="button"
              className="learning-btn learning-btn--primary learning-btn--sm"
              disabled={!isOwner || busy || !manualTranscript.trim()}
              onClick={handleTutorQuickReply}
            >
              {abMode ? 'A/B Gönder' : 'Metni Gönder'}
            </button>
          </div>

          {tutorAb ? (
            <AbComparisonGrid
              comparison={tutorAb}
              selectLabel="Bu Yanıtı Sohbete Ekle"
              onSelect={handleAdoptTutorAb}
              renderContent={(data) => (
                <>
                  <p style={{ margin: 0, fontWeight: 600 }}>{data.replyDe}</p>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--accent)' }}>
                    {data.followUpQuestionDe}
                  </p>
                  <small style={{ color: 'var(--ink-soft)' }}>{data.replyTr}</small>
                  {data.corrections.length ? (
                    <div className="learning-notice" style={{ fontSize: '0.82rem' }}>
                      <strong>Düzeltmeler:</strong> {data.corrections.join(' · ')}
                    </div>
                  ) : null}
                </>
              )}
            />
          ) : null}

          {speechEval ? (
            <div style={{ display: 'grid', gap: '0.85rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                <span className="learning-pill learning-pill--accent">Mod: {speechEval.mode}</span>
                <span className="learning-pill learning-pill--signal">Genel: {speechEval.overallScore}/100</span>
                {speechEval.acousticMeasured ? (
                  <span className="learning-pill learning-pill--signal">
                    Akustik Telaffuz: {speechEval.pronunciationScore}/100
                  </span>
                ) : (
                  <span className="learning-pill learning-pill--amber">Yalnızca Metin/Gramer</span>
                )}
                <span className="learning-pill">Akıcılık: {speechEval.fluencyScore}/100</span>
                <span className="learning-pill">Gramer: {speechEval.grammarScore}/100</span>
              </div>

              <div className="learning-notice">
                <strong>Duyulan Transkript:</strong> {speechEval.transcriptDe}
                <p style={{ margin: '0.4rem 0 0' }}>
                  <strong>Doğal / Düzeltilmiş Almanca:</strong> {speechEval.correctedGerman}
                </p>
                <p style={{ margin: '0.4rem 0 0' }}>{speechEval.grammarFeedbackTr}</p>
              </div>

              {speechEval.phoneticIssues.length ? (
                <div className="learning-grid-2">
                  {speechEval.phoneticIssues.map((issue, idx) => (
                    <div key={idx} className="learning-stat-card">
                      <strong>Ses: {issue.targetSound} ({issue.practiceWord})</strong>
                      <small style={{ color: 'var(--amber)' }}>{issue.heardIssue}</small>
                      <p style={{ margin: 0, fontSize: '0.85rem' }}>{issue.howToFixTr}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {speakingTurns.length ? (
            <div style={{ display: 'grid', gap: '0.65rem', paddingTop: '0.5rem', borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Oturum Geçmişi ({speakingTurns.length} mesaj)</strong>
                <button
                  type="button"
                  className="learning-btn learning-btn--sm"
                  disabled={!isOwner}
                  onClick={() => void handleSaveConversation()}
                >
                  <Save size={14} /> Konuşmalarım&apos;a Gizli Kaydet
                </button>
              </div>
              {speakingTurns.map((turn, idx) => (
                <div key={idx} className="learning-schedule-item">
                  <div>
                    <strong>{turn.role === 'user' ? 'Ben' : 'AI Koç'}</strong>
                    <p>{turn.text}</p>
                    {turn.translationTr ? <small style={{ color: 'var(--ink-soft)' }}>{turn.translationTr}</small> : null}
                  </div>
                  {turn.role === 'assistant' ? (
                    <button
                      type="button"
                      className="learning-btn learning-btn--sm"
                      onClick={() => void handlePlayListening(turn.text)}
                    >
                      <Volume2 size={14} /> Dinle
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 6. VOCABULARY & SRS TAB */}
      {kitMode === 'srs' ? (
        <div className="learning-grid-2">
          <section className="learning-panel" style={{ display: 'grid', gap: '1rem' }}>
            <h3 style={{ margin: 0 }}>SM-2 Aralıklı Tekrar Kartları ({reviewQueue.length})</h3>
            {currentCard ? (
              <div className="learning-flashcard">
                <span className="learning-pill" style={{ justifySelf: 'center' }}>
                  {currentCard.level} · Tekrar #{currentCard.repetitions}
                </span>
                <div className="learning-flashcard__word">
                  <span className={articleClass(currentCard.article)}>
                    {currentCard.article !== 'none' ? `${currentCard.article} ` : ''}
                  </span>
                  {currentCard.word}
                </div>
                {currentCard.plural ? <small style={{ color: 'var(--ink-soft)' }}>Çoğul: {currentCard.plural}</small> : null}
                {currentCard.phoneticHint ? (
                  <small style={{ color: 'var(--accent)' }}>Telaffuz: {currentCard.phoneticHint}</small>
                ) : null}

                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="learning-btn learning-btn--sm"
                    onClick={() => void handlePlayListening(`${currentCard.article !== 'none' ? currentCard.article + ' ' : ''}${currentCard.word}`)}
                  >
                    <Volume2 size={14} /> Seslendir
                  </button>
                  <button
                    type="button"
                    className="learning-btn learning-btn--primary learning-btn--sm"
                    onClick={() => setSrsFlipped((v) => !v)}
                  >
                    {srsFlipped ? 'Cevabı Gizle' : 'Anlamı Göster'}
                  </button>
                </div>

                {srsFlipped ? (
                  <div className="learning-notice" style={{ textAlign: 'left' }}>
                    <strong>{currentCard.meaningTr}</strong>
                    <p style={{ margin: '0.35rem 0 0' }}>{currentCard.exampleDe}</p>
                    {currentCard.exampleTr ? <small style={{ color: 'var(--ink-soft)' }}>{currentCard.exampleTr}</small> : null}
                  </div>
                ) : null}

                {isOwner ? (
                  <div className="learning-filter-group" style={{ justifyContent: 'center' }}>
                    {[
                      { q: 1 as Sm2Quality, label: 'Tekrar (1g)' },
                      { q: 3 as Sm2Quality, label: 'Zor' },
                      { q: 4 as Sm2Quality, label: 'İyi' },
                      { q: 5 as Sm2Quality, label: 'Kolay' },
                    ].map((btn) => (
                      <button
                        key={btn.q}
                        type="button"
                        className="learning-btn learning-btn--sm"
                        onClick={() => void handleSm2Grade(btn.q)}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="learning-panel" style={{ display: 'grid', gap: '1rem', alignContent: 'start' }}>
            <h3 style={{ margin: 0 }}>der / die / das Hızlı Artikel Antrenmanı</h3>
            {drillCard ? (
              <div className="learning-stat-card" style={{ gap: '0.75rem' }}>
                <div style={{ fontSize: '1.35rem', fontWeight: 760 }}>
                  ___ {drillCard.word} <small style={{ fontWeight: 400, color: 'var(--ink-soft)' }}>({drillCard.meaningTr})</small>
                </div>
                <div className="learning-filter-group">
                  {(['der', 'die', 'das'] as const).map((art) => (
                    <button
                      key={art}
                      type="button"
                      className={`learning-btn learning-btn--sm ${articleClass(art)}`}
                      onClick={() => {
                        setDrillResult(
                          art === drillCard.article
                            ? `Doğru! ${drillCard.article} ${drillCard.word} (${drillCard.plural || ''})`
                            : `Yanlış — doğrusu: ${drillCard.article} ${drillCard.word}`,
                        );
                      }}
                    >
                      {art}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="learning-btn learning-btn--sm"
                    onClick={() => {
                      setDrillResult(null);
                      setDrillCardIndex((i) => i + 1);
                    }}
                  >
                    Sonraki →
                  </button>
                </div>
                {drillResult ? <strong>{drillResult}</strong> : null}
              </div>
            ) : null}

            {isOwner ? (
              <div style={{ display: 'grid', gap: '0.55rem', paddingTop: '0.75rem', borderTop: '1px solid var(--line)' }}>
                <strong>Hızlı Kelime Kartı Ekle</strong>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <select
                    className="learning-select"
                    style={{ width: '5.5rem' }}
                    value={newWordArticle}
                    onChange={(e) => setNewWordArticle(e.target.value as GermanArticle)}
                  >
                    <option value="der">der</option>
                    <option value="die">die</option>
                    <option value="das">das</option>
                    <option value="none">—</option>
                  </select>
                  <input
                    className="learning-input"
                    placeholder="Kelime (örn. Bibliothek)"
                    value={newWordDe}
                    onChange={(e) => setNewWordDe(e.target.value)}
                  />
                </div>
                <div className="learning-grid-2">
                  <input
                    className="learning-input"
                    placeholder="Çoğul (örn. die Bibliotheken)"
                    value={newWordPlural}
                    onChange={(e) => setNewWordPlural(e.target.value)}
                  />
                  <input
                    className="learning-input"
                    placeholder="Türkçe anlamı"
                    value={newWordTr}
                    onChange={(e) => setNewWordTr(e.target.value)}
                  />
                </div>
                <input
                  className="learning-input"
                  placeholder="Örnek Almanca cümle"
                  value={newWordEx}
                  onChange={(e) => setNewWordEx(e.target.value)}
                />
                <button
                  type="button"
                  className="learning-btn learning-btn--primary learning-btn--sm"
                  disabled={!newWordDe.trim() || !newWordTr.trim()}
                  onClick={() => {
                    void addVocabCard({
                      word: newWordDe.trim(),
                      article: newWordArticle,
                      plural: newWordPlural.trim(),
                      meaningTr: newWordTr.trim(),
                      exampleDe: newWordEx.trim() || `${newWordDe.trim()} ist ein wichtiges Wort.`,
                    });
                    setNewWordDe('');
                    setNewWordPlural('');
                    setNewWordTr('');
                    setNewWordEx('');
                  }}
                >
                  <Plus size={14} /> Karta Ekle
                </button>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
};
