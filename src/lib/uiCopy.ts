import type { Locale } from '../context/AppPreferences';
import type { JournalEntry } from '../domain/content';

export interface ErrorBoundaryCopy {
  eyebrow: string;
  heading: string;
  body: string;
  reload: string;
}

export interface LocaleToggleCopy {
  label: string;
  ariaLabel: string;
}

export interface JournalUiCopy {
  archiveEyebrow: string;
  entryTypes: Record<JournalEntry['entryType'], string>;
}

export interface UiCopy {
  skipToContent: string;
  loading: string;
  localeToggle: LocaleToggleCopy;
  errorBoundary: ErrorBoundaryCopy;
  journal: JournalUiCopy;
}

export const uiCopy: Record<Locale, UiCopy> = {
  tr: {
    skipToContent: 'İçeriğe geç',
    loading: 'Yükleniyor',
    localeToggle: {
      label: 'TR',
      ariaLabel: 'Türkçeye geç',
    },
    errorBoundary: {
      eyebrow: 'Yüzey kurtarma',
      heading: 'Bu yüzey yüklenemedi.',
      body: 'Sayfayı güvenli biçimde yeniden yükleyerek devam edebilirsiniz.',
      reload: 'Yeniden yükle',
    },
    journal: {
      archiveEyebrow: '01 / Arşiv',
      entryTypes: {
        'lab-note': 'Lab notu',
        'release-note': 'Sürüm notu',
        journal: 'Journal',
      },
    },
  },
  en: {
    skipToContent: 'Skip to content',
    loading: 'Loading',
    localeToggle: {
      label: 'EN',
      ariaLabel: 'Switch to English',
    },
    errorBoundary: {
      eyebrow: 'Render recovery',
      heading: 'This surface could not load.',
      body: 'Reload the page safely to continue.',
      reload: 'Reload page',
    },
    journal: {
      archiveEyebrow: '01 / Archive',
      entryTypes: {
        'lab-note': 'Lab note',
        'release-note': 'Release note',
        journal: 'Journal',
      },
    },
  },
};

export const resolveDocumentLocale = (): Locale => {
  if (typeof document === 'undefined') return 'tr';
  const lang = document.documentElement.lang.trim().toLowerCase();
  return lang === 'en' || lang.startsWith('en-') ? 'en' : 'tr';
};
