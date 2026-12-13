import { useEffect, useState, type FormEvent } from 'react';
import { AdminAuthProvider, useAdminAuth } from '../../context/AdminAuth';
import { LOCAL_DEV, type OwnerBackend } from '../../lib/learning/backend';
import OwnerApp from './OwnerApp';

interface Props { onReady: () => void; onExit: () => void }

const Loaded = ({ onReady, onExit }: Props) => {
  const [backend, setBackend] = useState<OwnerBackend | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    // Written so the production bundle keeps only the Firebase branch.
    (import.meta.env.DEV && LOCAL_DEV ? import('../../lib/learning/dev') : import('../../lib/learning/firebase'))
      .then((module) => module.createOwnerBackend())
      .then((created) => {
        if (!active) return;
        setBackend(created);
        onReady();
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [onReady]);

  if (failed) return <p className="almanca-owner almanca-note" role="alert">Çalışma alanı açılamadı. Sayfayı yenileyin.</p>;
  if (!backend) return <p className="almanca-owner almanca-note" aria-busy="true">Yükleniyor…</p>;
  return <OwnerApp backend={backend} onExit={onExit} />;
};

const SignIn = ({ onReady, onExit }: Props) => {
  const auth = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');

  if (auth.status === 'authenticated') {
    return <Loaded onReady={onReady} onExit={() => { void auth.logout().finally(onExit); }} />;
  }
  if (auth.status === 'misconfigured') {
    return <p className="almanca-owner almanca-note" role="alert">Firebase yapılandırılmamış.</p>;
  }

  if (auth.status === 'loading' && !email) {
    return <p className="almanca-owner almanca-note" aria-busy="true">Yükleniyor…</p>;
  }

  const mfa = auth.status === 'mfa-required';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void (mfa ? auth.verifyMfa(code) : auth.login(email, password));
  };

  return (
    <form className="almanca-owner almanca-form" onSubmit={submit} >
      <h1>Sahip girişi</h1>
      {mfa ? (
        <label>Doğrulama kodu
          <input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus />
        </label>
      ) : (
        <>
          <label>E-posta
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required />
          </label>
          <label>Parola
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
          </label>
        </>
      )}
      {auth.error ? <p className="almanca-error" role="alert">{auth.error}</p> : null}
      <button type="submit" className="button button--primary">
        {mfa ? 'Kodu doğrula' : 'Giriş yap'}
      </button>
      <button type="button" className="almanca-link" onClick={() => { auth.cancelMfa(); onExit(); }}>Vazgeç</button>
    </form>
  );
};

export default function OwnerRoot(props: Props) {
  // Development runs on the local store without a sign-in; see lib/learning/backend.ts.
  if (LOCAL_DEV) return <Loaded {...props} />;
  return <AdminAuthProvider remember><SignIn {...props} /></AdminAuthProvider>;
}
