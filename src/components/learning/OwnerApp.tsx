import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  addDays,
  cardsForUnit,
  currentStreak,
  dateKey,
  formatMinutes,
  unitSchema,
  type Kind,
  type OwnerData,
  type StoredUnit,
} from '../../domain/learning';
import type { OwnerBackend } from '../../lib/learning/backend';
import { Chat } from './Chat';
import { Guide } from './Guide';
import { Listening, Notebook, PhotoCheck, Review, Speaking } from './views';

const TIMER_KEY = 'almanca-timer';
// shortcut: a forgotten timer is cut at five hours, raise if single sittings get longer.
const MAX_SESSION_MINUTES = 300;

export type Put = <K extends Kind>(kind: K, docs: OwnerData[K]) => Promise<void>;

const useHashView = () => {
  const [view, setView] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const sync = () => {
      setView(window.location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  return view;
};

const weekday = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' });
// A bar is full at three hours, about one day of the plan.
const FULL_DAY_MINUTES = 180;

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
};

export default function OwnerApp({ backend, onExit }: { backend: OwnerBackend; onExit: () => void }) {
  const view = useHashView();
  const [data, setData] = useState<OwnerData | null>(null);
  const [error, setError] = useState('');
  const [unitId, setUnitId] = useState('');
  const [timerStart, setTimerStart] = useState(() => Number(window.localStorage.getItem(TIMER_KEY)) || 0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    backend.load().then(setData).catch(() => setError('Veriler yüklenemedi. Bağlantıyı kontrol edip sayfayı yenileyin.'));
  }, [backend]);

  useEffect(() => {
    if (!timerStart) return undefined;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [timerStart]);

  const put = useCallback<Put>(async (kind, docs) => {
    setData((previous) => {
      if (!previous) return previous;
      const merged = new Map<string, { id: string }>(previous[kind].map((item) => [item.id, item]));
      docs.forEach((item) => merged.set(item.id, item));
      return { ...previous, [kind]: [...merged.values()] };
    });
    try {
      await backend.save(kind, docs);
    } catch {
      setError('Kaydedilemedi. Bağlantıyı kontrol edin; son değişiklik yalnız bu ekranda duruyor.');
    }
  }, [backend]);

  const units = useMemo(() => [...(data?.units ?? [])].sort((a, b) => a.id.localeCompare(b.id)), [data]);
  const unit = units.find((item) => item.id === unitId) ?? units.find((item) => !item.completedAt) ?? units.at(-1);

  if (!data) {
    return <p className="almanca-owner almanca-note" role={error ? 'alert' : undefined} aria-busy={!error}>{error || 'Yükleniyor…'}</p>;
  }

  const today = dateKey();
  const todayMinutes = data.days.find((day) => day.date === today)?.minutes ?? 0;
  const dueCount = data.cards.filter((card) => card.dueAt <= new Date(now).toISOString()).length;
  const streak = currentStreak(data.days, today);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    return { date, minutes: data.days.find((day) => day.date === date)?.minutes ?? 0 };
  });

  const toggleTimer = () => {
    if (!timerStart) {
      const started = Date.now();
      window.localStorage.setItem(TIMER_KEY, String(started));
      setNow(started);
      setTimerStart(started);
      return;
    }
    const minutes = Math.min(MAX_SESSION_MINUTES, Math.round((Date.now() - timerStart) / 60_000));
    window.localStorage.removeItem(TIMER_KEY);
    setTimerStart(0);
    if (minutes > 0) void put('days', [{ id: today, date: today, minutes: Math.min(1440, todayMinutes + minutes) }]);
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    const problems: string[] = [];
    const accepted: StoredUnit[] = [];
    for (const file of files) {
      try {
        const parsed = unitSchema.safeParse(JSON.parse(await file.text()));
        if (parsed.success) {
          const existing = data.units.find((item) => item.id === parsed.data.id);
          accepted.push({ ...parsed.data, startedAt: existing?.startedAt ?? null, completedAt: existing?.completedAt ?? null });
        } else {
          const issue = parsed.error.issues[0];
          problems.push(`${file.name}: ${issue?.path.join('.') || 'dosya'} — ${issue?.message}`);
        }
      } catch {
        problems.push(`${file.name}: geçerli bir JSON dosyası değil.`);
      }
    }
    setError(problems.join(' '));
    if (accepted.length) {
      await put('units', accepted);
      setUnitId(accepted[0]!.id);
    }
  };

  const startUnit = (target: StoredUnit) => {
    const started = new Date().toISOString();
    void put('units', [{ ...target, startedAt: started }]);
    void put('cards', cardsForUnit(target, started));
  };

  const uploadControl = (className: string) => (
    <label className={className}>
      Ünite yükle
      <input type="file" accept="application/json,.json" multiple className="sr-only" onChange={(event) => { void upload(event); }} />
    </label>
  );

  const sub = (title: string, body: ReactNode) => (
    <div className="almanca-owner">
      <a className="almanca-link" href="#">Geri</a>
      <h1>{title}</h1>
      {error ? <p className="almanca-error" role="alert">{error}</p> : null}
      {body}
    </div>
  );

  if (view === 'rehber') return sub('Nasıl kullanılır', <Guide />);
  if (view === 'hata') return sub('Hata defteri', <Notebook errors={data.errors} />);
  if (view === 'kelime') return sub('Kelime tekrarı', <Review cards={data.cards} backend={backend} put={put} />);
  if (view === 'sohbet') return sub('Sohbet', <Chat chats={data.chats} backend={backend} put={put} />);
  if (unit && view === 'foto') {
    return sub('Fotoğraf kontrolü', (
      <PhotoCheck key={unit.id} unit={unit} checks={data.checks} backend={backend} put={put} />
    ));
  }
  if (unit && view === 'dikte') return sub('Dinle / dikte', <Listening key={unit.id} unit={unit} backend={backend} />);
  if (unit && view === 'konus') return sub('Konuş', <Speaking key={unit.id} unit={unit} backend={backend} />);

  return (
    <div className="almanca-owner almanca-home">
      {error ? <p className="almanca-error" role="alert">{error}</p> : null}

      {unit ? (
        <>
          <div className="almanca-now">
          <label className="almanca-unit">
            <span className="sr-only">Ünite</span>
            <select value={unit.id} onChange={(event) => setUnitId(event.target.value)}>
              {units.map((item) => (
                <option key={item.id} value={item.id}>
                  Cilt {item.volume}, ünite {Number(item.id.slice(4))}{item.completedAt ? ' (bitti)' : ''}
                </option>
              ))}
            </select>
          </label>
          <h1 lang="de">{unit.title}</h1>

          {unit.startedAt ? (
            <button type="button" className="button button--primary almanca-main" onClick={toggleTimer}>
              {timerStart ? `Durdur ${clock(now - timerStart)}` : 'Çalışmayı başlat'}
            </button>
          ) : (
            <button type="button" className="button button--primary almanca-main" onClick={() => startUnit(unit)}>
              Üniteyi başlat
            </button>
          )}
          <ol className="almanca-week" aria-label="Son 7 gün">
            {week.map((day) => (
              <li key={day.date} data-today={day.date === today || undefined}>
                <b style={{ height: `${Math.min(100, (day.minutes / FULL_DAY_MINUTES) * 100)}%` }} />
                <span>{weekday.format(new Date(`${day.date}T00:00:00Z`))}</span>
                <span className="sr-only">{formatMinutes(day.minutes)}</span>
              </li>
            ))}
          </ol>
          <p className="almanca-note">Bugün {formatMinutes(todayMinutes)}{streak > 1 ? `, ${streak} gün üst üste` : ''}</p>
          </div>

          <nav className="almanca-menu" aria-label="Çalışma">
            <a href="#foto">Fotoğraf kontrolü<span>{unit.exercises.length + unit.writing.length} alıştırma</span></a>
            <a href="#dikte">Dinle / dikte<span>{unit.audio.length} ses</span></a>
            <a href="#konus">Konuş<span>{unit.speaking.length} görev</span></a>
            <a href="#sohbet">Sohbet<span>{data.chats.length ? `${data.chats.length} kayıt` : 'Lena ile'}</span></a>
            <a href="#kelime" data-due={dueCount > 0 || undefined}>Kelime tekrarı<span>{dueCount ? `${dueCount} kart bekliyor` : 'bekleyen yok'}</span></a>
            <a href="#hata">Hata defteri<span>{data.errors.length} hata</span></a>
          </nav>
        </>
      ) : (
        <>
          <h1>Henüz ünite yok</h1>
          {uploadControl('button button--primary almanca-main')}
        </>
      )}

      <p className="almanca-footer">
        {unit ? uploadControl('almanca-link') : null}
        {unit?.startedAt && !unit.completedAt ? (
          <button type="button" className="almanca-link" onClick={() => { void put('units', [{ ...unit, completedAt: new Date().toISOString() }]); }}>
            Üniteyi bitir
          </button>
        ) : null}
        <a className="almanca-link" href="#rehber">Nasıl kullanılır</a>
        <button type="button" className="almanca-link" onClick={onExit}>Çıkış</button>
      </p>
    </div>
  );
}
