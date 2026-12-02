export interface AudioPlaybackController {
  stop: () => void;
  setRate: (rate: number) => void;
}

const base64ToBlobUrl = (base64: string, mimeType: string): string => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
};

export const playBase64Audio = (
  base64: string,
  mimeType: string,
  options?: { rate?: number; onEnded?: () => void; onError?: (err: Error) => void },
): AudioPlaybackController => {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return { stop: () => undefined, setRate: () => undefined };
  }
  const url = base64ToBlobUrl(base64, mimeType);
  const audio = new Audio(url);
  audio.playbackRate = options?.rate ?? 1;

  const revoke = () => URL.revokeObjectURL(url);
  audio.addEventListener('ended', () => {
    revoke();
    options?.onEnded?.();
  });
  audio.addEventListener('error', () => {
    revoke();
    options?.onError?.(new Error('Ses dosyası oynatılamadı.'));
  });

  audio.play().catch((err) => {
    revoke();
    options?.onError?.(err instanceof Error ? err : new Error('Ses oynatma başlatılamadı.'));
  });

  return {
    stop: () => {
      audio.pause();
      audio.currentTime = 0;
      revoke();
    },
    setRate: (rate: number) => {
      audio.playbackRate = rate;
    },
  };
};

export const isSpeechSynthesisSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

export const speakGermanFallback = (
  text: string,
  rate: number = 1,
  onEnd?: () => void,
): (() => void) => {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    onEnd?.();
    return () => undefined;
  }

  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'de-DE';
  utterance.rate = Math.max(0.6, Math.min(1.4, rate));

  const voices = synth.getVoices();
  const germanVoice =
    voices.find((voice) => voice.lang.toLowerCase().startsWith('de-de'))
    || voices.find((voice) => voice.lang.toLowerCase().startsWith('de'));
  if (germanVoice) utterance.voice = germanVoice;

  if (onEnd) {
    utterance.onend = () => onEnd();
    utterance.onerror = () => onEnd();
  }
  synth.speak(utterance);
  return () => synth.cancel();
};

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const getSpeechRecognitionCtor = (): SpeechRecognitionCtor | null => {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
};

export const isBrowserSpeechRecognitionSupported = (): boolean => getSpeechRecognitionCtor() !== null;

export const startBrowserDictation = (
  onTranscript: (text: string, isFinal: boolean) => void,
  onError: (message: string) => void,
  onEnd?: () => void,
): (() => void) => {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    onError('Bu tarayıcı Web Speech diktesini desteklemiyor.');
    return () => undefined;
  }

  const recognition = new Ctor();
  recognition.lang = 'de-DE';
  recognition.interimResults = true;
  recognition.continuous = false;

  recognition.onresult = (event) => {
    let combined = '';
    let allFinal = true;
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result) continue;
      combined += result[0]?.transcript ?? '';
      if (!result.isFinal) allFinal = false;
    }
    onTranscript(combined.trim(), allFinal);
  };

  recognition.onerror = (event) => {
    onError(event.error ? `Dikte hatası: ${event.error}` : 'Dikte başlatılamadı.');
  };

  recognition.onend = () => onEnd?.();
  recognition.start();

  return () => {
    try {
      recognition.stop();
    } catch {
      // ignore if already stopped
    }
  };
};
