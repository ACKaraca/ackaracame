import { useCallback, useEffect, useRef, useState } from 'react';
import { dateKey, type Chat as ChatRecord, type ChatMode, type ChatTurn } from '../../domain/learning';
import type { OwnerBackend } from '../../lib/learning/backend';
import { startLiveSession, type LiveSession } from '../../lib/learning/live';
import type { Put } from './OwnerApp';

const message = (error: unknown) => (error instanceof Error && error.message ? error.message : 'İstek tamamlanamadı.');
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const Turns = ({ turns }: { turns: readonly ChatTurn[] }) => (
  <ol className="almanca-chat">
    {turns.map((turn, index) => (
      <li key={index} data-who={turn.who}>
        <small>{turn.who === 'me' ? 'Sen' : 'Lena'}</small>
        {turn.text}
      </li>
    ))}
  </ol>
);

export const Chat = ({ chats, backend, put }: { chats: readonly ChatRecord[]; backend: OwnerBackend; put: Put }) => {
  const [mode, setMode] = useState<ChatMode>('push');
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'live' | 'saving'>('idle');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [held, setHeld] = useState(false);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');
  const [recording, setRecording] = useState('');
  const session = useRef<LiveSession | null>(null);

  const finish = useCallback(async () => {
    const active = session.current;
    session.current = null;
    if (!active) return;
    setHeld(false);
    setPhase('saving');
    try {
      const result = await active.stop();
      if (!result.turns.length) {
        setError('Konuşma algılanmadı; kayıt yapılmadı.');
        return;
      }
      const id = `s${Date.now().toString(36)}`;
      const minutes = Math.min(60, Math.max(1, Math.round(result.seconds / 60)));
      // The transcript is worth keeping even when the summary or the upload fails.
      const [summary, audio] = await Promise.all([
        backend.chatSummary({ turns: result.turns, minutes }).catch(() => null),
        result.audio ? backend.saveRecording(id, result.audio).catch(() => '') : '',
      ]);
      if (!summary) setError('Özet hazırlanamadı; döküm kaydedildi.');
      await put('chats', [{
        id,
        date: dateKey(),
        minutes,
        note: summary?.note ?? '',
        summary: summary?.summary ?? '',
        points: summary?.points ?? [],
        turns: result.turns,
        audio,
        isPublic: true,
        createdAt: new Date().toISOString(),
      }]);
      setRecording('');
      setOpenId(id);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPhase('idle');
    }
  }, [backend, put]);

  // Leaving the screen ends the conversation without saving it.
  useEffect(() => () => { void session.current?.stop(); }, []);

  useEffect(() => {
    if (phase !== 'live' || !session.current) return undefined;
    const endsAt = Date.now() + session.current.maxMinutes * 60_000;
    const tick = () => {
      const seconds = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setLeft(seconds);
      if (!seconds) void finish();
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [phase, finish]);

  const start = async () => {
    setError('');
    setTurns([]);
    setPhase('connecting');
    try {
      session.current = await startLiveSession({
        mode,
        token: () => backend.liveToken(mode),
        onTurns: setTurns,
        onClosed: () => { void finish(); },
      });
      setPhase('live');
    } catch (failure) {
      setError(message(failure));
      setPhase('idle');
    }
  };

  const press = () => {
    session.current?.press();
    setHeld(true);
  };
  const release = () => {
    session.current?.release();
    setHeld(false);
  };

  const open = chats.find((chat) => chat.id === openId);
  if (open && phase === 'idle') {
    return (
      <>
        <p className="almanca-note">{shortDate(open.createdAt)}, {open.minutes} dk</p>
        {error ? <p className="almanca-error" role="alert">{error}</p> : null}
        {open.summary ? <p>{open.summary}</p> : null}
        {open.points.length ? (
          <ul className="almanca-notes">
            {open.points.map((point, index) => <li key={index}>{point}</li>)}
          </ul>
        ) : null}
        {recording ? (
          <audio className="almanca-recording" controls autoPlay src={recording} />
        ) : open.audio ? (
          <button
            type="button"
            className="almanca-link"
            onClick={() => {
              backend.recordingUrl(open.audio).then(setRecording).catch(() => setError('Kayıt açılamadı.'));
            }}
          >
            Kaydı dinle
          </button>
        ) : null}
        <h2>Döküm</h2>
        <Turns turns={open.turns} />
        {open.note ? (
          <>
            <h2>Ziyaretçi notu</h2>
            <p>{open.note}</p>
            <label className="almanca-check">
              <input type="checkbox" checked={open.isPublic} onChange={(event) => { void put('chats', [{ ...open, isPublic: event.target.checked }]); }} />
              Ziyaretçilere göster
            </label>
          </>
        ) : null}
        <button
          type="button"
          className="button button--primary almanca-main"
          onClick={() => {
            setOpenId('');
            setRecording('');
            setError('');
          }}
        >
          Yeni sohbet
        </button>
      </>
    );
  }

  if (phase === 'live' || phase === 'saving') {
    const saving = phase === 'saving';
    return (
      <>
        {/* Only the latest lines, so the button stays under the thumb on a phone. */}
        <Turns turns={turns.slice(-4)} />
        {mode === 'push' && !saving ? (
          <>
            <button
              type="button"
              className="button button--primary almanca-main almanca-hold"
              data-recording={held || undefined}
              onPointerDown={press}
              onPointerUp={release}
              onPointerCancel={release}
              onPointerLeave={() => { if (held) release(); }}
              onKeyDown={(event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) press(); }}
              onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') release(); }}
              onContextMenu={(event) => event.preventDefault()}
            >
              {held ? 'Bırakınca Lena yanıtlar' : 'Basılı tut, konuş'}
            </button>
            <button type="button" className="almanca-link" onClick={() => { void finish(); }}>Sohbeti bitir, kalan {clock(left)}</button>
          </>
        ) : (
          <button type="button" className="button button--primary almanca-main" disabled={saving} onClick={() => { void finish(); }}>
            {saving ? 'Özet hazırlanıyor…' : `Sohbeti bitir, kalan ${clock(left)}`}
          </button>
        )}
      </>
    );
  }

  const earlier = [...chats].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <label className="almanca-field">Konuşma biçimi
        <select value={mode} disabled={phase !== 'idle'} onChange={(event) => setMode(event.target.value === 'open' ? 'open' : 'push')}>
          <option value="push">Basılı tut, konuş</option>
          <option value="open">Açık mikrofon</option>
        </select>
      </label>
      {error ? <p className="almanca-error" role="alert">{error}</p> : null}
      <button type="button" className="button button--primary almanca-main" disabled={phase !== 'idle'} onClick={() => { void start(); }}>
        {phase === 'connecting' ? 'Bağlanıyor…' : 'Sohbeti başlat'}
      </button>
      {earlier.length ? (
        <ul className="almanca-list">
          {earlier.map((chat) => (
            <li key={chat.id}>
              <button type="button" onClick={() => { setOpenId(chat.id); setRecording(''); setError(''); }}>
                <span>{shortDate(chat.createdAt)}</span>
                <span>{chat.minutes} dk{chat.isPublic && chat.note ? ', yayında' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
};
