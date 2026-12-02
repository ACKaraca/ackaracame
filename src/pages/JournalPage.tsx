import { ArrowUpRight, BookOpen, FlaskConical, Sparkles } from 'lucide-react';
import { Link } from 'wouter';
import { localize, useAppPreferences } from '../context/AppPreferences';
import { useContent } from '../context/Content';
import { journalEntryPath } from '../domain/content';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import '../styles/learning.css';

const copy = {
  tr: {
    eyebrow: 'Journal / çalışma notları',
    title: 'Kararların arkasındaki düşünceyi açık bırakmak.',
    intro: 'Mimarlık, ürün geliştirme ve çalışan sistemler üzerine uzun biçimli notlar; bitmiş işlerin yanında süreçleri, kısıtları ve öğrenilenleri de görünür kılar.',
    journeyEyebrow: 'Öğrenme Yolculukları / A1 → C1',
    journeyTitle: 'Almanca Yolculuğu (Kişisel Takip & Multimodal AI Kiti)',
    journeyDesc: 'Almanya yüksek lisans hedefi için sıfırdan C1 müfredatı, Kanban görev takibi, aralıklı tekrar (SRS) ve sesli telaffuz koçu.',
    journeyCta: 'Almanca Yolculuğuna Geç',
    archive: 'Yayınlanmış yazılar',
    empty: 'İlk yazı hazırlanıyor. Bu sırada laboratuvardaki aktif deneyleri inceleyebilirsiniz.',
    lab: 'Laboratuvara geç',
    journal: 'Journal',
    release: 'Sürüm notu',
  },
  en: {
    eyebrow: 'Journal / working notes',
    title: 'Keeping the thinking behind decisions visible.',
    intro: 'Long-form notes on architecture, product development, and working systems—making processes, constraints, and lessons as visible as the finished work.',
    journeyEyebrow: 'Learning Journeys / A1 → C1',
    journeyTitle: 'German Journey (Personal Tracker & Multimodal AI Kit)',
    journeyDesc: 'A1-to-C1 German curriculum for Master’s prep, Kanban tracker, spaced repetition (SRS), and multimodal speaking/pronunciation studio.',
    journeyCta: 'Open German Journey',
    archive: 'Published writing',
    empty: 'The first entry is being prepared. Explore the active experiments in the Lab in the meantime.',
    lab: 'Open the Lab',
    journal: 'Journal',
    release: 'Release note',
  },
} as const;

export default function JournalPage() {
  const { journal } = useContent();
  const { locale } = useAppPreferences();
  const t = copy[locale];

  useDocumentMeta({
    title: locale === 'tr' ? 'Journal — Ahmet Cem Karaca' : 'Journal — Ahmet Cem Karaca',
    description: t.intro,
    path: '/journal',
    locale,
  });

  return (
    <main id="main-content" tabIndex={-1} className="page journal-index">
      <header className="page-hero shell">
        <span className="eyebrow">{t.eyebrow}</span>
        <div className="page-hero__grid">
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
        </div>
      </header>

      <section className="section field-notes" aria-labelledby="journal-archive-title">
        <div className="shell">
          <article className="journal-learning-banner" aria-label={t.journeyTitle}>
            <div>
              <span className="journal-learning-banner__eyebrow">{t.journeyEyebrow}</span>
              <h2>{t.journeyTitle}</h2>
              <p>{t.journeyDesc}</p>
            </div>
            <Link href="/journal/almanca-yolculugu" className="learning-btn learning-btn--primary">
              <Sparkles size={16} aria-hidden="true" />
              <span>{t.journeyCta}</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </article>

          <header className="section-heading section-heading--split">
            <div><span className="eyebrow">01 / Archive</span><h2 id="journal-archive-title">{t.archive}</h2></div>
            <BookOpen aria-hidden="true" />
          </header>
          {journal.length ? (
            <div className="field-notes__grid">
              {journal.map((entry) => (
                <Link key={entry.slug} href={journalEntryPath(entry)}>
                  <span>{entry.publishedAt?.slice(0, 10)} · {entry.entryType === 'release-note' ? t.release : t.journal}</span>
                  <h3>{localize(entry.title, locale)}</h3>
                  <p>{localize(entry.excerpt, locale)}</p>
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              ))}
            </div>
          ) : <p className="field-notes__empty">{t.empty}</p>}
          <Link className="lab-contact" href="/lab"><FlaskConical aria-hidden="true" /><span>{t.lab}</span><ArrowUpRight aria-hidden="true" /></Link>
        </div>
      </section>
    </main>
  );
}
