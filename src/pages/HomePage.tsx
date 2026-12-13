import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, ExternalLink, Moon, Sun, X } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { LocaleToggleButton } from '../components/layout/LocaleToggleButton';
import { localize, useAppPreferences } from '../context/AppPreferences';
import { useContent } from '../context/Content';
import { DENSE_SPACING, SPACING, activeIndexFor, corridorLayout, flightSeconds, titleScale } from '../components/corridor/corridorLayout';
import type { CorridorScene, CorridorSceneItem } from '../components/corridor/CorridorScene';
import type { MenuItem } from '../components/corridor/corridorMenu';
import { projectCorridorEntries, type CorridorEntry } from '../components/corridor/projectCorridor';
import {
  NOTE_PALETTES, PAGE_PALETTES, companyEntry, corridorPageTitle, pageCorridorEntries,
} from '../components/corridor/pageCorridors';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { useOverlayFocus } from '../hooks/useOverlayFocus';
import { availabilityLabel, isAcceptingInquiries } from '../lib/availability';
import { COMPANY_REGISTER_URL, company } from '../lib/company';
import { setViewMode, type CorridorPage } from '../lib/viewMode';
import { textParagraphs } from '../lib/projectLabels';
import '../components/corridor/corridor.css';

const copy = {
  tr: {
    tagline: 'Mimarlık · Yazılım · Yapay zekâ',
    index: 'Index',
    contact: 'İletişim',
    hint: 'Koridorda yürümek için kaydır · Açmak için bir işe tıkla',
    branchHint: 'Projede ilerlemek için kaydır · Okumak için bir panele tıkla',
    open: 'Aç',
    medium: 'Araçlar',
    context: 'Bağlam',
    place: 'Yer',
    stage: 'Aşama',
    enterProject: 'Projeyi incele',
    openPage: 'Sayfayı aç',
    nextPiece: 'Sıradaki',
    close: 'Kapat',
    back: 'Ana koridor',
    page: 'Sayfa',
    allItems: 'Koridordaki her şey',
    work: 'Tüm işler',
    about: 'Hakkımda',
    lab: 'Lab',
    journal: 'Günlük',
    german: 'Almanca yolculuğu',
    heading: 'Ahmet Cem Karaca — portfolyo',
    theme: 'Renk temasını değiştir',
    home: 'Ana koridor',
    privacy: 'Gizlilik',
    terms: 'Koşullar',
    cornerMenus: 'Site menüsü',
    classic: 'Klasik siteye geç',
    classicShort: 'Klasik',
    lookLeft: 'Sol duvara bak',
    lookRight: 'Sağ duvara bak',
    kicker: 'Portfolyo',
    headlineA: 'Tasarlar,',
    headlineB: 'kodlar,',
    headlineC: 'uygulamalar.',
    intro: 'Seçili projeler: yapay zekâ destekli mimarlık araçları, üretkenlik sistemleri, birçok dalda mobil uygulamalar.',
    exploreWork: 'Seçili işleri incele',
    getInTouch: 'İletişime geç',
    readProfile: 'Profili oku',
    projectCount: 'seçili proje',
    disciplineCount: 'çalışma alanı',
    technologyCount: 'araç ve teknoloji',
    focusEyebrow: 'Odak alanları',
    focus: [
      ['AI × Mimarlık', 'Yapay zekâ destekli mimari araçlar, brief toplama ve tasarım süreçleri.'],
      ['Mobil', 'iOS ve Android için keşif, üretkenlik ve niş alan uygulamaları.'],
      ['Web', 'Portfolyo, dashboard ve tam stack web ürünleri.'],
      ['Üretkenlik', 'İş akışı, otomasyon ve kişisel sistem araçları.'],
    ],
    profileEyebrow: 'Kısa profil',
    profileTitle: 'Mimarlık öğrencisi, ürün kurucusu ve bağımsız geliştirici.',
    profileBody: 'ACKARACA LIMITED çatısı altında; yapay zekâ destekli mimarlık araçlarından üretkenlik ve mobil keşif ürünlerine uzanan projeler geliştiriyorum.',
  },
  en: {
    tagline: 'Architecture · Software · AI',
    index: 'Index',
    contact: 'Contact',
    hint: 'Scroll to walk the corridor · Click a piece to open it',
    branchHint: 'Scroll through the project · Click a panel to read it',
    open: 'Open',
    medium: 'Medium',
    context: 'Context',
    place: 'Place',
    stage: 'Stage',
    enterProject: 'Step into the project',
    openPage: 'Open the page',
    nextPiece: 'Next piece',
    close: 'Close',
    back: 'Main corridor',
    page: 'Page',
    allItems: 'Everything in the corridor',
    work: 'All work',
    about: 'About',
    lab: 'Lab',
    journal: 'Journal',
    german: 'German journey',
    heading: 'Ahmet Cem Karaca — portfolio',
    theme: 'Toggle colour theme',
    home: 'Home',
    privacy: 'Privacy',
    terms: 'Terms',
    cornerMenus: 'Site menu',
    classic: 'Classic site',
    classicShort: 'Classic',
    lookLeft: 'Look at the left wall',
    lookRight: 'Look at the right wall',
    kicker: 'Portfolio',
    headlineA: 'Designs,',
    headlineB: 'codes,',
    headlineC: 'applications.',
    intro: 'Selected projects: AI-assisted architecture tools, productivity systems, and mobile applications across many domains.',
    exploreWork: 'Explore selected work',
    getInTouch: 'Get in touch',
    readProfile: 'Read the profile',
    projectCount: 'selected projects',
    disciplineCount: 'practice areas',
    technologyCount: 'tools & technologies',
    focusEyebrow: 'Focus areas',
    focus: [
      ['AI × Architecture', 'AI-assisted architecture tools, brief gathering, and design workflows.'],
      ['Mobile', 'Discovery, productivity, and niche apps for iOS and Android.'],
      ['Web', 'Portfolios, dashboards, and full-stack web products.'],
      ['Productivity', 'Workflow, automation, and personal system tools.'],
    ],
    profileEyebrow: 'Short profile',
    profileTitle: 'Architecture student, product founder, and independent developer.',
    profileBody: 'Through ACKARACA LIMITED, I build projects spanning AI-assisted architecture tools, productivity systems, and mobile discovery products.',
  },
} as const;

