# Personal Learning Hub (`Almanca Yolculuğu` & Reusable Track Suite)

Architecture, security boundaries, AI provider routing, and onboarding reference for engineers and AI coding agents/harnesses.

---

## 1. Overview & Routes

The Personal Learning Hub lives under the portfolio's `/journal` section and delivers a four-layer learning workspace:
1. **Personal Learning Dashboard (`LearningDashboard.tsx`)**: CEFR A1 → C1 mastery strip, countdown to target date (default `2027-03-31`), daily intensive block schedule (`11:00–20:00`), live stopwatch + manual session logger, streak/XP counters, skill breakdown, AI provider controls, and Track Switcher / Cloner.
2. **Visual Task Tracker & Kanban (`LearningKanban.tsx`)**: 4-column Kanban (`Planlandı` → `Çalışılıyor` → `Tekrar (SRS)` → `Tamamlandı`) with desktop drag-and-drop and mobile status selectors, plus a Duolingo-style CEFR Roadmap view and CEFR/Skill filters. Includes 30 pre-built Goethe/TestDaF/DSH modules (`src/data/germanCurriculum.ts`).
3. **Multimodal AI Training Kit (`LearningTrainerKit.tsx`, `AbComparisonGrid.tsx`)**:
   - **Direct Model Switcher & A/B Comparison Mode**: Switch provider (`Google Gemini` / `Anthropic Claude`) and specific model ID directly from the Trainer header (with 1-click *Varsayılan Kaydet*), or enable **A/B Karşılaştır** to run Model A and Model B in parallel across Lesson, Reading, Writing Evaluation, Listening script, and Tutor Chat — comparing outputs and latency side-by-side and adopting the preferred response.
   - **Sıfırdan Ders**: Zero-prior-knowledge Turkish L1 + English L2 → German L3 contrastive lessons + mini quiz.
   - **Okuma (Lesen)**: Generated passages + click-any-word lookup (`der`/`die`/`das`, plural, Turkish gloss, one-click SRS card creation) + Goethe comprehension checks.
   - **Yazma (Schreiben)**: Goethe/TestDaF prompts, line-by-line corrections, C1 rewrites, and private save to Vault.
   - **Dinleme (Hören)**: Monologue/dialogue scripts rendered to playable WAV via Gemini TTS (`0.75x / 1x / 1.15x`, browser `speechSynthesis` fallback) + dictation mode.
   - **Konuşma & Telaffuz (Sprechen)**: Shadowing & roleplay with cross-browser 16kHz mono PCM WAV recording (`src/lib/audio/wavRecorder.ts`) + real acoustic pronunciation assessment + private save to Vault.
   - **Kelime & SRS**: SM-2 spaced repetition flashcards and color-coded `der/die/das` article drills.
4. **Private Documents & Conversations Vault (`LearningVault.tsx`)**: Stores written practices, imported Web Gemini / NotebookLM Markdown notes, and AI speaking transcripts. **Every document and conversation defaults to `isPublic: false`**.

### Routes
- Primary German journey: `/journal/almanca-yolculugu` and `/en/journal/almanca-yolculugu` (prerendered in `scripts/prerender.mjs` via `src/entry-server.tsx`).
- Cloned learning subjects: `/journal/yolculuk/:slug` and `/en/journal/yolculuk/:slug` (rewritten in `firebase.json` so direct page reloads serve the SPA shell).
- Discovery links: Featured banner on `src/pages/JournalPage.tsx` and portal stop in `src/components/corridor/pageCorridors.ts`.

---

## 2. File Map

| Layer | Files |
| --- | --- |
| **Domain & Curriculum** | `src/domain/learning.ts`, `src/data/germanCurriculum.ts` |
| **Client Audio** | `src/lib/audio/wavRecorder.ts`, `src/lib/audio/speechPlayer.ts` |
| **Firebase Client Repo** | `src/lib/firebase/learningRepository.ts` |
| **UI Components** | `src/pages/LearningJourneyPage.tsx`, `src/components/learning/*.tsx`, `src/styles/learning.css` |
| **Routing & SSR** | `src/App.tsx`, `src/entry-server.tsx`, `src/pages/JournalPage.tsx`, `src/components/corridor/pageCorridors.ts` |
| **Cloud Functions** | `functions/index.js`, `functions/learning-validation.js`, `functions/learning-ai.js` |
| **Security & Hosting** | `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json` |
| **Tests** | `src/domain/learning.test.ts`, `src/lib/audio/wavRecorder.test.ts`, `src/pages/LearningJourneyPage.test.tsx`, `functions/learning-validation.test.js`, `functions/learning-ai.test.js`, `tests/rules/security.rules.test.mjs` |

