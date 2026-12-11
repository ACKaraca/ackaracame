import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  CATEGORY_LABELS,
  ERROR_CATEGORIES,
  diffWords,
  recordsForCheck,
  reviewCard,
  type Card,
  type Check,
  type Correction,
  type DiffToken,
  type ErrorCategory,
  type ErrorEntry,
  type SpeechFeedback,
  type StoredUnit,
} from '../../domain/learning';
import { startAudioRecorder, type ActiveAudioRecorder, type EncodedWavAudio } from '../../lib/audio/wavRecorder';
import type { OwnerBackend } from '../../lib/learning/backend';
import { photoForUpload, playBlob, speak, stopPlayback, wavBlob } from '../../lib/learning/speech';
import type { Put } from './OwnerApp';

const MAX_PHOTOS = 6;
const message = (error: unknown) => (error instanceof Error && error.message ? error.message : 'İstek tamamlanamadı.');
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

const Corrections = ({ items }: { items: readonly Correction[] }) => (
  <ul className="almanca-corrections">
    {items.map((item, index) => (
      <li key={index}>
        <span lang="de"><del>{item.wrong}</del> <ins>{item.correct}</ins></span>
        <small>{CATEGORY_LABELS[item.category]}: {item.note}</small>
      </li>
    ))}
  </ul>
);