const pad = (value: number) => String(value).padStart(2, '0');

const webglAvailable = () => {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
};

const scrollMax = () => document.documentElement.scrollHeight - window.innerHeight;
const scrollProgress = () => {
  const max = scrollMax();
  return max > 0 ? window.scrollY / max : 0;
};

const sceneItem = (entry: CorridorEntry, inMain: boolean): CorridorSceneItem => ({
  label: entry.title,
  kind: entry.kind === 'project' ? 'image' : entry.kind,
  image: entry.image,
  aspect: entry.aspect,
  palette: entry.palette,
  eyebrow: entry.meta,
  body: entry.body,
  placement: entry.kind === 'page' ? 'overhead' : 'wall',
  door: inMain && entry.kind === 'project',
  extra: inMain ? entry.extra : undefined,
  tight: entry.tight,
});

const KINETIC_LETTER_DURATION_MS = 550;
const KINETIC_LETTER_STAGGER_MS = 16;
const KINETIC_LETTER_MAX_STAGGER_INDEX = 24;
const DETAIL_EXIT_DURATION_MS = 300;

const renderKineticWord = (key: string, title: string, phase: 'idle' | 'enter' | 'exit') => {
  let letter = 0;
  const phaseClass = phase === 'enter'
    ? ' corridor-title__word--enter'
    : phase === 'exit'
      ? ' corridor-title__word--exit'
      : '';
  return (
    <span
      key={key}
      className={`corridor-title__word${phaseClass}`}
      aria-hidden="true"
      style={{ '--title-scale': titleScale(title) } as React.CSSProperties}
    >
      {title.split(' ').map((word, wordIndex) => (
        <span className="corridor-title__group" key={`${word}-${wordIndex}`}>
          {[...word].map((character) => {
            const order = letter++;
            const delayMs = Math.min(order, KINETIC_LETTER_MAX_STAGGER_INDEX) * KINETIC_LETTER_STAGGER_MS;
            return (
              <span className="corridor-title__mask" key={`${character}-${order}`}>
                <span style={{ '--letter-delay': `${delayMs}ms` } as React.CSSProperties}>
                  {character}
                </span>
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
};

/** Kinetic title: letters rise in, grouped per word so lines only break between words. */
const KineticTitle = ({ id, title }: { id: string; title: string }) => {
  const [state, setState] = useState<{
    current: { id: string; title: string; phase: 'idle' | 'enter'; seq: number };
    exiting: { id: string; title: string; seq: number } | null;
  }>(() => ({
    current: { id, title, phase: 'idle', seq: 0 },
    exiting: null,
  }));

  if (state.current.id !== id) {
    setState((prev) => ({
      current: { id, title, phase: 'enter', seq: prev.current.seq + 1 },
      exiting: { id: prev.current.id, title: prev.current.title, seq: prev.current.seq },
    }));
  } else if (state.current.title !== title) {
    setState((prev) => ({
      ...prev,
      current: { ...prev.current, title },
    }));
  }

  const exitingSeq = state.exiting?.seq ?? null;
  const exitingTitle = state.exiting?.title ?? '';

  useEffect(() => {
    if (exitingSeq === null) return undefined;
    const letterCount = exitingTitle.replace(/\s+/gu, '').length;
    const maxDelay = Math.min(Math.max(0, letterCount - 1), KINETIC_LETTER_MAX_STAGGER_INDEX) * KINETIC_LETTER_STAGGER_MS;
    const timeout = window.setTimeout(() => {
      setState((prev) => (prev.exiting?.seq === exitingSeq ? { ...prev, exiting: null } : prev));
    }, KINETIC_LETTER_DURATION_MS + maxDelay + 30);
    return () => window.clearTimeout(timeout);
  }, [exitingSeq, exitingTitle]);

  return (
    <>
      {state.exiting ? renderKineticWord(`exit-${state.exiting.seq}-${state.exiting.id}`, state.exiting.title, 'exit') : null}
      {renderKineticWord(`enter-${state.current.seq}-${state.current.id}`, state.current.title, state.current.phase)}
    </>
  );
};

function usePresence<T extends { key: string }>(value: T | null, exitMs: number): { item: T | null; exiting: boolean } {
  const [closing, setClosing] = useState<{ item: T; seq: number } | null>(null);
  const [lastItem, setLastItem] = useState<T | null>(value);

  if (value !== null) {
    if (closing !== null) setClosing(null);
    if (lastItem !== value) setLastItem(value);
  } else if (lastItem !== null && closing === null) {
    setClosing((prev) => ({ item: lastItem, seq: (prev?.seq ?? 0) + 1 }));
    setLastItem(null);
  }

  const closingSeq = closing?.seq ?? null;

  useEffect(() => {
    if (closingSeq === null) return undefined;
    const timeout = window.setTimeout(() => {
      setClosing((prev) => (prev?.seq === closingSeq ? null : prev));
    }, exitMs);
    return () => window.clearTimeout(timeout);
  }, [closingSeq, exitMs]);

  if (value !== null) return { item: value, exiting: false };
  if (closing !== null) return { item: closing.item, exiting: true };
  return { item: null, exiting: false };
}

/** The corridor home, or (with `page`) the corridor presentation of a sub-page. */
export default function HomePage({ page }: { page?: CorridorPage }) {
  const { settings, projects, journal, lab } = useContent();
  const { locale, resolvedTheme, setTheme, motionEnabled } = useAppPreferences();
  const motionEnabledRef = useRef(motionEnabled);
  const [, navigate] = useLocation();
  const t = copy[locale];
  const acceptingInquiries = isAcceptingInquiries(settings.availability);

  const mainEntries = useMemo<CorridorEntry[]>(() => {
    if (page) return pageCorridorEntries(page, { locale, settings, projects, journal, lab });
    const focusNotes = t.focus.map(([title, body], index): CorridorEntry => ({
      id: `focus-${index}`, kind: 'note', title, body, meta: t.focusEyebrow, aspect: 16 / 10, palette: NOTE_PALETTES[index % NOTE_PALETTES.length]!, tight: true,
    }));
    const portal = (id: string, title: string, href: string, index: number): CorridorEntry => ({
      id, kind: 'page', title, href, meta: t.page, aspect: 16 / 10, palette: PAGE_PALETTES[index % PAGE_PALETTES.length]!,
    });
    // Projects live in the Work corridor; the home walk starts with the profile.
    return [
      {
        id: 'profile', kind: 'note', title: t.profileTitle, body: t.profileBody, meta: t.profileEyebrow, aspect: 16 / 10,
        palette: NOTE_PALETTES[4]!, cta: { label: t.readProfile, href: '/about' },
      },
      portal('work', t.work, '/work', 0),
      ...focusNotes,
      portal('about', t.about, '/about', 1),
      ...(lab.length > 0 ? [portal('lab', t.lab, '/lab', 2)] : []),
      ...(journal.length > 0 ? [portal('journal', t.journal, '/journal', 3)] : []),
      // Always shown: the German journey has no journal entries of its own, so the Journal door can be hidden.
      portal('german', t.german, '/journal/almanca-yolculugu', 2),
      companyEntry(locale),
      portal('contact', t.contact, '/contact', 4),
    ];
  }, [page, projects, journal, lab, settings, locale, t]);

  const menus = useMemo(() => {
    const header: MenuItem[] = [
      ...(page ? [{ label: t.home, href: '/' }] : []),
      { label: t.work, href: '/work' },
      { label: t.about, href: '/about' },
      ...(lab.length > 0 ? [{ label: t.lab, href: '/lab' }] : []),
      ...(journal.length > 0 ? [{ label: t.journal, href: '/journal' }] : []),
      { label: t.german, href: '/journal/almanca-yolculugu' },
      { label: t.contact, href: '/contact' },
    ];
    const footer: MenuItem[] = [
      { label: t.privacy, href: '/privacy' },
      { label: t.terms, href: '/terms' },
      ...settings.socialLinks.map((link) => ({ label: new URL(link.href).hostname.replace(/^www\./u, '').split('.')[0] ?? link.href, href: link.href })),
      { label: settings.contactEmail, href: `mailto:${settings.contactEmail}` },
      { label: `© ${new Date().getFullYear()} ${company.name}`, href: COMPANY_REGISTER_URL },
    ];
    return { header, footer };
  }, [page, t, lab.length, journal.length, settings.socialLinks, settings.contactEmail]);

  const [branch, setBranch] = useState<{ parent: number; entries: CorridorEntry[] } | null>(null);
  const entries = branch?.entries ?? mainEntries;
  const spacing = branch || page ? DENSE_SPACING : SPACING;
  const stops = useMemo(() => corridorLayout(entries.length, undefined, spacing, (index) => entries[index]?.tight ?? false).stops, [entries, spacing]);

  useEffect(() => { setViewMode('corridor'); }, []);
  const stageRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CorridorScene | null>(null);
  const indexButtonRef = useRef<HTMLButtonElement>(null);
  const indexDialogRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement | null>(null);
  const titleButtonRef = useRef<HTMLButtonElement>(null);
  const suppressIndexRestoreRef = useRef(false);
  const mainScrollRef = useRef(0);
  const restoreScrollRef = useRef<number | null>(null);
  const transitioningRef = useRef(false);

  const bindDetailRef = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    detailRef.current = node;
    return () => {
      if (detailRef.current === node) {
        detailRef.current = null;
      }
    };
  }, []);
  const [active, setActive] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [indexOpen, setIndexOpen] = useState(false);
  const indexOpenRef = useRef(indexOpen);
  const [fallback, setFallback] = useState(false);
  const [look, setLook] = useState<-1 | 0 | 1>(0);
  const lookRef = useRef(look);
  const handlersRef = useRef<{ select: (index: number) => void; activate: (index: number) => void; dismiss: () => void }>({
    select: () => undefined, activate: () => undefined, dismiss: () => undefined,
  });

  const disciplineCount = new Set(projects.map((project) => project.discipline)).size;
  const technologyCount = new Set(projects.flatMap((project) => project.technologies)).size;
  const showIntro = !branch && !page && atStart;
  const branchProject = branch ? mainEntries[branch.parent] : null;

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
    title: page ? `${corridorPageTitle(page, locale)} — Ahmet Cem Karaca` : localize(settings.defaultSeo.title, locale),
    description: localize(settings.defaultSeo.description, locale),
    ...(page ? { path: `/${page}` } : {}),
    locale,
    type: 'profile',
    structuredData,
  });

  /** Fly along the current corridor to an entry; returns the flight length in ms. */
  const travelTo = useCallback((index: number) => {
    const stop = stops[index] ?? 0;
    const scene = sceneRef.current;
    const duration = scene ? flightSeconds(scrollProgress(), stop) * 1000 : 0;
    scene?.flyTo(stop);
    window.scrollTo({ top: stop * scrollMax(), behavior: 'instant' });
    return duration;
  }, [stops]);

  const closeFocus = useCallback(() => {
    setFocused(null);
    sceneRef.current?.focus(null);
  }, []);

  const select = useCallback((index: number) => {
    const entry = entries[index];
    if (!entry || transitioningRef.current) return;
    setIndexOpen(false);
    const scene = sceneRef.current;
    if (entry.kind !== 'page') {
      setFocused(index);
      scene?.focus(index);
      return;
    }
    const go = () => {
      if (entry.document && entry.href) {
        window.location.assign(entry.href);
        return;
      }
      if (entry.classic) setViewMode('classic');
      navigate(entry.href ?? '/');
    };
    if (!scene) {
      go();
      return;
    }
    void scene.dive(index).then(go);
  }, [entries, navigate]);

  /** Slide the project panel away and walk into the project's own corridor. */
  const enterProject = useCallback((index: number) => {
    const entry = mainEntries[index];
    if (!entry?.project || branch || transitioningRef.current) return;
    const scene = sceneRef.current;
    if (!scene) {
      navigate(entry.href ?? '/work');
      return;
    }
    const list = projectCorridorEntries(entry.project, locale);
    mainScrollRef.current = window.scrollY;
    transitioningRef.current = true;
    setLook(0);
    setFocused(null);
    setIndexOpen(false);
    void scene.enterBranch(index, list.map((item) => sceneItem(item, false))).finally(() => { transitioningRef.current = false; });
    window.scrollTo({ top: 0, behavior: 'instant' });
    setBranch({ parent: index, entries: list });
  }, [branch, locale, mainEntries, navigate]);

  const exitProject = useCallback(() => {
    if (!branch || transitioningRef.current) return;
    setFocused(null);
    setIndexOpen(false);
    const scene = sceneRef.current;
    const leave = () => {
      restoreScrollRef.current = mainScrollRef.current;
      setBranch(null);
    };
    if (!scene) {
      leave();
      return;
    }
    transitioningRef.current = true;
    setLook(0);
    void scene.exitBranch().then(leave).finally(() => { transitioningRef.current = false; });
  }, [branch]);

  // Back in the main corridor: put the scroll where the walk left off, before scroll listeners read it.
  useLayoutEffect(() => {
    if (branch || restoreScrollRef.current === null) return;
    window.scrollTo({ top: restoreScrollRef.current, behavior: 'instant' });
    restoreScrollRef.current = null;
  }, [branch]);

  useEffect(() => {
    handlersRef.current = {
      select,
      activate: (index) => { if (!branch && mainEntries[index]?.kind === 'project') enterProject(index); },
      dismiss: closeFocus,
    };
  }, [select, enterProject, closeFocus, branch, mainEntries]);

  /** Index links: walk to the piece first, then open it. */
  const travelAndSelect = (index: number) => {
    if (indexOpen) suppressIndexRestoreRef.current = true;
    setIndexOpen(false);
    const duration = travelTo(index);
    window.setTimeout(() => handlersRef.current.select(index), duration);
  };

  // Build the WebGL scene; three.js is loaded on demand so SSR and other routes never pay for it.
  useEffect(() => {
    const container = stageRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return undefined;
    let disposed = false;
    void import('../components/corridor/CorridorScene').then(({ createCorridorScene }) => {
      if (disposed) return;
      if (!webglAvailable()) {
        setFallback(true);
        return;
      }
      try {
        sceneRef.current = createCorridorScene({
          container,
          pill,
          items: mainEntries.map((entry) => sceneItem(entry, true)),
          dark: document.documentElement.dataset.theme !== 'light',
          reducedMotion: !motionEnabledRef.current,
          onHover: setHovered,
          onSelect: (index) => handlersRef.current.select(index),
          onActivate: (index) => handlersRef.current.activate(index),
          onDismiss: () => handlersRef.current.dismiss(),
          headerMenu: menus.header,
          footerMenu: menus.footer,
          onMenu: (href) => {
            if (href.startsWith('/')) navigate(href);
            else if (href.startsWith('mailto:')) window.location.href = href;
            else window.open(href, '_blank', 'noopener,noreferrer');
          },
        });
        sceneRef.current.setProgress(scrollProgress());
        sceneRef.current.look(lookRef.current);
        sceneRef.current.setPaused(indexOpenRef.current);
      } catch {
        setFallback(true);
      }
    }).catch(() => setFallback(true));
    return () => {
      disposed = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [mainEntries, menus, navigate]);

  useEffect(() => { sceneRef.current?.setTheme(resolvedTheme === 'dark'); }, [resolvedTheme]);
  useEffect(() => {
    motionEnabledRef.current = motionEnabled;
    sceneRef.current?.setReducedMotion(!motionEnabled);
  }, [motionEnabled]);
  useEffect(() => {
    lookRef.current = look;
    sceneRef.current?.look(look);
  }, [look]);

  useEffect(() => {
    const onScroll = () => {
      const progress = scrollProgress();
      sceneRef.current?.setProgress(progress);
      setActive(activeIndexFor(progress, stops));
      setAtStart(progress < (stops[0] ?? 0) * 0.55);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [stops]);

  const current = entries[active];
  const focusedEntry = focused === null ? null : entries[focused] ?? null;
  const detailOpen = Boolean(focusedEntry);
  const indexDialogOpen = indexOpen && !fallback;
  const overlayOpen = detailOpen || indexDialogOpen;

  useEffect(() => {
    if (indexDialogOpen) suppressIndexRestoreRef.current = false;
  }, [indexDialogOpen]);

  useOverlayFocus({
    open: detailOpen,
    containerRef: detailRef,
    onDismiss: closeFocus,
    fallbackFocusRef: titleButtonRef,
    focusKey: focusedEntry ? `${branch ? 'b' : 'm'}-${focusedEntry.id}` : null,
  });

  useOverlayFocus({
    open: indexDialogOpen,
    containerRef: indexDialogRef,
    extraFocusRefs: [indexButtonRef],
    onDismiss: () => setIndexOpen(false),
    fallbackFocusRef: indexButtonRef,
    restoreFocus: () => !suppressIndexRestoreRef.current,
  });

  // Freeze the walk while an overlay is open, and let Escape exit a project branch when no overlay is open.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('corridor-locked', detailOpen || indexOpen);
    indexOpenRef.current = indexOpen;
    sceneRef.current?.setPaused(indexOpen);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!detailOpen && !indexDialogOpen && branch) exitProject();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      root.classList.remove('corridor-locked');
      window.removeEventListener('keydown', onKey);
    };
  }, [detailOpen, indexOpen, indexDialogOpen, branch, exitProject]);
  const nextIndex = focused === null ? null : (() => {
    for (let step = 1; step < entries.length; step += 1) {
      const candidate = (focused + step) % entries.length;
      if (entries[candidate]?.kind !== 'page') return candidate;
    }
    return null;
  })();
  const nextEntry = nextIndex === null ? null : entries[nextIndex];

  const goNext = () => {
    if (nextIndex === null) return;
    window.scrollTo({ top: (stops[nextIndex] ?? 0) * scrollMax(), behavior: 'instant' });
    sceneRef.current?.setProgress(stops[nextIndex] ?? 0);
    select(nextIndex);
  };

  const activeDetail = useMemo(() => {
    if (!focusedEntry || focused === null) return null;
    const project = focusedEntry.kind === 'project' ? focusedEntry.project : undefined;
    const detailRows: Array<[string, string]> = project ? [
      [t.medium, project.technologies.slice(0, 4).join(', ')],
      [t.context, project.context ? localize(project.context, locale) : ''],
      [t.place, project.location ? localize(project.location, locale) : ''],
      [t.stage, project.releaseStage ?? ''],
    ].filter((row): row is [string, string] => Boolean(row[1])) : focusedEntry.rows ?? [];
    return {
      key: `${branch ? 'b' : 'm'}-${focusedEntry.id}`,
      entry: focusedEntry,
      focusedIndex: focused,
      project,
      detailRows,
      nextEntry,
      nextIndex,
    };
  }, [branch, focused, focusedEntry, locale, nextEntry, nextIndex, t.context, t.medium, t.place, t.stage]);
  const detailPresence = usePresence(activeDetail, DETAIL_EXIT_DURATION_MS);
  const pillEntry = hovered === null ? null : entries[hovered];

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`corridor${fallback ? ' corridor--fallback' : ''}`}
      data-focused={focused !== null ? 'true' : undefined}
      data-start={showIntro ? 'true' : undefined}
      data-branch={branch ? 'true' : undefined}
    >
        <h1 className="sr-only">{t.heading}</h1>
        {/* Keyboard and screen-reader copy of the 3D corner menus; shown when focused. */}
        <nav className="corridor-a11y-nav" aria-label={t.cornerMenus} inert={overlayOpen}>
          {[...menus.header, ...menus.footer].map((item) => (
            item.href.startsWith('/')
              ? <Link key={item.href} href={item.href}>{item.label}</Link>
              : <a key={item.href} href={item.href} {...(item.href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noreferrer' })}>{item.label}</a>
          ))}
        </nav>
        <div className="corridor__stage" ref={stageRef} aria-hidden="true" />
        <div className="corridor__pill" ref={pillRef} aria-hidden="true">
          {pillEntry ? (
            <>
              <i style={{ background: pillEntry.palette[0] }} />
              <strong>{t.open}</strong>
              <span>{pillEntry.title}</span>
            </>
          ) : null}
        </div>
        <div className="corridor__track" style={{ height: `${entries.length * (spacing === SPACING ? 70 : 45) + 120}vh` }} aria-hidden="true" />

        <header className="corridor-hud corridor-hud--top" inert={detailOpen}>
          <Link
            href="/"
            className="corridor-brand"
            inert={overlayOpen}
            onClick={(event) => {
              if (!branch) return;
              event.preventDefault();
              exitProject();
            }}
          >
            <strong>{localize(settings.ownerName, locale)}</strong>
            <span>{branchProject ? branchProject.title : page ? corridorPageTitle(page, locale) : t.tagline}</span>
          </Link>
          <nav className="corridor-hud__actions" aria-label={locale === 'tr' ? 'Ana navigasyon' : 'Primary navigation'}>
            {branch ? (
              <button type="button" className="corridor-chip" onClick={exitProject} inert={overlayOpen}><ArrowLeft aria-hidden="true" />{t.back}</button>
            ) : null}
            <button type="button" className="corridor-chip corridor-chip--round" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')} aria-label={t.theme} inert={overlayOpen}>
              {resolvedTheme === 'dark' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
            </button>
            {!branch ? (
              <LocaleToggleButton className="corridor-chip corridor-chip--round" inert={overlayOpen} />
            ) : null}
            <button ref={indexButtonRef} type="button" className="corridor-chip" onClick={() => setIndexOpen((open) => !open)} aria-expanded={indexOpen || fallback} aria-controls="corridor-index">
              {t.index}<sup>{entries.length}</sup>
            </button>
            <Link href="/contact" className="corridor-chip corridor-chip--contact" inert={overlayOpen}>{t.contact}</Link>
            <Link href="/classic" className="corridor-chip corridor-chip--solid" inert={overlayOpen}>
              <span className="corridor-chip__label-full">{t.classic}</span>
              <span className="corridor-chip__label-short">{t.classicShort}</span>
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </nav>
        </header>

        {!fallback && !branch ? (
          <section className="corridor-hud corridor-intro" aria-hidden={!showIntro || overlayOpen} inert={!showIntro || overlayOpen}>
            <p className="corridor-intro__status"><i aria-hidden="true" />{availabilityLabel(settings.availability, locale)}</p>
            <p className="corridor-meta">{t.kicker}</p>
            <p className="corridor-intro__headline">
              <span>{t.headlineA}</span> <em>{t.headlineB}</em> <span>{t.headlineC}</span>
            </p>
            <p className="corridor-intro__body">{t.intro}</p>
            <div className="corridor-intro__actions">
              <button type="button" className="corridor-cta" onClick={() => travelAndSelect(Math.max(0, entries.findIndex((entry) => entry.id === 'work')))}>{t.exploreWork}<ArrowDown aria-hidden="true" /></button>
              <Link href={acceptingInquiries ? '/contact' : '/about'} className="corridor-next">
                {acceptingInquiries ? t.getInTouch : t.readProfile}<ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
            <dl className="corridor-intro__stats">
              <div><dt>{projects.length}</dt><dd>{t.projectCount}</dd></div>
              <div><dt>{disciplineCount}</dt><dd>{t.disciplineCount}</dd></div>
              <div><dt>{technologyCount}</dt><dd>{t.technologyCount}</dd></div>
            </dl>
          </section>
        ) : null}

        {current && !fallback ? (
          <section className="corridor-hud corridor-hud--info" aria-hidden={showIntro || overlayOpen} inert={showIntro || overlayOpen}>
            {/* Phones: each button sits on the opposite side of the wall it turns to, so the thumb never hides it. */}
            <div className="corridor-look">
              <button type="button" onClick={() => setLook((side) => (side === 1 ? 0 : 1))} aria-pressed={look === 1} aria-label={t.lookRight}>
                <ArrowRight aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setLook((side) => (side === -1 ? 0 : -1))} aria-pressed={look === -1} aria-label={t.lookLeft}>
                <ArrowLeft aria-hidden="true" />
              </button>
            </div>
            <p className="corridor-count">{pad(active + 1)} / {pad(entries.length)}</p>
            <button ref={titleButtonRef} type="button" className="corridor-title" onClick={() => select(active)}>
              <span className="sr-only">{current.title}</span>
              <KineticTitle id={`${branch ? 'b' : 'm'}-${current.id}`} title={current.title} />
            </button>
            <p className="corridor-meta"><i style={{ background: current.palette[0] }} aria-hidden="true" />{current.meta}</p>
            <p className="corridor-hint">{branch ? t.branchHint : t.hint}</p>
          </section>
        ) : null}

        {!fallback ? (
          <div className="sr-only" role="status" aria-atomic="true">
            {current && !showIntro && !overlayOpen
              ? `${pad(active + 1)} / ${pad(entries.length)} — ${current.title}${current.meta ? ` (${current.meta})` : ''}`
              : ''}
          </div>
        ) : null}

        {!fallback ? (
          <nav className="corridor-hud corridor-scrubber" aria-label={t.allItems} inert={overlayOpen}>
            <ol>
              {entries.map((entry, index) => (
                <li key={entry.id}>
                  <button type="button" onClick={() => travelTo(index)} aria-current={index === active ? 'true' : undefined}>
                    <span>{entry.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        <div
          ref={indexDialogRef}
          id="corridor-index"
          className="corridor-index"
          hidden={!indexOpen && !fallback}
          role={indexDialogOpen ? 'dialog' : undefined}
          aria-modal={indexDialogOpen ? 'true' : undefined}
          aria-label={indexDialogOpen ? t.allItems : undefined}
        >
          <nav aria-label={t.allItems}>
            <ol>
              {entries.map((entry, index) => (
                <li key={entry.id}>
                  <Link
                    href={entry.href ?? entry.cta?.href ?? branchProject?.href ?? '/work'}
                    onClick={(event) => {
                      if (fallback && !entry.document) return;
                      event.preventDefault();
                      if (fallback) {
                        window.location.assign(entry.href!);
                        return;
                      }
                      travelAndSelect(index);
                    }}
                  >
                    <span className="corridor-index__num">{pad(index + 1)}</span>
                    <span className="corridor-index__title">{entry.title}</span>
                    <span className="corridor-index__meta">{entry.meta}</span>
                  </Link>
                </li>
              ))}
            </ol>
            <div className="corridor-index__footer">
              <Link
                href="/contact"
                className="corridor-chip"
                onClick={() => {
                  suppressIndexRestoreRef.current = true;
                  setIndexOpen(false);
                }}
              >
                {t.contact}<ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
          </nav>
        </div>

        {detailPresence.item ? (
          <aside
            ref={bindDetailRef}
            key={detailPresence.item.key}
            className={`corridor-detail${detailPresence.item.entry.kind === 'note' ? ' corridor-detail--text' : ''}${detailPresence.exiting ? ' corridor-detail--exit' : ' corridor-detail--enter'}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="corridor-detail-title"
            inert={detailPresence.exiting}
          >
            <button type="button" className="corridor-detail__close" onClick={closeFocus} aria-label={t.close}><X aria-hidden="true" /></button>
            <p className="corridor-meta"><i style={{ background: detailPresence.item.entry.palette[0] }} aria-hidden="true" />{detailPresence.item.entry.meta}</p>
            <h2 id="corridor-detail-title">{detailPresence.item.entry.title}</h2>
            {detailPresence.item.project ? <p className="corridor-detail__sub">{localize(detailPresence.item.project.dek, locale)}</p> : null}
            {detailPresence.item.entry.body ? (
              <div className="corridor-detail__body">
                {textParagraphs(detailPresence.item.entry.body.replace(/\n(?!\n)/gu, '\n\n')).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            ) : null}
            {detailPresence.item.detailRows.length > 0 ? (
              <dl>
                {detailPresence.item.detailRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            ) : null}
            {detailPresence.item.entry.links?.length ? (
              <div className="corridor-detail__links">
                {detailPresence.item.entry.links.map((link) => (
                  link.href.startsWith('/') ? (
                    <Link key={link.href} href={link.href} className="corridor-next">{localize(link.label, locale)}<ArrowUpRight aria-hidden="true" /></Link>
                  ) : (
                    <a key={link.href} href={link.href} className="corridor-next" target="_blank" rel="noreferrer">{localize(link.label, locale)}<ExternalLink aria-hidden="true" /></a>
                  )
                ))}
              </div>
            ) : null}
            <div className="corridor-detail__actions">
              {detailPresence.item.entry.kind === 'project' ? (
                <div className="corridor-detail__primary">
                  <button type="button" className="corridor-cta" onClick={() => enterProject(detailPresence.item!.focusedIndex)}>{t.enterProject}<ArrowRight aria-hidden="true" /></button>
                  <Link href={detailPresence.item.entry.href ?? '/work'} className="corridor-text-link">{t.openPage}</Link>
                </div>
              ) : detailPresence.item.entry.cta ? (
                <Link href={detailPresence.item.entry.cta.href} className="corridor-cta">{detailPresence.item.entry.cta.label}<ArrowRight aria-hidden="true" /></Link>
              ) : <span />}
              {detailPresence.item.nextEntry && detailPresence.item.nextIndex !== detailPresence.item.focusedIndex ? (
                <button type="button" className="corridor-detail__next" onClick={goNext}>
                  <span>{t.nextPiece}</span>
                  <strong>{detailPresence.item.nextEntry.title}</strong>
                </button>
              ) : null}
            </div>
          </aside>
        ) : null}
    </main>
  );
}
