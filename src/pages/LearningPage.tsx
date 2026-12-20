import { Suspense, lazy, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useAppPreferences } from '../context/AppPreferences';
import {
  CATEGORY_LABELS,
  DEADLINE,
  VOLUMES,
  addDays,
  currentStreak,
  dateKey,
  daysBetween,
  formatMinutes,
  plannedUnits,
  unitsInVolume,
  volumeProgress,
  type PublicLearning,
} from '../domain/learning';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { isRemembered, setRemembered } from '../lib/firebase/remember';
import { LOCAL_DEV, loadPublicLearning } from '../lib/learning/backend';
import '../styles/learning.css';

const OwnerRoot = lazy(() => import('../components/learning/OwnerRoot'));

const OWNER_FLAG = 'almanca-owner';
const EMPTY: PublicLearning = { units: [], days: [], writings: [], chats: [] };

const copy = {
  tr: {
    title: 'Almanca yolculuğu — Ahmet Cem Karaca',
    description: 'Sıfırdan C1 Almancaya: dört ciltlik kitabın ünite ünite ilerlemesi, günlük çalışma takvimi ve düzeltmeleriyle yazılar.',
    eyebrow: 'Journal / Almanca',
    left: (days: number) => <>Dil belgesine <em>{days} gün</em>.</>,
    pending: <>Dil belgesine <em>geri sayım</em>.</>,
    intro: 'Sıfırdan C1 Almanca. Belgenin son günü 30 Nisan 2027; sınav hedefi mart ortası.',
    book: 'Kitap',
    units: 'ünite bitti',
    today: 'bugün',
    volume: 'Cilt',
    days: 'Günler',
    streak: (count: number) => `${count} gün üst üste`,
    total: 'toplam',
    review: 'tekrar günü',
    writings: 'Yazılar',
    chats: 'Sohbetler',
    minutes: (count: number) => `${count} dk`,
    error: 'İlerleme şu an yüklenemedi.',
    owner: 'Sahip girişi',
    locale: 'tr-TR',
  },
  en: {
    title: 'German journey — Ahmet Cem Karaca',
    description: 'From zero to C1 German: unit-by-unit progress through a four-volume course book, a daily study calendar, and corrected writing.',
    eyebrow: 'Journal / German',
    left: (days: number) => <><em>{days} days</em> to the language certificate.</>,
    pending: <>Counting down to the <em>language certificate</em>.</>,
    intro: 'German from zero to C1. The certificate is due 30 April 2027; the exam target is mid-March.',
    book: 'Book',
    units: 'units done',
    today: 'today',
    volume: 'Volume',
    days: 'Days',
    streak: (count: number) => `${count}-day streak`,
    total: 'total',
    review: 'review day',
    writings: 'Writing',
    chats: 'Conversations',
    minutes: (count: number) => `${count} min`,
    error: 'Progress could not be loaded right now.',
    owner: 'Owner sign-in',
    locale: 'en-GB',
  },
} as const;

// The page is prerendered, so anything read from the browser waits for hydration.
const subscribeNever = () => () => undefined;
const useBrowserValue = <T,>(read: () => T, onServer: T) => useSyncExternalStore(subscribeNever, read, () => onServer);
const readOwnerAsked = () => (LOCAL_DEV
  ? new URLSearchParams(window.location.search).has('sahip')
  : window.sessionStorage.getItem(OWNER_FLAG) === '1' || isRemembered());

const level = (minutes: number) => (minutes <= 0 ? 0 : minutes < 60 ? 1 : minutes < 180 ? 2 : minutes < 300 ? 3 : 4);
const TOTAL_UNITS = VOLUMES.reduce((sum, volume) => sum + unitsInVolume(volume.days), 0);

