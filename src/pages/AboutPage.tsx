import { ArrowUpRight, Box, Braces, Building2, Compass, Layers3, ShieldCheck } from 'lucide-react';
import { Link } from 'wouter';
import { useAppPreferences, localize } from '../context/AppPreferences';
import { useContent } from '../context/Content';
import { ArchitecturePortfolioCard } from '../components/projects/ArchitecturePortfolioCard';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { isAcceptingInquiries } from '../lib/availability';
import { COMPANY_REGISTER_URL } from '../lib/company';
import { aboutCopy, aboutPractice, aboutPrinciples } from '../data/aboutCopy';

const practiceIcons = [Compass, Building2, Box, Braces] as const;
const principleIcons = [Layers3, Compass, ShieldCheck] as const;

export default function AboutPage() {
  const { locale } = useAppPreferences();
  const { settings, projects } = useContent();
  const t = aboutCopy[locale];
  const representative = projects.find((project) => project.slug === 'archbuilder') ?? projects[0];
  const representativeCover = representative?.media.find((media) => media.role === 'cover' && media.assetState === 'ready' && media.src);
  const acceptingInquiries = isAcceptingInquiries(settings.availability);

  useDocumentMeta({
    title: locale === 'tr' ? 'Profil — Ahmet Cem Karaca' : 'Profile — Ahmet Cem Karaca',
    description: t.intro,
    path: '/about',
    locale,
    type: 'profile',
  });

  const practiceAreas = aboutPractice(locale).map((item, index) => ({ ...item, icon: practiceIcons[index]! }));
  const principles = aboutPrinciples(locale).map((item, index) => ({ ...item, icon: principleIcons[index]! }));

  return (
    <main id="main-content" tabIndex={-1} className="page about-page">
      <header className="about-hero shell">
        <span className="eyebrow">{t.eyebrow}</span>
        <h1><span>{t.titleA}</span><em>{t.titleB}</em><span>{t.titleC}</span></h1>
        <div className="about-hero__intro"><p>{t.intro}</p><span>{localize(settings.location, locale)}</span></div>
      </header>

      <section className="about-story shell">
        <div className="about-story__mark" aria-hidden="true"><span>AC</span><small>Architecture × Product</small></div>
        <div className="about-story__copy"><p>{t.body1}</p><p>{t.body2}</p><p>{t.body3Before}<a className="company-link" href={COMPANY_REGISTER_URL} target="_blank" rel="noreferrer">ACKARACA LIMITED<ArrowUpRight aria-hidden="true" /></a>{t.body3After}</p></div>
      </section>

      <section className="section principles-section">
        <div className="shell">
          <header className="section-heading"><span className="eyebrow">01 / {t.principles}</span><h2>{locale === 'tr' ? 'İyi görünen şeyden önce, iyi çalışan sistem.' : 'A system that works before an object that merely looks good.'}</h2></header>
          <div className="principles-grid">
            {principles.map(({ icon: Icon, title, body }, index) => (
              <article key={title}><span>0{index + 1}</span><Icon aria-hidden="true" /><h3>{title}</h3><p>{body}</p></article>
            ))}
          </div>
        </div>
      </section>

      <section className="section practice-section shell">
        <header className="section-heading section-heading--split"><div><span className="eyebrow">02 / {t.stack}</span><h2>{t.stack}</h2></div><p>{t.stackBody}</p></header>
        <div className="practice-grid">
          {practiceAreas.map(({ icon: Icon, title, body }) => <article key={title}><Icon aria-hidden="true" /><h3>{title}</h3><p>{body}</p></article>)}
        </div>
      </section>

      <ArchitecturePortfolioCard />

      <section className="section now-section">
        <div className="shell now-section__grid">
          <div><span className="eyebrow">03 / {t.now}</span><h2>{t.nowTitle}</h2><p>{t.nowBody}</p><Link href={acceptingInquiries ? '/contact' : '/work'} className="text-link text-link--large">{acceptingInquiries ? t.contact : (locale === 'tr' ? 'Seçili işleri incele' : 'Explore selected work')}<ArrowUpRight aria-hidden="true" /></Link></div>
          {representative && representativeCover?.src ? (
            <figure className="now-section__media">
              <img src={representativeCover.src} alt={localize(representativeCover.alt, locale)} width={representativeCover.width} height={representativeCover.height} loading="lazy" decoding="async" />
              <figcaption>{localize(representative.title, locale)}</figcaption>
            </figure>
          ) : null}
        </div>
      </section>
    </main>
  );
}
