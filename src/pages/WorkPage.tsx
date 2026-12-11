import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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

export default function WorkPage() {
  const { projects, settings } = useContent();
  const { locale, motionEnabled } = useAppPreferences();
  const t = labels[locale];
  const acceptingInquiries = isAcceptingInquiries(settings.availability);
  const [filter, setFilter] = useState<WorkFilter>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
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
  }, [projects, search, filter, locale]);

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

        {filtered.length ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={filter} className="project-grid project-grid--archive">
              {filtered.map((project, index) => (
                <motion.div
                  key={project.slug}
                  className="project-grid__flip"
                  initial={motionEnabled ? { rotateY: -90, opacity: 0 } : false}
                  animate={{ rotateY: 0, opacity: 1, transition: { duration: 0.38, delay: Math.min(index, 8) * 0.045, ease: [0.22, 1, 0.36, 1] } }}
                  exit={motionEnabled ? { rotateY: 90, opacity: 0, transition: { duration: 0.22, delay: Math.min(index, 8) * 0.025, ease: [0.4, 0, 1, 1] } } : { opacity: 1 }}
                >
                  <ProjectCard project={project} index={index} />
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>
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
