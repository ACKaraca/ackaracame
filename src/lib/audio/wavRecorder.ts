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
  /** Ends the recording (if the 60 s cap has not already) and returns it as 16 kHz mono WAV. */
  stop: () => Promise<EncodedWavAudio>;
  cancel: () => void;
}

const pickSupportedMimeType = (): string | undefined => (
  ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
    .find((type) => MediaRecorder.isTypeSupported(type))
);

export const isMicrophoneRecordingSupported = (): boolean =>
  typeof navigator !== 'undefined'
  && typeof navigator.mediaDevices?.getUserMedia === 'function'
  && typeof MediaRecorder !== 'undefined';

export const startAudioRecorder = async (): Promise<ActiveAudioRecorder> => {
  if (!isMicrophoneRecordingSupported()) {
    throw new Error('Bu tarayıcıda mikrofon kaydı desteklenmiyor.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const mimeType = pickSupportedMimeType();
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  let cancelled = false;

  const release = () => {
    window.clearTimeout(cap);
    stream.getTracks().forEach((track) => track.stop());
  };
  const cap = window.setTimeout(() => {
    if (recorder.state === 'recording') recorder.stop();
  }, MAX_RECORDING_SECONDS * 1000);

  const done = new Promise<EncodedWavAudio>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      release();
      if (cancelled) reject(new Error('Kayıt iptal edildi.'));
      else blobToWavBase64(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })).then(resolve, reject);
    };
  });
  // A cancelled recording has no listener; keep it from surfacing as an unhandled rejection.
  done.catch(() => undefined);
  recorder.start(250);

  return {
    stop: () => {
      if (recorder.state === 'recording') recorder.stop();
      return done;
    },
    cancel: () => {
      cancelled = true;
      if (recorder.state === 'recording') recorder.stop();
      else release();
    },
  };
};
