import { act, renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { vi } from 'vitest';
import { AppPreferencesProvider, useAppPreferences } from '../context/AppPreferences';
import { useDocumentMeta } from './useDocumentMeta';

const alternate = (hrefLang: string) =>
  document.head.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${hrefLang}"]`)?.href;

const structuredDataScript = () =>
  document.head.querySelector<HTMLScriptElement>('script[data-ack-structured-data]');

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

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('skips document.head queries and keeps the JSON-LD script intact when re-rendered with an equal inline structuredData object', () => {
    const querySelectorSpy = vi.spyOn(document.head, 'querySelector');
    const querySelectorAllSpy = vi.spyOn(document.head, 'querySelectorAll');

    const { rerender } = renderHook(
      ({ jobTitle }: { jobTitle: string }) => useDocumentMeta({
        title: 'Ahmet Cem Karaca',
        description: 'Portfolio.',
        path: '/',
        locale: 'en',
        type: 'profile',
        structuredData: {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: 'Ahmet Cem Karaca',
          jobTitle,
        },
      }),
      { initialProps: { jobTitle: 'Architecture student and product developer' } },
    );

    const initialHeadQueries = querySelectorSpy.mock.calls.length + querySelectorAllSpy.mock.calls.length;
    expect(initialHeadQueries).toBeGreaterThanOrEqual(19);

    const initialScript = structuredDataScript();
    expect(initialScript).not.toBeNull();

    querySelectorSpy.mockClear();
    querySelectorAllSpy.mockClear();

    // Re-render with a fresh inline object literal containing identical content
    rerender({ jobTitle: 'Architecture student and product developer' });

    const rerenderHeadQueries = querySelectorSpy.mock.calls.length + querySelectorAllSpy.mock.calls.length;
    expect(rerenderHeadQueries).toBe(0);
    expect(structuredDataScript()).toBe(initialScript);
  });

  it('updates or removes script[data-ack-structured-data] without rewriting meta tags and preserves < escaping', () => {
    const querySelectorSpy = vi.spyOn(document.head, 'querySelector');
    const querySelectorAllSpy = vi.spyOn(document.head, 'querySelectorAll');

    type Props = { structuredData?: Record<string, unknown> };
    const { rerender, unmount } = renderHook(
      ({ structuredData }: Props) => useDocumentMeta({
        title: 'Ahmet Cem Karaca',
        description: 'Portfolio.',
        path: '/',
        locale: 'en',
        structuredData,
      }),
      {
        initialProps: {
          structuredData: { '@type': 'Person', name: 'Ahmet Cem Karaca' },
        } as Props,
      },
    );

    const initialMetaDescription = document.head.querySelector('meta[name="description"]');
    expect(structuredDataScript()?.text).toBe('{"@type":"Person","name":"Ahmet Cem Karaca"}');

    querySelectorSpy.mockClear();
    querySelectorAllSpy.mockClear();

    // Update structuredData with content containing '<' to verify script-breakout escaping
    rerender({
      structuredData: { '@type': 'Person', name: 'Ahmet </script> Karaca' },
    });

    const updateSelectors = querySelectorSpy.mock.calls.map(([selector]) => selector);
    expect(updateSelectors.every((selector) => selector === 'script[data-ack-structured-data]')).toBe(true);
    expect(querySelectorAllSpy).not.toHaveBeenCalled();
    expect(structuredDataScript()?.text).toBe('{"@type":"Person","name":"Ahmet \\u003c/script> Karaca"}');
    expect(document.head.querySelector('meta[name="description"]')).toBe(initialMetaDescription);

    querySelectorSpy.mockClear();
    querySelectorAllSpy.mockClear();

    // Clear structuredData to undefined
    rerender({ structuredData: undefined });

    const clearSelectors = querySelectorSpy.mock.calls.map(([selector]) => selector);
    expect(clearSelectors.every((selector) => selector === 'script[data-ack-structured-data]')).toBe(true);
    expect(querySelectorAllSpy).not.toHaveBeenCalled();
    expect(structuredDataScript()).toBeNull();

    // Re-add structuredData and verify unmount cleanup removes the script
    rerender({ structuredData: { '@type': 'Person', name: 'Ahmet Cem Karaca' } });
    expect(structuredDataScript()).not.toBeNull();

    unmount();
    expect(structuredDataScript()).toBeNull();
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