export default function LearningPage() {
  const { locale } = useAppPreferences();
  const t = copy[locale];
  const today = useBrowserValue<string | null>(dateKey, null);
  const asked = useBrowserValue(readOwnerAsked, false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const owner = choice ?? asked;
  const [data, setData] = useState<PublicLearning>(EMPTY);
  const [failed, setFailed] = useState(false);

  useDocumentMeta({ title: t.title, description: t.description, path: '/journal/almanca-yolculugu', locale });

  useEffect(() => {
    if (owner) return undefined;
    let active = true;
    loadPublicLearning()
      .then((loaded) => { if (active && loaded) setData(loaded); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [owner]);

  const ownerReady = useCallback(() => window.sessionStorage.setItem(OWNER_FLAG, '1'), []);
  const ownerExit = useCallback(() => {
    window.sessionStorage.removeItem(OWNER_FLAG);
    setRemembered(false);
    setChoice(false);
  }, []);

  if (owner) {
    return (
      <main id="main-content" tabIndex={-1} className="page almanca">
        <Suspense fallback={<p className="almanca-owner almanca-note" aria-busy="true">Yükleniyor…</p>}>
          <OwnerRoot onReady={ownerReady} onExit={ownerExit} />
        </Suspense>
      </main>
    );
  }

  const minutesByDate = new Map(data.days.map((day) => [day.date, day.minutes]));
  const totalMinutes = data.days.reduce((sum, day) => sum + day.minutes, 0);
  const streak = today ? currentStreak(data.days, today) : 0;
  const dayLabel = new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });

  return (
    <main id="main-content" tabIndex={-1} className="page almanca">
      <header className="page-hero shell">
        <span className="eyebrow">{t.eyebrow}</span>
        <div className="page-hero__grid">
          <h1>{today ? t.left(Math.max(0, daysBetween(today, DEADLINE))) : t.pending}</h1>
          <p>{t.intro}</p>
        </div>
      </header>

      <div className="shell almanca-public">
        {failed ? <p className="almanca-note" role="status">{t.error}</p> : null}

        <section aria-labelledby="almanca-book">
          <h2 id="almanca-book">{t.book}</h2>
          <div>
            <p className="almanca-figures">
              <strong>{data.units.filter((unit) => unit.done).length}/{TOTAL_UNITS}</strong>
              <span>{t.units}</span>
            </p>
            {/* One ruler for the whole book: a tick per unit, a segment per volume. */}
            <ol className="almanca-ruler">
              {volumeProgress(data.units).map((volume) => {
                const done = volume.units.filter((state) => state === 'done').length;
                const planned = today ? plannedUnits(volume, today) : null;
                return (
                  <li key={volume.volume} style={{ flexGrow: volume.units.length }}>
                    <span className="almanca-ruler__ticks" role="img" aria-label={`${t.volume} ${volume.volume}: ${done}/${volume.units.length}`}>
                      {volume.units.map((state, index) => <b key={index} data-state={state} />)}
                      {planned === null ? null : <i style={{ left: `${(planned / volume.units.length) * 100}%` }}>{t.today}</i>}
                    </span>
                    <span className="almanca-ruler__label">{volume.level}<small>{done}/{volume.units.length}</small></span>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section aria-labelledby="almanca-days">
          <h2 id="almanca-days">{t.days}</h2>
          <div className="almanca-days">
          <p className="almanca-figures">
            <strong>{t.streak(streak)}</strong>
            <span>{formatMinutes(totalMinutes)} {t.total}</span>
          </p>
          <div className="almanca-calendar">
            {VOLUMES.map((volume) => (
              <div key={volume.volume} style={{ flexGrow: volume.days / 7 }}>
                <span>{volume.level}</span>
                <ol>
                  {Array.from({ length: volume.days }, (_, index) => {
                    const date = addDays(volume.start, index);
                    const minutes = minutesByDate.get(date) ?? 0;
                    const review = index % 7 === 6;
                    return (
                      <li
                        key={date}
                        data-level={level(minutes)}
                        data-review={review || undefined}
                        data-today={date === today || undefined}
                        title={`${dayLabel.format(new Date(`${date}T00:00:00Z`))}${minutes ? ` · ${formatMinutes(minutes)}` : ''}${review ? ` · ${t.review}` : ''}`}
                      />
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
          </div>
        </section>

        {data.writings.length ? (
          <section aria-labelledby="almanca-writings">
            <h2 id="almanca-writings">{t.writings}</h2>
            <div className="almanca-writings">
            {data.writings.map((writing) => (
              <article key={writing.id} className="almanca-writing">
                <div>
                  <p className="almanca-writing__task">{writing.prompt}</p>
                  <p className="almanca-german" lang="de">{writing.transcript}</p>
                </div>
                {writing.corrections.length ? (
                  <ul className="almanca-corrections">
                    {writing.corrections.map((item, index) => (
                      <li key={index}>
                        <span lang="de"><del>{item.wrong}</del> <ins>{item.correct}</ins></span>
                        <small>{CATEGORY_LABELS[item.category]}{locale === 'tr' ? `: ${item.note}` : ''}</small>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
            </div>
          </section>
        ) : null}

        {data.chats.length ? (
          <section aria-labelledby="almanca-chats">
            <h2 id="almanca-chats">{t.chats}</h2>
            <ul className="almanca-chats">
              {data.chats.map((chat, index) => (
                <li key={index}>
                  <small>{dayLabel.format(new Date(`${chat.date}T00:00:00Z`))}, {t.minutes(chat.minutes)}</small>
                  <span>{chat.note}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <button type="button" className="almanca-link almanca-owner-link" onClick={() => setChoice(true)}>{t.owner}</button>
      </div>
    </main>
  );
}
