import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Link } from 'wouter';
import { useAppPreferences, localize } from '../context/AppPreferences';
import { useContent } from '../context/Content';
import { ArchitecturePortfolioCard } from '../components/projects/ArchitecturePortfolioCard';
import { ProjectCard } from '../components/projects/ProjectCard';
import { LiveStatusRegion } from '../components/ui/LiveStatusRegion';
import type { PortfolioProject } from '../domain/content';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { isAcceptingInquiries } from '../lib/availability';

type WorkFilter = 'all' | 'software' | 'architecture' | 'hybrid' | 'game' | 'experiment';

const labels = {
  tr: {
    eyebrow: 'İş arşivi',
    title: 'Ürünler, sistemler ve deneyler.',
    intro: 'Her çalışma; problem, kararlar ve teknik omurga üzerinden okunabilecek bağımsız bir vaka çalışmasıdır.',
    search: 'Projelerde ara',
    all: 'Tümü', software: 'Yazılım', architecture: 'Mimarlık', hybrid: 'Hibrit', game: 'Oyunlar', experiment: 'Deneyler',
    result: 'sonuç', empty: 'Bu filtrelerle eşleşen bir çalışma yok.', reset: 'Filtreleri temizle', filters: 'Filtreler', archive: 'Proje arşivi',
  },
  en: {
    eyebrow: 'Work archive',
    title: 'Products, systems, and experiments.',
    intro: 'Each project is a self-contained case study, readable through its problem, decisions, and technical spine.',
    search: 'Search projects',
    all: 'All', software: 'Software', architecture: 'Architecture', hybrid: 'Hybrid', game: 'Games', experiment: 'Experiments',
    result: 'results', empty: 'No work matches these filters.', reset: 'Clear filters', filters: 'Filters', archive: 'Project archive',
  },
} as const;

const WORK_FILTERS: WorkFilter[] = ['all', 'software', 'architecture', 'hybrid', 'game', 'experiment'];

const matchesWorkFilter = (project: PortfolioProject, filter: WorkFilter): boolean => {
  if (filter === 'all') return true;
  if (filter === 'game' || filter === 'experiment') return project.format === filter;
  // Games are listed under their own filter rather than mixed into discipline views.
  return project.discipline === filter && project.format !== 'game';
};

const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').toLowerCase();

const FLIP_EXIT_DURATION_MS = 220;
const FLIP_EXIT_STAGGER_MS = 25;
const FLIP_ENTER_DURATION_MS = 380;
const FLIP_ENTER_STAGGER_MS = 45;
const FLIP_MAX_STAGGER_INDEX = 8;

type FilterTransitionPhase = 'idle' | 'exiting' | 'entering';

const filterProjects = (projects: readonly PortfolioProject[], filter: WorkFilter, search: string, locale: 'tr' | 'en') => {
  const needle = normalize(search.trim());
  return projects.filter((project) => {
    const matchesFilter = matchesWorkFilter(project, filter);
    const haystack = normalize([
      localize(project.title, locale),
      localize(project.dek, locale),
      project.discipline,
      project.format,
      ...project.technologies,
      ...project.topics,
    ].join(' '));
    return matchesFilter && (!needle || haystack.includes(needle));
  });
};

