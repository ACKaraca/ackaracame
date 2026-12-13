import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';

const authMocks = vi.hoisted(() => ({
  getIdTokenResult: vi.fn(),
  getMultiFactorResolver: vi.fn(),
  onIdTokenChanged: vi.fn(),
  setPersistence: vi.fn(async () => undefined),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(async () => undefined),
}));

const services = vi.hoisted(() => ({ auth: { currentUser: null } }));

vi.mock('firebase/auth', () => ({
  ...authMocks,
  browserLocalPersistence: 'LOCAL',
  browserSessionPersistence: 'SESSION',
  TotpMultiFactorGenerator: {
    FACTOR_ID: 'totp',
    assertionForSignIn: vi.fn(),
  },
}));

vi.mock('firebase/app', () => ({
  FirebaseError: class FirebaseError extends Error {
    code: string;

    constructor(code: string, message = code) {
      super(message);
      this.code = code;
    }
  },
}));

vi.mock('../lib/firebase/client', () => ({
  firebaseConfigured: true,
  getFirebaseServices: () => services,
}));

import { AdminAuthProvider, useAdminAuth } from './AdminAuth';

const adminUser = {
  email: 'admin@ackaraca.me',
  emailVerified: true,
};

const REMEMBER_KEY = 'almanca-oturum';
const signedInAt = (daysAgo: number) => new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toUTCString();

const Probe = () => {
  const auth = useAdminAuth();
  return (
    <div>
      <output>{auth.status}</output>
      <p>{auth.error}</p>
      <button type="button" onClick={() => void auth.login('admin@ackaraca.me', 'secret')}>login</button>
    </div>
  );
};

describe('AdminAuthProvider token validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    authMocks.getIdTokenResult.mockResolvedValue({
      claims: { admin: true },
      signInSecondFactor: 'totp',
      authTime: signedInAt(0),
    });
  });

  it('does not force-refresh from the token listener', async () => {
    authMocks.onIdTokenChanged.mockImplementation((_auth, callback) => {
      void callback(adminUser);
      return vi.fn();
    });

    render(<AdminAuthProvider><Probe /></AdminAuthProvider>);

    await waitFor(() => expect(screen.getByText('authenticated')).toBeInTheDocument());
    expect(authMocks.getIdTokenResult).toHaveBeenCalledWith(adminUser, false);
    expect(authMocks.getIdTokenResult).not.toHaveBeenCalledWith(adminUser, true);
  });

  it('refreshes custom claims once during an explicit login', async () => {
    authMocks.onIdTokenChanged.mockImplementation((_auth, callback) => {
      void callback(null);
      return vi.fn();
    });
    authMocks.signInWithEmailAndPassword.mockResolvedValue({ user: adminUser });

    render(<AdminAuthProvider><Probe /></AdminAuthProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'login' }));

    await waitFor(() => expect(screen.getByText('authenticated')).toBeInTheDocument());
    expect(authMocks.getIdTokenResult).toHaveBeenCalledTimes(1);
    expect(authMocks.getIdTokenResult).toHaveBeenCalledWith(adminUser, true);
    // A studio sign-in ends with the tab and leaves no marker on the device.
    expect(authMocks.setPersistence).toHaveBeenCalledWith(services.auth, 'SESSION');
    expect(window.localStorage.getItem(REMEMBER_KEY)).toBeNull();
  });

  it('keeps a remembered sign-in on the device', async () => {
    authMocks.onIdTokenChanged.mockImplementation((_auth, callback) => {
      void callback(null);
      return vi.fn();
    });
    authMocks.signInWithEmailAndPassword.mockResolvedValue({ user: adminUser });

    render(<AdminAuthProvider remember><Probe /></AdminAuthProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'login' }));

    await waitFor(() => expect(screen.getByText('authenticated')).toBeInTheDocument());
    expect(authMocks.setPersistence).toHaveBeenCalledWith(services.auth, 'LOCAL');
    expect(window.localStorage.getItem(REMEMBER_KEY)).toBe('1');
  });

  it('ends a stored sign-in that is more than seven days old', async () => {
    window.localStorage.setItem(REMEMBER_KEY, '1');
    authMocks.getIdTokenResult.mockResolvedValue({ claims: { admin: true }, signInSecondFactor: 'totp', authTime: signedInAt(8) });
    authMocks.onIdTokenChanged.mockImplementation((_auth, callback) => {
      void callback(adminUser);
      return vi.fn();
    });

    render(<AdminAuthProvider remember><Probe /></AdminAuthProvider>);

    await waitFor(() => expect(screen.getByText('Oturum süresi doldu. Yeniden giriş yapın.')).toBeInTheDocument());
    expect(screen.getByText('signed-out')).toBeInTheDocument();
    expect(authMocks.signOut).toHaveBeenCalledWith(services.auth);
    expect(window.localStorage.getItem(REMEMBER_KEY)).toBeNull();
  });

  it('keeps a stored sign-in that is six days old', async () => {
    window.localStorage.setItem(REMEMBER_KEY, '1');
    authMocks.getIdTokenResult.mockResolvedValue({ claims: { admin: true }, signInSecondFactor: 'totp', authTime: signedInAt(6) });
    authMocks.onIdTokenChanged.mockImplementation((_auth, callback) => {
      void callback(adminUser);
      return vi.fn();
    });

    render(<AdminAuthProvider remember><Probe /></AdminAuthProvider>);

    await waitFor(() => expect(screen.getByText('authenticated')).toBeInTheDocument());
    expect(authMocks.signOut).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(REMEMBER_KEY)).toBe('1');
  });
});
