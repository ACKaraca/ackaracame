import { act, render, screen } from '@testing-library/react';
import { Router } from 'wouter';
import { AppPreferencesProvider, useAppPreferences } from '../context/AppPreferences';
import StudioMfaSetupPage from './StudioMfaSetupPage';

const PreferenceSyncProbe = () => {
  const { setLocale } = useAppPreferences();
  return (
    <button type="button" onClick={() => setLocale('en')}>
      Sync EN
    </button>
  );
};

describe('StudioMfaSetupPage language-locked metadata', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.head.innerHTML = '';
    delete document.documentElement.dataset.langLock;
    document.documentElement.lang = 'en';
  });

  afterEach(() => {
    delete document.documentElement.dataset.langLock;
  });

  it('locks documentElement.lang to tr and sets a Turkish meta description even under an English preference', () => {
    window.localStorage.setItem('ack.locale', 'en');

    const { unmount } = render(
      <Router>
        <AppPreferencesProvider defaultLocale="en">
          <PreferenceSyncProbe />
          <StudioMfaSetupPage />
        </AppPreferencesProvider>
      </Router>,
    );

    expect(document.documentElement.lang).toBe('tr');
    expect(document.documentElement.dataset.langLock).toBe('tr');
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute(
      'content',
      'Yönetici hesabı için tek seferlik TOTP ikinci faktör kurulumu.',
    );
    expect(document.head.querySelector('meta[property="og:locale"]')).toHaveAttribute('content', 'tr_TR');

    act(() => {
      screen.getByRole('button', { name: 'Sync EN' }).click();
    });

    expect(document.documentElement.lang).toBe('tr');

    unmount();
    expect(document.documentElement.dataset.langLock).toBeUndefined();
  });
});
