import { describe, expect, it } from 'vitest';
import { encodePcm16Wav, resampleMono, uint8ArrayToBase64 } from './wavRecorder';

describe('wavRecorder encoding helpers', () => {
  it('writes a valid 44-byte RIFF/WAVE PCM header and clamped 16-bit samples', () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1.5, -1.5]);
    const wav = encodePcm16Wav(samples, 16000);
    const view = new DataView(wav.buffer);

    expect(wav.byteLength).toBe(44 + samples.length * 2);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(String.fromCharCode(...wav.slice(12, 16))).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(String.fromCharCode(...wav.slice(36, 40))).toBe('data');
    expect(view.getUint32(40, true)).toBe(samples.length * 2);

    // Clamping verification
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(50, true)).toBe(0x7fff);
    expect(view.getInt16(52, true)).toBe(-0x8000);
  });

  it('downmixes stereo channels to mono and resamples to 16kHz', () => {
    const left = new Float32Array(48000).fill(0.4);
    const right = new Float32Array(48000).fill(0.2);
    const fakeAudioBuffer = {
      numberOfChannels: 2,
      length: 48000,
      sampleRate: 48000,
      getChannelData: (ch: number) => (ch === 0 ? left : right),
    } as unknown as AudioBuffer;

    const mono = resampleMono(fakeAudioBuffer, 16000);
    expect(mono.length).toBe(16000);
    expect(mono[0]).toBeCloseTo(0.3, 4);
  });

  it('encodes Uint8Array to base64', () => {
    const encoded = uint8ArrayToBase64(new Uint8Array([82, 73, 70, 70]));
    expect(atob(encoded)).toBe('RIFF');
  });
});