export default function WorkPage() {
  const { projects, settings } = useContent();
  const { locale, motionEnabled } = useAppPreferences();
  const t = labels[locale];
  const acceptingInquiries = isAcceptingInquiries(settings.availability);
  const [filter, setFilter] = useState<WorkFilter>('all');
  const [search, setSearch] = useState('');
  const [transition, setTransition] = useState<{ displayedFilter: WorkFilter; phase: FilterTransitionPhase }>({
    displayedFilter: 'all',
    phase: 'idle',
  });

  if (!motionEnabled) {
    if (transition.displayedFilter !== filter || transition.phase !== 'idle') {
      setTransition({ displayedFilter: filter, phase: 'idle' });
    }
  } else if (transition.displayedFilter !== filter && transition.phase !== 'exiting') {
    setTransition((prev) => ({ displayedFilter: prev.displayedFilter, phase: 'exiting' }));
  }

  const filtered = useMemo(
    () => filterProjects(projects, filter, search, locale),
    [projects, search, filter, locale],
  );

  const displayedProjects = useMemo(
    () => (transition.displayedFilter === filter ? filtered : filterProjects(projects, transition.displayedFilter, search, locale)),
    [transition.displayedFilter, filter, filtered, projects, search, locale],
  );

  const displayedCount = displayedProjects.length;

  useEffect(() => {
    if (!motionEnabled) return undefined;

    if (transition.phase === 'exiting') {
      const exitMs = displayedCount > 0
        ? FLIP_EXIT_DURATION_MS + Math.min(displayedCount - 1, FLIP_MAX_STAGGER_INDEX) * FLIP_EXIT_STAGGER_MS
        : 0;
      const timeout = window.setTimeout(() => {
        setTransition({ displayedFilter: filter, phase: 'entering' });
      }, exitMs);
      return () => window.clearTimeout(timeout);
    }

    if (transition.phase === 'entering') {
      const enterMs = FLIP_ENTER_DURATION_MS + Math.min(Math.max(0, displayedCount - 1), FLIP_MAX_STAGGER_INDEX) * FLIP_ENTER_STAGGER_MS;
      const timeout = window.setTimeout(() => {
        setTransition((prev) => (prev.phase === 'entering' ? { ...prev, phase: 'idle' } : prev));
      }, enterMs);
      return () => window.clearTimeout(timeout);
    }

    return undefined;
  }, [motionEnabled, transition.phase, filter, displayedCount]);

  useDocumentMeta({
    title: locale === 'tr' ? 'İşler — Ahmet Cem Karaca' : 'Work — Ahmet Cem Karaca',
    description: t.intro,
    path: '/work',
    locale,
  });

  const filters = WORK_FILTERS.filter(
    (item) => item === 'all' || projects.some((project) => matchesWorkFilter(project, item)),
  );

  return (
    <main id="main-content" tabIndex={-1} className="page work-page">
      <header className="page-hero shell">
        <span className="eyebrow">{t.eyebrow}</span>
        <div className="page-hero__grid">
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
        </div>
      </header>

      <section className="shell work-browser" aria-labelledby="work-browser-title">
        <h2 id="work-browser-title" className="sr-only">{t.archive}</h2>
        <div className="work-toolbar">
          <div className="work-toolbar__filters" role="group" aria-label={t.filters}>
            <SlidersHorizontal aria-hidden="true" />
            {filters.map((item) => (
              <button key={item} type="button" onClick={() => setFilter(item)} className={filter === item ? 'is-active' : ''} aria-pressed={filter === item}>
                {t[item]}
              </button>
            ))}
          </div>
          <label className="work-search">
            <span className="sr-only">{t.search}</span>
            <Search aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} type="search" />
          </label>
        </div>
        <LiveStatusRegion className="work-result-count">
          {filtered.length === 0 ? (
            <>
              <strong>0</strong> {t.result} — {t.empty}
            </>
          ) : (
            <>
              <strong>{filtered.length}</strong> {t.result}
            </>
          )}
        </LiveStatusRegion>

        {displayedProjects.length ? (
          <div key={transition.displayedFilter} className="project-grid project-grid--archive" data-filter-phase={transition.phase}>
            {displayedProjects.map((project, index) => {
              const flipPhaseClass = transition.phase === 'exiting'
                ? ' project-grid__flip--exit'
                : transition.phase === 'entering'
                  ? ' project-grid__flip--enter'
                  : '';
              const delayMs = transition.phase === 'exiting'
                ? Math.min(index, FLIP_MAX_STAGGER_INDEX) * FLIP_EXIT_STAGGER_MS
                : transition.phase === 'entering'
                  ? Math.min(index, FLIP_MAX_STAGGER_INDEX) * FLIP_ENTER_STAGGER_MS
                  : 0;
              return (
                <div
                  key={project.slug}
                  className={`project-grid__flip${flipPhaseClass}`}
                  style={transition.phase !== 'idle' ? ({ '--flip-delay': `${delayMs}ms` } as CSSProperties) : undefined}
                >
                  <ProjectCard project={project} index={index} />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <p>{t.empty}</p>
            <button type="button" className="button button--ghost" onClick={() => { setFilter('all'); setSearch(''); }}>{t.reset}</button>
          </div>
        )}
      </section>

      <ArchitecturePortfolioCard />

      <aside className="work-page__contact shell">
        <span>{acceptingInquiries ? (locale === 'tr' ? 'Benzer bir sistem üzerine mi düşünüyorsunuz?' : 'Thinking about a system like this?') : (locale === 'tr' ? 'Şu anda yeni görüşme almıyorum; çalışma yaklaşımımı inceleyebilirsiniz.' : 'I am not taking new enquiries right now; you can still explore how I work.')}</span>
        {acceptingInquiries ? <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a> : <Link href="/about">{locale === 'tr' ? 'Profili oku' : 'Read the profile'}</Link>}
      </aside>
    </main>
  );
}