export const PhotoCheck = ({ unit, checks, backend, put }: {
  unit: StoredUnit;
  checks: readonly Check[];
  backend: OwnerBackend;
  put: Put;
}) => {
  const tasks = useMemo(() => [
    ...unit.exercises,
    ...unit.writing.map((item) => ({ code: item.code, prompt: item.task, answer: '' })),
  ], [unit]);
  const [code, setCode] = useState(tasks[0]?.code ?? '');
  const [photos, setPhotos] = useState<Awaited<ReturnType<typeof photoForUpload>>[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');

  const earlier = checks.filter((check) => check.unitId === unit.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = earlier.find((check) => check.id === openId);
  const task = tasks.find((item) => item.code === code);

  if (!tasks.length) return <p className="almanca-note">Bu ünitede alıştırma yok.</p>;

  if (open) {
    return (
      <>
        <p className="almanca-note">{open.code}, {shortDate(open.createdAt)}</p>
        <p>{open.summary}</p>
        <p className="almanca-german" lang="de">{open.transcript}</p>
        {open.corrections.length ? <Corrections items={open.corrections} /> : <p className="almanca-note">Hata yok.</p>}
        <label className="almanca-check">
          <input type="checkbox" checked={open.isPublic} onChange={(event) => { void put('checks', [{ ...open, isPublic: event.target.checked }]); }} />
          Ziyaretçilere göster
        </label>
        <button type="button" className="button button--primary almanca-main" onClick={() => setOpenId('')}>Yeni kontrol</button>
      </>
    );
  }

  const addPhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    try {
      const added = await Promise.all(files.map((file) => photoForUpload(file)));
      setPhotos((current) => [...current, ...added].slice(0, MAX_PHOTOS));
      setError('');
    } catch {
      setError('Fotoğraf okunamadı. Yeniden çekin.');
    }
  };

  const run = async () => {
    if (!task || !photos.length) return;
    setBusy(true);
    setError('');
    try {
      const result = await backend.checkPhotos({
        unitTitle: unit.title,
        code: task.code,
        prompt: task.prompt,
        answer: task.answer,
        images: photos.map(({ mediaType, data }) => ({ mediaType, data })),
      });
      const check: Check = {
        ...result,
        id: `k${Date.now().toString(36)}`,
        unitId: unit.id,
        code: task.code,
        prompt: task.prompt,
        isPublic: false,
        createdAt: new Date().toISOString(),
      };
      const records = recordsForCheck(check);
      await Promise.all([put('checks', [check]), put('errors', records.errors), put('cards', records.cards)]);
      setPhotos([]);
      setOpenId(check.id);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };

  const camera = (label: string, className: string) => (
    <label className={className}>
      {label}
      <input type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(event) => { void addPhotos(event); }} />
    </label>
  );

  return (
    <>
      <label className="almanca-field">Alıştırma
        <select value={code} onChange={(event) => setCode(event.target.value)}>
          {tasks.map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}
        </select>
      </label>
      <p className="almanca-german" lang="de">{task?.prompt}</p>

      {photos.length ? (
        <ul className="almanca-photos">
          {photos.map((photo, index) => (
            <li key={index}>
              <img src={photo.preview} alt={`Sayfa ${index + 1}`} />
              <button type="button" aria-label={`Sayfa ${index + 1} fotoğrafını kaldır`} onClick={() => setPhotos((current) => current.filter((_, at) => at !== index))}>×</button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="almanca-error" role="alert">{error}</p> : null}

      {photos.length ? (
        <>
          <button type="button" className="button button--primary almanca-main" disabled={busy} onClick={() => { void run(); }}>
            {busy ? 'Kontrol ediliyor…' : 'Kontrol et'}
          </button>
          {photos.length < MAX_PHOTOS && !busy ? camera('Sayfa ekle', 'almanca-link') : null}
        </>
      ) : camera('Fotoğraf çek', 'button button--primary almanca-main')}

      {earlier.length ? (
        <ul className="almanca-list">
          {earlier.map((check) => (
            <li key={check.id}>
              <button type="button" onClick={() => setOpenId(check.id)}>
                <span>{check.code}, {shortDate(check.createdAt)}</span>
                <span>{check.corrections.length ? `${check.corrections.length} hata` : 'hatasız'}{check.isPublic ? ', yayında' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
};

const RATES = [0.75, 1, 1.25];

export const Listening = ({ unit, backend }: { unit: StoredUnit; backend: OwnerBackend }) => {
  const [trackIndex, setTrackIndex] = useState(0);
  const [index, setIndex] = useState(0);
  const [rate, setRate] = useState(1);
  const [typed, setTyped] = useState('');
  const [diff, setDiff] = useState<DiffToken[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const track = unit.audio[trackIndex];
  const sentence = track?.lines[index];

  useEffect(() => stopPlayback, []);

  if (!track || !sentence) return <p className="almanca-note">Bu ünitede ses yok.</p>;

  const listen = async () => {
    setPlaying(true);
    await speak(sentence, backend.synthesize, rate).catch(() => undefined);
    setPlaying(false);
  };
  const go = (next: number) => {
    stopPlayback();
    setDiff(null);
    setTyped('');
    setIndex(next);
  };
  const last = index === track.lines.length - 1;
  const mistakes = diff?.filter((token) => token.state !== 'ok').length ?? 0;
  const nextButton = (
    <button type="button" className="button button--primary almanca-main" onClick={() => go(last ? 0 : index + 1)}>
      {last ? 'Baştan başla' : 'Sonraki'}
    </button>
  );

  return (
    <>
      {unit.audio.length > 1 ? (
        <label className="almanca-field">Ses
          <select
            value={trackIndex}
            onChange={(event) => {
              setTrackIndex(Number(event.target.value));
              go(0);
            }}
          >
            {unit.audio.map((item, at) => <option key={item.code} value={at}>{item.code}, {item.title}</option>)}
          </select>
        </label>
      ) : null}
      <p className="almanca-note">{index + 1} / {track.lines.length}</p>
      <div className="almanca-player">
        <button type="button" className="button button--ghost" disabled={playing} onClick={() => { void listen(); }}>
          {playing ? 'Çalıyor…' : 'Dinle'}
        </button>
        <fieldset>
          <legend className="sr-only">Hız</legend>
          {RATES.map((value) => (
            <label key={value}>
              <input type="radio" name="listening-rate" className="sr-only" checked={rate === value} onChange={() => setRate(value)} />
              {value}×
            </label>
          ))}
        </fieldset>
      </div>

      {!track.dictation ? (
        <>
          <p className="almanca-german" lang="de">{sentence}</p>
          {nextButton}
        </>
      ) : diff ? (
        <>
          <p className="almanca-german almanca-diff" lang="de">
            {diff.map((token, at) => (
              token.state === 'ok' ? <span key={at}>{token.word} </span>
                : token.state === 'missing' ? <ins key={at}>{token.word} </ins>
                  : <del key={at}>{token.word} </del>
            ))}
          </p>
          <p className="almanca-note">{mistakes ? `${mistakes} fark` : 'Tam doğru.'}</p>
          {nextButton}
        </>
      ) : (
        <>
          <label className="almanca-field">Duyduğunu yaz
            <textarea
              lang="de"
              rows={3}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <button type="button" className="button button--primary almanca-main" disabled={!typed.trim()} onClick={() => setDiff(diffWords(sentence, typed))}>
            Kontrol et
          </button>
        </>
      )}
    </>
  );
};

export const Speaking = ({ unit, backend }: { unit: StoredUnit; backend: OwnerBackend }) => {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'sending'>('idle');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ audio: EncodedWavAudio; feedback: SpeechFeedback } | null>(null);
  const [playing, setPlaying] = useState(false);
  const recorder = useRef<ActiveAudioRecorder | null>(null);
  const held = useRef(false);
  const task = unit.speaking[index]?.task;

  useEffect(() => () => {
    recorder.current?.cancel();
    stopPlayback();
  }, []);

  if (!task) return <p className="almanca-note">Bu ünitede konuşma görevi yok.</p>;

  const release = async () => {
    held.current = false;
    const active = recorder.current;
    recorder.current = null;
    if (!active) return;
    setPhase('sending');
    try {
      const audio = await active.stop();
      if (audio.durationSec < 1) throw new Error('Kayıt çok kısa. Düğmeyi basılı tutarak konuşun.');
      setResult({ audio, feedback: await backend.speechFeedback({ task, audioBase64: audio.base64 }) });
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPhase('idle');
    }
  };

  const press = async () => {
    if (held.current || phase !== 'idle') return;
    held.current = true;
    setError('');
    stopPlayback();
    try {
      recorder.current = await startAudioRecorder();
      // The finger may have lifted while the browser was asking for the microphone.
      if (held.current) setPhase('recording');
      else void release();
    } catch {
      held.current = false;
      setError('Mikrofon açılamadı. Tarayıcıda mikrofon iznini verin.');
    }
  };

  const compare = async () => {
    if (!result) return;
    setPlaying(true);
    try {
      await playBlob(wavBlob(result.audio.base64));
      await speak(result.feedback.improved, backend.synthesize);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPlaying(false);
    }
  };

  const holdLabel = phase === 'recording' ? 'Bırakınca gönderilir' : phase === 'sending' ? 'Dinleniyor…' : result ? 'Yeniden kaydet' : 'Basılı tut, konuş';

  return (
    <>
      {unit.speaking.length > 1 ? (
        <label className="almanca-field">Görev
          <select
            value={index}
            onChange={(event) => {
              setIndex(Number(event.target.value));
              setResult(null);
            }}
          >
            {unit.speaking.map((_, at) => <option key={at} value={at}>{at + 1}</option>)}
          </select>
        </label>
      ) : null}
      <p className="almanca-german" lang="de">{task}</p>
      {error ? <p className="almanca-error" role="alert">{error}</p> : null}

      {result ? (
        <>
          <h2>Söylediğin</h2>
          <p className="almanca-german" lang="de">{result.feedback.transcript}</p>
          <ul className="almanca-notes">
            {result.feedback.notes.map((note, at) => <li key={at}>{note}</li>)}
          </ul>
          <h2>Örnek</h2>
          <p className="almanca-german" lang="de">{result.feedback.improved}</p>
          <button type="button" className="button button--primary almanca-main" disabled={playing || phase !== 'idle'} onClick={() => { void compare(); }}>
            {playing ? 'Çalıyor…' : 'Kaydımı, sonra örneği dinle'}
          </button>
        </>
      ) : null}

      <button
        type="button"
        className={`button ${result ? 'button--ghost' : 'button--primary'} almanca-main almanca-hold`}
        data-recording={phase === 'recording' || undefined}
        disabled={phase === 'sending'}
        onPointerDown={() => { void press(); }}
        onPointerUp={() => { void release(); }}
        onPointerCancel={() => { void release(); }}
        onPointerLeave={() => { if (held.current) void release(); }}
        onKeyDown={(event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) void press(); }}
        onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') void release(); }}
        onContextMenu={(event) => event.preventDefault()}
      >
        {holdLabel}
      </button>
    </>
  );
};

export const Review = ({ cards, backend, put }: { cards: readonly Card[]; backend: OwnerBackend; put: Put }) => {
  // The session order is fixed when the screen opens; a missed card goes to the back of it.
  const [queue, setQueue] = useState(() => {
    const now = new Date().toISOString();
    return cards.filter((card) => card.dueAt <= now).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((card) => card.id);
  });
  const [revealed, setRevealed] = useState(false);
  const card = cards.find((item) => item.id === queue[0]);

  useEffect(() => stopPlayback, []);

  if (!card) return <p className="almanca-note">Bugünlük kart kalmadı.</p>;

  const answer = (knew: boolean) => {
    stopPlayback();
    void put('cards', [reviewCard(card, knew)]);
    setQueue((current) => (knew ? current.slice(1) : [...current.slice(1), card.id]));
    setRevealed(false);
  };

  return (
    <>
      <p className="almanca-note">{queue.length} kart</p>
      <button
        type="button"
        className="almanca-card"
        aria-live="polite"
        onClick={() => {
          setRevealed(true);
          void speak(card.back, backend.synthesize).catch(() => undefined);
        }}
      >
        <span className={card.kind === 'error' ? 'almanca-card__wrong' : undefined} lang={card.kind === 'error' ? 'de' : undefined}>{card.front}</span>
        {revealed ? (
          <>
            <strong lang="de">{card.back}</strong>
            {card.meta ? <small>{card.meta}</small> : null}
            {card.example ? <em lang={card.kind === 'word' ? 'de' : undefined}>{card.example}</em> : null}
          </>
        ) : null}
      </button>
      {revealed ? (
        <div className="almanca-answers">
          <button type="button" className="button button--ghost" onClick={() => answer(false)}>Bilemedim</button>
          <button type="button" className="button button--primary" onClick={() => answer(true)}>Bildim</button>
        </div>
      ) : null}
    </>
  );
};

export const Notebook = ({ errors }: { errors: readonly ErrorEntry[] }) => {
  const [filter, setFilter] = useState<ErrorCategory | ''>('');
  const counts = useMemo(() => {
    const tally = new Map<ErrorCategory, number>();
    errors.forEach((entry) => tally.set(entry.category, (tally.get(entry.category) ?? 0) + 1));
    return tally;
  }, [errors]);

  if (!errors.length) return <p className="almanca-note">Defter boş. Fotoğraf kontrolünde yakalanan hatalar buraya yazılır.</p>;

  const shown = errors.filter((entry) => !filter || entry.category === filter).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <fieldset className="almanca-chips">
        <legend className="sr-only">Kategori</legend>
        {(['', ...ERROR_CATEGORIES.filter((category) => counts.has(category))] as const).map((category) => (
          <label key={category}>
            <input type="radio" name="error-category" className="sr-only" checked={filter === category} onChange={() => setFilter(category)} />
            {category ? `${CATEGORY_LABELS[category]} ${counts.get(category)}` : `Hepsi ${errors.length}`}
          </label>
        ))}
      </fieldset>
      <Corrections items={shown} />
    </>
  );
};
