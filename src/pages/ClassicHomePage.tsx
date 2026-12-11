import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Command } from 'lucide-react';
import { Link } from 'wouter';
import { useAppPreferences, localize } from '../context/AppPreferences';
import { useContent } from '../context/Content';
import { Marquee } from '../components/experience/Marquee';
import { ProjectConstellation } from '../components/experience/ProjectConstellation';
import { Reveal } from '../components/experience/Reveal';
import { ProjectCard } from '../components/projects/ProjectCard';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { usePointerGlow } from '../hooks/usePointerGlow';
import { availabilityLabel, isAcceptingInquiries } from '../lib/availability';
import { setViewMode } from '../lib/viewMode';

const copy = {
  tr: {
    status: 'Yeni iş ve işbirliği görüşmelerine açık',
    kicker: 'Portfolyo',
    headlineA: 'Tasarlar,',
    headlineB: 'kodlar,',
    headlineC: 'uygulamalar.',
    intro: 'Seçili projeler: yapay zekâ destekli mimarlık araçları, üretkenlik sistemleri, birçok dalda mobil uygulamalar.',
    exploreWork: 'Seçili işleri incele',
    search: 'Projelerimde ara',
    searchHint: 'AI, mimarlık, mobil veya kullandığım araçları yazın',
    selectedEyebrow: 'Seçili işler / 2025—2026',
    selectedTitle: 'Fikirden çalışan sisteme.',
    selectedBody: 'Araştırma, mimari düşünce ve yazılımın birbirine karıştığı seçilmiş deneyler.',
    allWork: 'Tüm işleri gör',
    methodEyebrow: 'Odak alanları',
    methodTitle: 'Dört alan, tek portfolyo.',
    focus1: 'AI × Mimarlık',
    focus1Body: 'Yapay zekâ destekli mimari araçlar, brief toplama ve tasarım süreçleri.',
    focus2: 'Mobil',
    focus2Body: 'iOS ve Android için keşif, üretkenlik ve niş alan uygulamaları.',
    focus3: 'Web',
    focus3Body: 'Portfolyo, dashboard ve tam stack web ürünleri.',
    focus4: 'Üretkenlik',
    focus4Body: 'İş akışı, otomasyon ve kişisel sistem araçları.',
    profileEyebrow: 'Kısa profil',
    profileTitle: 'Mimarlık öğrencisi, ürün kurucusu ve bağımsız geliştirici.',
    profileBody: 'ACKARACA LIMITED çatısı altında; yapay zekâ destekli mimarlık araçlarından üretkenlik ve mobil keşif ürünlerine uzanan projeler geliştiriyorum.',
    readProfile: 'Profili oku',
    projectCount: 'seçili proje',
    disciplineCount: 'çalışma alanı',
    technologyCount: 'araç ve teknoloji',
    languages: 'TR + EN',
    languagesLabel: 'iki dilli anlatım',
    scroll: 'Kaydır',
    statsLabel: 'Pratik özeti',
  },
  en: {
    status: 'Open to work and collaboration conversations',
    kicker: 'Portfolio',
    headlineA: 'Designs,',
    headlineB: 'codes,',
    headlineC: 'applications.',
    intro: 'Selected projects: AI-assisted architecture tools, productivity systems, and mobile applications across many domains.',
    exploreWork: 'Explore selected work',
    search: 'Search my work',
    searchHint: 'Try AI, architecture, mobile, or a tool I use',
    selectedEyebrow: 'Selected work / 2025—2026',
    selectedTitle: 'From an idea to a working system.',
    selectedBody: 'Selected experiments where research, architectural thinking, and software start to overlap.',
    allWork: 'View all work',
    methodEyebrow: 'Focus areas',
    methodTitle: 'Four domains, one portfolio.',
    focus1: 'AI × Architecture',
    focus1Body: 'AI-assisted architecture tools, brief gathering, and design workflows.',
    focus2: 'Mobile',
    focus2Body: 'Discovery, productivity, and niche apps for iOS and Android.',
    focus3: 'Web',
    focus3Body: 'Portfolios, dashboards, and full-stack web products.',
    focus4: 'Productivity',
    focus4Body: 'Workflow, automation, and personal system tools.',
    profileEyebrow: 'Short profile',
    profileTitle: 'Architecture student, product founder, and independent developer.',
    profileBody: 'Through ACKARACA LIMITED, I build projects spanning AI-assisted architecture tools, productivity systems, and mobile discovery products.',
    readProfile: 'Read the profile',
    projectCount: 'selected projects',
    disciplineCount: 'practice areas',
    technologyCount: 'tools & technologies',
    languages: 'TR + EN',
    languagesLabel: 'bilingual narrative',
    scroll: 'Scroll',
    statsLabel: 'Practice summary',
  },
} as const;

const subscribeNoop = () => () => undefined;
const canRunCountUp = () => typeof IntersectionObserver !== 'undefined' && typeof requestAnimationFrame !== 'undefined';