---

## 3. Security & Privacy Boundary

1. **Direct Firestore Access (`firestore.rules`)**:
   - Collections: `learningTracks`, `learningItems`, `learningDocuments`, `learningConversations`, `learningVocab`, `learningSessions`.
   - All 6 collections enforce `allow read, create, update, delete: if isAdmin() && ...`.
   - `isAdmin()` requires the sole configured owner (`systemPolicies/owner-access`), verified email, `admin: true` claim, and **TOTP MFA** (`sign_in_second_factor == 'totp'`).
2. **Storage (`storage.rules`)**:
   - `/admin-learning-audio/{uid}/{fileName}` is owner-only (`isAdmin() && request.auth.uid == uid`), max 5 MB, audio MIME types only.
3. **Public Read-Only Projection (`getPublicLearningTrack` callable)**:
   - Public visitors never read Firestore directly.
   - `getPublicLearningTrack` is App-Check-enforced and IP-rate-limited (`60` requests / 10 min via `rateLimits`).
   - `projectPublicLearningTrack()` in `functions/learning-validation.js` strips `ownerNotes`, drops AI model/provider settings, excludes items with `isPublic === false`, and **strictly queries & returns only `documents` and `conversations` where `isPublic === true`**. Hidden documents/conversations and even their counts are never sent to visitors.
4. **Owner AI Endpoints**:
   - `learningAiStatus`, `learningAiTask`, and `learningAiSpeech` all enforce App Check + `await assertVerifiedAdmin(request)` + hourly rate limit (`180` calls/hour).
   - API keys live exclusively in Firebase Secret Manager (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) and never touch client bundles.

---

## 4. AI Provider Routing & Honest Capability Matrix

`functions/learning-ai.js` uses Node 22 native `fetch()` (zero additional runtime npm packages) to call official REST endpoints:

| Capability | Google Gemini REST (`v1beta`) | Anthropic Claude REST (`/v1/messages`, `2023-06-01`) | Behavior in Hub |
| --- | --- | --- | --- |
| Text lessons, Reading, Writing eval, Word lookup, Tutor chat, Exam drills | Supported (`gemini-4-neon`, `gemini-4-carbon`, `gemini-4-argon`, `gemini-3.5-flash-lite`) | Supported (`claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-opus-5-5`, `claude-sonnet-4-6`) | Interchangeable via Track settings or Trainer dropdown. |
| Audio Understanding (Pronunciation & Speaking) | Native (`inlineData` `audio/wav`, 16kHz mono PCM encoded client-side) | **Not supported natively** by `/v1/messages` | **Gemini mode:** Direct audio grading.<br>**Claude + Hybrid Mode (recommended):** Gemini evaluates audio + transcribes; Claude provides grammar/phrasing coaching.<br>**Claude-only fallback:** Text / browser dictation only, explicitly marked `acousticMeasured: false`. |
| Text-to-Speech (Listening Audio) | Native (`gemini-3.8-flash-tts`, fallback `gemini-3.8-flash-lite-tts`, `responseModalities: ["AUDIO"]`, wrapped to `audio/wav`) | **No TTS API** | Always uses Gemini TTS when configured; falls back to browser `speechSynthesis` (`de-DE`) if offline/unconfigured. |

---

## 5. Production Secret Setup & Deployment

Set secrets in Firebase Functions before deploying:

```bash
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set ANTHROPIC_API_KEY
```

Then deploy via the standard `master` release pipeline (`npm run deploy:production`) after merging the feature branch. Notice `firebase.json` updates `Permissions-Policy` to `microphone=(self)` so the client audio recorder works in production browsers.

---

## 6. Cloning for New Learning Subjects

When signed in as owner:
1. Open the **Genel Bakış & Tempo** tab → click **Yeni Konuya Kopyala**.
2. Enter the new subject title (e.g., `İspanyolca A1-B2` or `Rust Sistem Programlama`), target date, daily minute goal, and enabled skills.
3. Optionally check *"Mevcut Kanban müfredat şablonunu da kopyala"* to copy the syllabus structure with reset mastery scores (`0%`).
4. The new track is saved to `learningTracks/{slug}` and opens at `/journal/yolculuk/{slug}`.

---

## 7. Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm --prefix functions test
npm run build
npm run audit:policy
npm run test:rules   # requires Firebase Emulator Suite + Java runtime
```
