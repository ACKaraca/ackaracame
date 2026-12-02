export const TARGET_WAV_SAMPLE_RATE = 16000;
export const MAX_RECORDING_SECONDS = 60;
export const MAX_WAV_BYTES = 3 * 1024 * 1024;

export interface EncodedWavAudio {
  base64: string;
  mimeType: 'audio/wav';
  durationSec: number;
  byteLength: number;
}

const writeAscii = (view: DataView, offset: number, text: string) => {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
};

/** Encodes mono floating-point samples [-1, 1] into a 16-bit signed PCM RIFF/WAVE buffer. */
export const encodePcm16Wav = (samples: Float32Array, sampleRate: number): Uint8Array => {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate (sampleRate * channels * 2)
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(offset, clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff), true);
    offset += 2;
  }

  return new Uint8Array(buffer);
};

/** Downmixes an AudioBuffer to mono and resamples linearly to targetRate (default 16kHz). */
export const resampleMono = (
  buffer: AudioBuffer,
  targetRate: number = TARGET_WAV_SAMPLE_RATE,
): Float32Array => {
  const channels = Math.max(1, buffer.numberOfChannels);
  const srcLength = buffer.length;
  const mono = new Float32Array(srcLength);

  for (let c = 0; c < channels; c += 1) {
    const channelData = buffer.getChannelData(c);
    for (let i = 0; i < srcLength; i += 1) {
      mono[i] = (mono[i] ?? 0) + (channelData[i] ?? 0) / channels;
    }
  }

  if (buffer.sampleRate === targetRate) return mono;

  const ratio = buffer.sampleRate / targetRate;
  const outLength = Math.max(1, Math.round(srcLength / ratio));
  const resampled = new Float32Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(srcLength - 1, low + 1);
    const frac = srcIndex - low;
    const lowSample = mono[low] ?? 0;
    const highSample = mono[high] ?? lowSample;
    resampled[i] = lowSample + (highSample - lowSample) * frac;
  }

  return resampled;
};

export const uint8ArrayToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
};

const createAudioContext = (): AudioContext => {
  if (typeof window === 'undefined') {
    throw new Error('Ses çözümleme yalnızca tarayıcı ortamında çalışır.');
  }
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  const Ctor = window.AudioContext || win.webkitAudioContext;
  if (!Ctor) {
    throw new Error('Bu tarayıcı Web Audio API desteklemiyor.');
  }
  return new Ctor();
};

/** Decodes any MediaRecorder Blob (WebM/Opus, MP4/AAC, Ogg) into 16kHz mono PCM WAV base64. */
export const blobToWavBase64 = async (blob: Blob): Promise<EncodedWavAudio> => {
  const ctx = createAudioContext();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const durationSec = Number(decoded.duration.toFixed(1));
    if (decoded.duration > MAX_RECORDING_SECONDS + 1) {
      throw new Error(`Kayıt süresi en fazla ${MAX_RECORDING_SECONDS} saniye olabilir.`);
    }
    const mono = resampleMono(decoded, TARGET_WAV_SAMPLE_RATE);
    const wavBytes = encodePcm16Wav(mono, TARGET_WAV_SAMPLE_RATE);
    if (wavBytes.byteLength > MAX_WAV_BYTES) {
      throw new Error('Ses kaydı boyut sınırını (3 MB) aşıyor.');
    }
    return {
      base64: uint8ArrayToBase64(wavBytes),
      mimeType: 'audio/wav',
      durationSec,
      byteLength: wavBytes.byteLength,
    };
  } finally {
    await ctx.close().catch(() => undefined);
  }
};

export interface ActiveAudioRecorder {
  stop: () => Promise<EncodedWavAudio>;
  cancel: () => void;
}

const pickSupportedMimeType = (): string | undefined => {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
};

export const isMicrophoneRecordingSupported = (): boolean =>
  typeof navigator !== 'undefined'
  && typeof navigator.mediaDevices?.getUserMedia === 'function'
  && typeof MediaRecorder !== 'undefined';

export const startAudioRecorder = async (callbacks?: {
  onLevel?: (level: number) => void;
  onTick?: (elapsedSeconds: number) => void;
  onAutoStop?: (result: EncodedWavAudio) => void;
  onError?: (error: Error) => void;
}): Promise<ActiveAudioRecorder> => {
  if (!isMicrophoneRecordingSupported()) {
    throw new Error('Bu tarayıcıda mikrofon kaydı desteklenmiyor.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const mimeType = pickSupportedMimeType();
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];

  let analyserCtx: AudioContext | null = null;
  let rafId = 0;
  const startedAt = Date.now();
  let stopped = false;

  if (callbacks?.onLevel) {
    try {
      analyserCtx = createAudioContext();
      const source = analyserCtx.createMediaStreamSource(stream);
      const analyser = analyserCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        if (stopped) return;
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i += 1) {
          const deviation = Math.abs(((data[i] ?? 128) - 128) / 128);
          if (deviation > peak) peak = deviation;
        }
        callbacks.onLevel?.(Math.min(1, peak * 2.2));
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    } catch {
      analyserCtx = null;
    }
  }

  const cleanup = () => {
    stopped = true;
    if (rafId && typeof window !== 'undefined') window.cancelAnimationFrame(rafId);
    window.clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    analyserCtx?.close().catch(() => undefined);
  };

  let resolveStop: ((audio: EncodedWavAudio) => void) | null = null;
  let rejectStop: ((error: Error) => void) | null = null;

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  recorder.onstop = () => {
    cleanup();
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
    blobToWavBase64(blob)
      .then((encoded) => {
        if (resolveStop) resolveStop(encoded);
        else callbacks?.onAutoStop?.(encoded);
      })
      .catch((err) => {
        const error = err instanceof Error ? err : new Error('Ses kaydı işlenemedi.');
        if (rejectStop) rejectStop(error);
        else callbacks?.onError?.(error);
      });
  };

  const timer = window.setInterval(() => {
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    callbacks?.onTick?.(elapsed);
    if (elapsed >= MAX_RECORDING_SECONDS && recorder.state === 'recording') {
      recorder.stop();
    }
  }, 250);

  recorder.start(250);

  return {
    stop: () =>
      new Promise<EncodedWavAudio>((resolve, reject) => {
        if (recorder.state === 'inactive') {
          reject(new Error('Kayıt zaten durduruldu.'));
          return;
        }
        resolveStop = resolve;
        rejectStop = reject;
        recorder.stop();
      }),
    cancel: () => {
      resolveStop = null;
      rejectStop = null;
      if (recorder.state !== 'inactive') {
        recorder.onstop = () => cleanup();
        recorder.stop();
      } else {
        cleanup();
      }
    },
  };
};
