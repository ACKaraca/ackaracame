import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const SAMPLE_NOTE = '[Örnek yanıt: functions/.secret.local içinde anahtar yok]';

/**
 * Dev server only (never part of a build): lets /journal/almanca-yolculugu run its AI calls
 * through the real Functions modules without Firebase Auth or App Check. Keys come from
 * functions/.secret.local or the environment; without a key a labelled sample is returned.
 */
const devLearningApi = (): Plugin => ({
  name: 'dev-learning-api',
  apply: 'serve',
  configureServer(server) {
    const load = (name: string) => import(pathToFileURL(path.resolve('functions', name)).href);
    const secret = (name: string) => {
      const file = path.resolve('functions/.secret.local');
      const line = fs.existsSync(file)
        ? fs.readFileSync(file, 'utf8').split(/\r?\n/u).find((entry) => entry.startsWith(`${name}=`))
        : undefined;
      return (line?.slice(name.length + 1) ?? process.env[name] ?? '').trim();
    };

    server.middlewares.use('/__dev/learning', async (request, response) => {
      const reply = (status: number, body: unknown) => {
        response.statusCode = status;
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(body));
      };
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(chunk as Buffer);
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        const validation = await load('learning-validation.js');
        const ai = await load('learning-ai.js');

        if (request.url === '/public') return reply(200, validation.projectPublicLearning(body));
        if (request.url === '/check') {
          const input = validation.validatePhotoCheck(body);
          const apiKey = secret('ANTHROPIC_API_KEY');
          return reply(200, apiKey ? await ai.checkPhotos({ input, apiKey }) : {
            transcript: '1 bin · 2 bist · 3 ist · 4 sind · 5 Seid · 6 sind · 7 ist · 8 ist',
            corrections: [{ wrong: 'Emre und Anna ist', correct: 'Emre und Anna sind', category: 'cekim', note: 'İki kişi çoğuldur: sie sind.' }],
            summary: `${SAMPLE_NOTE} Tekil çekimler doğru; çoğul öznelerde "sind" kullanmayı tekrar et.`,
          });
        }
        if (request.url === '/speech') {
          const input = validation.validateSpeech(body);
          const apiKey = secret('GEMINI_API_KEY');
          if (input.action === 'tts') {
            return apiKey
              ? reply(200, await ai.synthesizeSpeech({ text: input.text, apiKey }))
              : reply(412, { error: 'GEMINI_API_KEY yok; tarayıcı sesi kullanılır.' });
          }
          if (input.action === 'liveToken') {
            return apiKey
              ? reply(200, await ai.liveToken({ mode: input.mode, apiKey }))
              : reply(412, { error: 'GEMINI_API_KEY yok; canlı sohbet anahtar ister.' });
          }
          if (input.action === 'chatSummary') {
            return reply(200, apiKey ? await ai.chatSummary({ input, apiKey }) : {
              note: 'Sesli Almanca pratiği yapıldı.',
              summary: `${SAMPLE_NOTE} Sohbet kaydedildi.`,
              points: [],
            });
          }
          return reply(200, apiKey ? await ai.speechFeedback({ input, apiKey }) : {
            transcript: 'Ich heiße Ahmet. Ich komme aus die Türkei.',
            notes: [SAMPLE_NOTE, '"heiße": ß uzun ve sert bir s sesidir, z gibi okunmaz.', '"aus" Dativ ister: aus der Türkei.'],
            improved: 'Ich heiße Ahmet und komme aus der Türkei.',
          });
        }
        return reply(404, { error: 'Bilinmeyen yol.' });
      } catch (error) {
        return reply(500, { error: error instanceof Error ? error.message : 'İstek tamamlanamadı.' });
      }
    });
  },
});

export default defineConfig({
  envPrefix: ['VITE_', 'REACT_APP_'],
  plugins: [react(), devLearningApi()],
  server: {
    port: 3000,
    strictPort: false,
  },
  preview: {
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    // The CSP allows fonts from 'self' only, so a font inlined as a data: URI is blocked in production.
    assetsInlineLimit: 0,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.js', 'tests/*.test.js'],
    css: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
  },
});
