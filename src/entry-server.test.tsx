import { allEntries } from './data/portfolio';
import type { JournalEntry } from './domain/content';
import {
  findPublishedEntryForPath,
  publishedEntryPaths,
  render,
  resolveMeta,
  staticPaths,
} from './entry-server';

const reference = allEntries[0];
if (!reference) throw new Error('Expected at least one editorial entry fixture.');

const publishedEntry = (entryType: JournalEntry['entryType'], slug: string): JournalEntry => ({
  ...reference,
  slug,
  entryType,
  status: 'published',
  publishedAt: '2026-08-04T12:00:00.000Z',
  cover: { ...reference.cover, slug },
  seo: { ...reference.seo, noIndex: false },
});

describe('localized static portfolio output', () => {
  it('renders the English namespace with prefixed internal links', () => {
    const html = render('/en/work');
    expect(html).toContain('Work archive');
    expect(html).toContain('href="/en/about"');
    expect(html).toContain('href="/en/work/');
    expect(html).not.toContain('href="/about"');
  });

  it('localizes SEO values and publishes a complete static path pair', () => {
    expect(resolveMeta('/en/about')).toMatchObject({
      locale: 'en',
      title: 'Profile — Ahmet Cem Karaca',
      canonical: 'https://ackaraca.me/en/about',
      alternates: {
        tr: 'https://ackaraca.me/about',
        en: 'https://ackaraca.me/en/about',
        xDefault: 'https://ackaraca.me/about',
      },
    });
    expect(staticPaths).toContain('/work');
    expect(staticPaths).toContain('/en/work');
    expect(staticPaths).toContain('/journal');
    expect(staticPaths).toContain('/en/journal');
    expect(staticPaths).toContain('/journal/almanca-yolculugu');
    expect(staticPaths).toContain('/en/journal/almanca-yolculugu');
    expect(staticPaths).toContain('/en/work/attalus');
    expect(staticPaths).not.toContain('/en/wheretogo/privacy');
  });

  it('prerenders published lab notes and release notes at their canonical route families', () => {
    const labNote = publishedEntry('lab-note', 'published-lab-note');
    const releaseNote = publishedEntry('release-note', 'published-release-note');
    const journal = publishedEntry('journal', 'published-journal');

    expect(publishedEntryPaths([labNote, releaseNote, journal])).toEqual([
      '/lab/published-lab-note',
      '/journal/published-release-note',
      '/journal/published-journal',
    ]);
    expect(findPublishedEntryForPath([labNote, releaseNote], '/lab/published-lab-note')).toBe(labNote);
    expect(findPublishedEntryForPath([labNote, releaseNote], '/journal/published-release-note')).toBe(releaseNote);
    expect(findPublishedEntryForPath([labNote], '/journal/published-lab-note')).toBeUndefined();
    expect(findPublishedEntryForPath([releaseNote], '/lab/published-release-note')).toBeUndefined();
  });

  it('prerenders the German journey as the visitor face, without a dated number or owner tools', () => {
    const html = render('/journal/almanca-yolculugu');
    expect(html).toContain('Dil belgesine');
    expect(html).toContain('Cilt 4');
    expect(html).not.toMatch(/[0-9]+ gün<\/em>/u);
    expect(html).not.toContain('Çalışmayı başlat');
    expect(render('/en/journal/almanca-yolculugu')).toContain('language certificate');
  });

  it('renders single-language skip links and target-language locale toggles in SSR markup', () => {
    const trHtml = render('/work');
    expect(trHtml).toContain('<a class="skip-link" href="#main-content">İçeriğe geç</a>');
    expect(trHtml).not.toContain('İçeriğe geç / Skip to content');
    expect(trHtml).toContain('lang="en"');
    expect(trHtml).toContain('<span class="sr-only">— Switch to English</span>');
    expect(trHtml).not.toContain('aria-label="Switch to English"');

    const enHtml = render('/en/work');
    expect(enHtml).toContain('<a class="skip-link" href="#main-content">Skip to content</a>');
    expect(enHtml).not.toContain('İçeriğe geç / Skip to content');
    expect(enHtml).toContain('lang="tr"');
    expect(enHtml).toContain('<span class="sr-only">— Türkçeye geç</span>');
  });

  it('prerenders /, /classic, /work, and /about without throwing or hiding reveal content', () => {
    const homeHtml = render('/');
    const classicHtml = render('/classic');
    const workHtml = render('/work');
    const aboutHtml = render('/about');

    expect(homeHtml).toContain('corridor');
    expect(classicHtml).toContain('availability--enter');
    expect(classicHtml).toContain('stats-band');
    expect(workHtml).toContain('project-grid--archive');
    expect(aboutHtml).toContain('architecture-portfolio');

    for (const html of [homeHtml, classicHtml, workHtml, aboutHtml]) {
      expect(html).not.toContain('reveal--hidden');
    }
  });
});

describe('app store legal pages', () => {
  it.each(['wheretogo', 'dua', 'hypcas', 'tilery'])('prerenders the %s deletion page with the developer name', (app) => {
    const path = `/${app}/account-delete`;
    expect(staticPaths).toContain(path);
    expect(render(path)).toContain('ACKARACA (Ahmet Cem Karaca)');
  });
});