/** Evaluates cubic-bezier(0.22, 1, 0.36, 1) for a normalized progress t in [0, 1]. */
const easeOutQuinticBezier = (x: number): number => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const x1 = 0.22;
  const y1 = 1;
  const x2 = 0.36;
  const y2 = 1;
  const sampleX = (t: number) => ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleXDerivative = (t: number) => (3 * (1 - 3 * x2 + 3 * x1) * t + 2 * (3 * x2 - 6 * x1)) * t + 3 * x1;
  const sampleY = (t: number) => ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;

  let t = x;
  for (let i = 0; i < 6; i += 1) {
    const dx = sampleX(t) - x;
    const slope = sampleXDerivative(t);
    if (Math.abs(dx) < 1e-5 || Math.abs(slope) < 1e-6) break;
    t = Math.min(1, Math.max(0, t - dx / slope));
  }
  return sampleY(t);
};

const COUNT_UP_DURATION_MS = 1500;

export const CountUp = ({ value }: { value: number }) => {
  const { motionEnabled } = useAppPreferences();
  const canAnimate = useSyncExternalStore(subscribeNoop, canRunCountUp, () => false);
  const shouldAnimate = motionEnabled && canAnimate;
  const ref = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<{ target: number; current: number; done: boolean }>({
    target: value,
    current: 0,
    done: false,
  });

  useEffect(() => {
    const element = ref.current;
    if (!element || !shouldAnimate) return undefined;

    let frame = 0;
    let started = false;

    const startAnimation = () => {
      if (started) return;
      started = true;
      const startTime = performance.now();

      const tick = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / COUNT_UP_DURATION_MS);
        const eased = easeOutQuinticBezier(progress);
        const next = progress >= 1 ? value : Math.round(value * eased);
        setState({ target: value, current: next, done: progress >= 1 });
        if (progress < 1) {
          frame = window.requestAnimationFrame(tick);
        }
      };

      frame = window.requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          startAnimation();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [shouldAnimate, value]);

  const displayed = !shouldAnimate
    ? value
    : state.target === value
      ? state.current
      : 0;

  return (
    <strong>
      <span ref={ref}>{displayed}</span>
    </strong>
  );
};

const HOME_PROJECT_SLUGS = ['draw-or-die', 'archbuilder', 'peakactivity', 'attalus', 'duaapp', 'hypcas'];

// Hidden until the hero search is wired to real project search.
const HERO_SEARCH_ENABLED = false;

