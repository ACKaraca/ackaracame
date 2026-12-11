const CACHE = 'almanca-tts-v1';

const sha256 = async (text: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export const wavBlob = (base64: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'audio/wav' });
};

let current: HTMLAudioElement | null = null;

export const stopPlayback = () => {
  current?.pause();
  current = null;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
};

export const playBlob = (blob: Blob, rate = 1) => new Promise<void>((resolve, reject) => {
  stopPlayback();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.playbackRate = rate;
  const finish = (settle: () => void) => () => {
    URL.revokeObjectURL(url);
    settle();
  };
  audio.addEventListener('ended', finish(resolve));
  audio.addEventListener('pause', finish(resolve));
  audio.addEventListener('error', finish(() => reject(new Error('Ses oynatılamadı.'))));
  current = audio;
  audio.play().catch(finish(() => reject(new Error('Ses oynatılamadı.'))));
});

const speakWithBrowser = (text: string, rate: number) => new Promise<void>((resolve, reject) => {
  if (!('speechSynthesis' in window)) {
    reject(new Error('Ses üretilemedi.'));
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'de-DE';
  utterance.rate = rate;
  utterance.onend = () => resolve();
  utterance.onerror = () => resolve();
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
});

/**
 * German audio for a text. Generated once per device and kept in Cache Storage, so replays
 * and other speeds cost nothing. Falls back to the browser's own German voice when the
 * service fails.
 */
export const speechBlob = async (text: string, synthesize: (text: string) => Promise<string>): Promise<Blob> => {
  const cache = 'caches' in window ? await caches.open(CACHE) : null;
  const key = `/__tts/${await sha256(text)}`;
  const hit = await cache?.match(key);
  if (hit) return hit.blob();
  const blob = wavBlob(await synthesize(text));
  await cache?.put(key, new Response(blob, { headers: { 'Content-Type': 'audio/wav' } }));
  return blob;
};

export const speak = async (text: string, synthesize: (text: string) => Promise<string>, rate = 1) => {
  let blob: Blob;
  try {
    blob = await speechBlob(text, synthesize);
  } catch {
    return speakWithBrowser(text, rate);
  }
  return playBlob(blob, rate);
};

/** Shrinks a page photo to what handwriting needs, as JPEG base64. */
export const photoForUpload = async (file: File, maxSide = 1800) => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { mediaType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), preview: url };
};
