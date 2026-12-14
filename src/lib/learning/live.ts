import { appendTurn, type ChatMode, type ChatTurn, type LiveToken } from '../../domain/learning';
import { uint8ArrayToBase64 } from '../audio/wavRecorder';

// The token only opens this "constrained" endpoint, where model and instruction are locked.
const ENDPOINT = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
/** The conversation answers in 24 kHz PCM; the microphone is captured at the same rate. */
const SAMPLE_RATE = 24000;
// A finger usually lifts on the last syllable; keep listening for a moment so it is not cut off.
const RELEASE_TAIL_MS = 250;

export interface LiveResult {
  turns: ChatTurn[];
  /** Both voices in one compressed recording; null where the browser cannot record. */
  audio: Blob | null;
  seconds: number;
}

export interface LiveSession {
  maxMinutes: number;
  /** Hold-to-talk only; ignored with an open microphone. */
  press: () => void;
  release: () => void;
  stop: () => Promise<LiveResult>;
}

interface ServerMessage {
  setupComplete?: unknown;
  goAway?: unknown;
  serverContent?: {
    interrupted?: boolean;
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    modelTurn?: { parts?: { inlineData?: { data?: string } }[] };
  };
}

const fromBase64 = (base64: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/**
 * Opens a spoken conversation: microphone to the provider, its voice back to the speaker,
 * both sides transcribed and recorded. Call it straight from a tap, so a phone lets the page
 * play sound.
 */
export const startLiveSession = async ({ mode, token, onTurns, onClosed }: {
  mode: ChatMode;
  token: () => Promise<LiveToken>;
  onTurns: (turns: ChatTurn[]) => void;
  /** The other side ended it: time limit, long silence or a lost connection. */
  onClosed: () => void;
}): Promise<LiveSession> => {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  void context.resume();
  let stream: MediaStream | null = null;
  let socket: WebSocket | null = null;
  let ready = false;
  let ended = false;
  const release = () => {
    ended = true;
    stream?.getTracks().forEach((track) => track.stop());
    socket?.close(1000);
    void context.close().catch(() => undefined);
  };

  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch {
      throw new Error('Mikrofon açılamadı. Tarayıcıda mikrofon iznini verin.');
    }
    const [granted] = await Promise.all([
      token(),
      context.audioWorklet.addModule(new URL('./pcm-worklet.js', import.meta.url)),
    ]);

    const microphone = context.createMediaStreamSource(stream);
    const capture = new AudioWorkletNode(context, 'pcm-capture');
    microphone.connect(capture);
    // The capture node outputs silence; the connection only keeps it running.
    capture.connect(context.destination);
    const speaker = context.createGain();
    speaker.connect(context.destination);
    const tape = context.createMediaStreamDestination();
    microphone.connect(tape);
    speaker.connect(tape);

    const recordType = typeof MediaRecorder === 'undefined'
      ? undefined
      : ['audio/webm;codecs=opus', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = recordType ? new MediaRecorder(tape.stream, { mimeType: recordType, audioBitsPerSecond: 32_000 }) : null;
    const recorded: Blob[] = [];
    recorder?.addEventListener('dataavailable', (event) => { if (event.data.size) recorded.push(event.data); });

    let turns: ChatTurn[] = [];
    let talking = mode === 'open';
    let playAt = 0;
    let tail = 0;
    const playing = new Set<AudioBufferSourceNode>();
    const hush = () => {
      playing.forEach((source) => source.stop());
      playing.clear();
      playAt = 0;
    };
    const play = (base64: string) => {
      const bytes = fromBase64(base64);
      const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
      if (!pcm.length) return;
      const buffer = context.createBuffer(1, pcm.length, SAMPLE_RATE);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < pcm.length; i += 1) channel[i] = (pcm[i] ?? 0) / 0x8000;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(speaker);
      playAt = Math.max(playAt, context.currentTime + 0.05);
      source.start(playAt);
      playAt += buffer.duration;
      playing.add(source);
      source.addEventListener('ended', () => playing.delete(source));
    };
    const heard = (who: ChatTurn['who'], text: string | undefined) => {
      if (!text) return;
      turns = appendTurn(turns, who, text);
      onTurns(turns);
    };

    const live = new WebSocket(`${ENDPOINT}?access_token=${encodeURIComponent(granted.token)}`);
    socket = live;
    live.binaryType = 'arraybuffer';
    const send = (message: unknown) => { if (live.readyState === WebSocket.OPEN) live.send(JSON.stringify(message)); };

    await new Promise<void>((resolve, reject) => {
      const failed = () => reject(new Error('Sohbet bağlantısı kurulamadı. Yeniden deneyin.'));
      live.addEventListener('open', () => send({ setup: { model: `models/${granted.model}` } }));
      live.addEventListener('error', failed);
      live.addEventListener('close', () => {
        if (!ready) failed();
        else if (!ended) onClosed();
      });
      live.addEventListener('message', (event: MessageEvent<string | ArrayBuffer>) => {
        const raw = typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data);
        let message: ServerMessage;
        try {
          message = JSON.parse(raw) as ServerMessage;
        } catch {
          return;
        }
        if (message.setupComplete) {
          ready = true;
          resolve();
        }
        if (message.goAway) live.close(1000);
        const content = message.serverContent;
        if (!content) return;
        if (content.interrupted) hush();
        heard('me', content.inputTranscription?.text);
        heard('lena', content.outputTranscription?.text);
        content.modelTurn?.parts?.forEach((part) => { if (part.inlineData?.data) play(part.inlineData.data); });
      });
    });

    capture.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (!talking) return;
      send({
        realtimeInput: {
          audio: { data: uint8ArrayToBase64(new Uint8Array(event.data)), mimeType: `audio/pcm;rate=${context.sampleRate}` },
        },
      });
    };
    recorder?.start();
    const startedAt = Date.now();

    return {
      maxMinutes: granted.maxMinutes,
      press: () => {
        if (mode !== 'push') return;
        window.clearTimeout(tail);
        if (talking) return;
        hush();
        send({ realtimeInput: { activityStart: {} } });
        talking = true;
      },
      release: () => {
        if (mode !== 'push' || !talking) return;
        window.clearTimeout(tail);
        tail = window.setTimeout(() => {
          talking = false;
          send({ realtimeInput: { activityEnd: {} } });
        }, RELEASE_TAIL_MS);
      },
      stop: async () => {
        ended = true;
        window.clearTimeout(tail);
        talking = false;
        hush();
        const audio = await new Promise<Blob | null>((resolve) => {
          if (!recorder || recorder.state === 'inactive') {
            resolve(null);
            return;
          }
          recorder.addEventListener('stop', () => {
            resolve(recorded.length ? new Blob(recorded, { type: recorder.mimeType.split(';')[0] }) : null);
          }, { once: true });
          recorder.stop();
        });
        release();
        return {
          turns: turns.map((turn) => ({ ...turn, text: turn.text.trim() })).filter((turn) => turn.text),
          audio,
          seconds: Math.round((Date.now() - startedAt) / 1000),
        };
      },
    };
  } catch (error) {
    release();
    throw error;
  }
};