export default function ClassicHomePage() {
  useEffect(() => { setViewMode('classic'); }, []);
  const { settings, projects } = useContent();
  const { locale, motionEnabled } = useAppPreferences();
  const t = copy[locale];
  const heroGlowRef = usePointerGlow<HTMLElement>();

  const selectedProjects = useMemo(() => {
    const curated = HOME_PROJECT_SLUGS
      .map((slug) => projects.find((project) => project.slug === slug))
      .filter((project): project is NonNullable<typeof project> => Boolean(project));
    const rest = [...projects]
      .filter((project) => !curated.includes(project))
      .sort((left, right) => (left.order ?? 100) - (right.order ?? 100));
    return [...curated, ...rest].slice(0, HOME_PROJECT_SLUGS.length);
  }, [projects]);

  const disciplineCount = new Set(projects.map((project) => project.discipline)).size;
  const technologyCount = new Set(projects.flatMap((project) => project.technologies)).size;
  const acceptingInquiries = isAcceptingInquiries(settings.availability);
  const availabilityCopy = availabilityLabel(settings.availability, locale);

  const marqueeItems = useMemo(() => [
    ...new Set([
      ...projects.slice(0, 6).map((project) => localize(project.title, locale)),
      ...projects.flatMap((project) => project.technologies.slice(0, 1)),
    ]),
  ], [projects, locale]);

  const focusAreas = [
    { title: t.focus1, body: t.focus1Body },
    { title: t.focus2, body: t.focus2Body },
    { title: t.focus3, body: t.focus3Body },
    { title: t.focus4, body: t.focus4Body },
  ];

  const structuredData = useMemo(() => ({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'Ahmet Cem Karaca',
    url: locale === 'en' ? `${settings.canonicalUrl.replace(/\/$/, '')}/en` : settings.canonicalUrl,
    email: `mailto:${settings.contactEmail}`,
    jobTitle: locale === 'tr' ? 'Mimarlık öğrencisi ve ürün geliştirici' : 'Architecture student and product developer',
    sameAs: settings.socialLinks.map((link) => link.href),
    knowsAbout: ['Architecture', 'Product design', 'TypeScript', 'Firebase', 'Artificial intelligence'],
  }), [locale, settings.canonicalUrl, settings.contactEmail, settings.socialLinks]);

  useDocumentMeta({
    title: localize(settings.defaultSeo.title, locale),
    description: localize(settings.defaultSeo.description, locale),
    path: '/classic',
    locale,
    noIndex: true,
    type: 'profile',
    structuredData,
  });

  const openSearch = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
  const heroLines = [t.headlineA, t.headlineB, t.headlineC];

  return (
    <main id="main-content" tabIndex={-1} className="home-page">
      <section className="home-hero" ref={heroGlowRef}>
        <span className="home-hero__aura" aria-hidden="true" />
        <ProjectConstellation
          projects={projects}
          motionEnabled={motionEnabled}
          palette={['#2b3fee', '#0c8a6d', '#c97a15']}
          className="home-hero__constellation"
        />
        <div className="shell home-hero__grid">
          <div className="home-hero__copy">
            <div className="availability availability--enter">
              <i aria-hidden="true" /> {availabilityCopy}
            </div>
            <p className="home-hero__kicker">{t.kicker}</p>
            <h1>
              {heroLines.map((line, index) => (
                <span key={line}>
                  <span className={index === 1 ? 'home-hero__serif' : ''} style={{ '--line-i': index } as React.CSSProperties}>{line}</span>
                </span>
              ))}
            </h1>
            <p className="home-hero__intro">{t.intro}</p>
            <div className="home-hero__actions">
              <Link href="/work" className="button button--primary">{t.exploreWork}<ArrowRight aria-hidden="true" /></Link>
              {acceptingInquiries ? (
                <Link href="/contact" className="button button--ghost">{locale === 'tr' ? 'İletişime geç' : 'Get in touch'}<ArrowUpRight aria-hidden="true" /></Link>
              ) : (
                <Link href="/about" className="button button--ghost">{locale === 'tr' ? 'Profili oku' : 'Read the profile'}<ArrowUpRight aria-hidden="true" /></Link>
              )}
            </div>
          </div>

          {HERO_SEARCH_ENABLED ? (
          <div className="home-hero__utility">
            <button type="button" className="hero-search" onClick={openSearch}>
              <span className="hero-search__icon"><Command aria-hidden="true" /></span>
              <span><strong>{t.search}</strong><small>{t.searchHint}</small></span>
              <kbd>⌘ K</kbd>
            </button>
          </div>
          ) : null}
        </div>
        <div className="shell">
          <a className="home-hero__scroll" href="#selected-work"><ArrowDown aria-hidden="true" /> {t.scroll}</a>
        </div>
      </section>

      <Marquee items={marqueeItems} />

      <section className="section" aria-label={t.statsLabel}>
        <div className="shell">
          <Reveal className="stats-band">
            <div className="stat"><CountUp value={projects.length} /><span>{t.projectCount}</span></div>
            <div className="stat"><CountUp value={disciplineCount} /><span>{t.disciplineCount}</span></div>
            <div className="stat"><CountUp value={technologyCount} /><span>{t.technologyCount}</span></div>
          </Reveal>
        </div>
      </section>

      <section className="section selected-work" id="selected-work">
        <div className="shell">
          <Reveal as="header" className="section-heading section-heading--split">
            <div><span className="eyebrow">{t.selectedEyebrow}</span><h2>{t.selectedTitle}</h2></div>
            <div><p>{t.selectedBody}</p><Link href="/work" className="text-link">{t.allWork}<ArrowUpRight aria-hidden="true" /></Link></div>
          </Reveal>
          <div className="project-grid project-grid--triple">
            {selectedProjects.map((project, index) => <ProjectCard key={project.slug} project={project} index={index} />)}
          </div>
        </div>
      </section>

      <section className="section focus-section">
        <div className="shell focus-section__grid">
          <Reveal className="focus-section__intro">
            <span className="eyebrow">{t.methodEyebrow}</span>
            <h2>{t.methodTitle}</h2>
          </Reveal>
          <div className="focus-grid">
            {focusAreas.map(({ title, body }, index) => (
              <Reveal as="article" key={title} className="focus-card" delay={index * 0.06}>
                <h3>{title}</h3>
                <p>{body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section profile-teaser">
        <div className="shell profile-teaser__grid">
          <Reveal className="profile-teaser__portrait">
            <span>AC</span><i /><i /><i />
          </Reveal>
          <Reveal className="profile-teaser__copy" delay={0.08}>
            <span className="eyebrow">{t.profileEyebrow}</span>
            <h2>{t.profileTitle}</h2>
            <p>{t.profileBody}</p>
            <Link href="/about" className="text-link text-link--large">{t.readProfile}<ArrowUpRight aria-hidden="true" /></Link>
          </Reveal>
          <dl className="profile-teaser__facts">
            <div><dt>{projects.length}</dt><dd>{t.projectCount}</dd></div>
            <div><dt>{disciplineCount}</dt><dd>{t.disciplineCount}</dd></div>
          </dl>
        </div>
      </section>
    </main>
  );
}
