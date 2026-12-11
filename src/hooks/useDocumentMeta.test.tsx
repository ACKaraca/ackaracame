import { act, renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { AppPreferencesProvider, useAppPreferences } from '../context/AppPreferences';
import { useDocumentMeta } from './useDocumentMeta';

const alternate = (hrefLang: string) =>
  document.head.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${hrefLang}"]`)?.href;

describe('useDocumentMeta locale metadata', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    window.localStorage.clear();
    delete document.documentElement.dataset.langLock;
    document.documentElement.lang = 'tr';
  });

  afterEach(() => {
    delete document.documentElement.dataset.langLock;
  });

  it('publishes an English canonical and reciprocal language alternates', () => {
    renderHook(() => useDocumentMeta({
      title: 'Work — Ahmet Cem Karaca',
      description: 'Selected work.',
      path: '/work',
      locale: 'en',
    }));

    expect(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe('https://ackaraca.me/en/work');
    expect(alternate('tr')).toBe('https://ackaraca.me/work');
    expect(alternate('en')).toBe('https://ackaraca.me/en/work');
    expect(alternate('x-default')).toBe('https://ackaraca.me/work');
    expect(document.documentElement.lang).toBe('en');
    expect(document.querySelector('meta[property="og:url"]')).toHaveAttribute('content', 'https://ackaraca.me/en/work');
  });

  it('does not invent localized variants for permanent product-policy URLs', () => {
    renderHook(() => useDocumentMeta({
      title: 'WhereToGo privacy policy',
      description: 'Privacy policy.',
      path: '/wheretogo/privacy',
      locale: 'tr',
    }));

    expect(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe('https://ackaraca.me/wheretogo/privacy');
    expect(document.querySelector('link[rel="alternate"]')).not.toBeInTheDocument();
  });

  it('locks documentElement.lang via contentLocale and prevents AppPreferencesProvider from overwriting it', () => {
    const wrapper = ({ children }: PropsWithChildren) => (
      <AppPreferencesProvider defaultLocale="en">{children}</AppPreferencesProvider>
    );

    const { result, unmount } = renderHook(() => {
      const prefs = useAppPreferences();
      useDocumentMeta({
        title: 'Studio TOTP kurulumu — ACKaraca',
        description: 'Yönetici hesabı için tek seferlik TOTP ikinci faktör kurulumu.',
        path: '/studio/setup',
        locale: prefs.locale,
        contentLocale: 'tr',
        noIndex: true,
      });
      return prefs;
    }, { wrapper });

    expect(document.documentElement.lang).toBe('tr');
    expect(document.documentElement.dataset.langLock).toBe('tr');
    expect(document.querySelector('meta[property="og:locale"]')).toHaveAttribute('content', 'tr_TR');

    act(() => {
      result.current.setLocale('en');
    });
    expect(document.documentElement.lang).toBe('tr');

    unmount();
    expect(document.documentElement.dataset.langLock).toBeUndefined();
    expect(document.documentElement.lang).toBe('en');
  });
});
