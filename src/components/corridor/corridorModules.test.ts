import { describe, expect, it } from 'vitest';
import { aboutCopy, aboutPractice, aboutPrinciples } from '../../data/aboutCopy';
import aboutCopySource from '../../data/aboutCopy.ts?raw';
import { contactCopy } from '../../data/contactCopy';
import contactCopySource from '../../data/contactCopy.ts?raw';
import { journalEntries, labEntries, portfolioProjects, siteSettings } from '../../data/portfolio';
import { siteLegalPolicies } from '../../data/siteLegalPolicies';
import siteLegalPoliciesSource from '../../data/siteLegalPolicies.ts?raw';
import { disciplineLabels, gameLabel } from '../../lib/projectLabels';
import projectLabelsSource from '../../lib/projectLabels.ts?raw';
import { CORRIDOR_PAGES } from '../../lib/viewMode';
import { corridorPageTitle, pageCorridorEntries } from './pageCorridors';
import pageCorridorsSource from './pageCorridors.ts?raw';
import { projectCategory, projectCorridorEntries } from './projectCorridor';
import projectCorridorSource from './projectCorridor.ts?raw';

const staticImportSpecifiers = (source: string): string[] =>
  Array.from(source.matchAll(/^\s*import\s+(?:type\s+)?[\s\S]*?\s+from\s+['"]([^'"]+)['"]/gm), (match) => match[1]!);

describe('corridor module import boundaries', () => {
  it('keeps pageCorridors and projectCorridor free of static imports from pages or ProjectCard', () => {
    for (const source of [pageCorridorsSource, projectCorridorSource]) {
      const specifiers = staticImportSpecifiers(source);
      expect(specifiers.some((specifier) => /(^|\/)pages(\/|$)/.test(specifier))).toBe(false);
      expect(specifiers.some((specifier) => /ProjectCard(\.tsx?)?$/.test(specifier))).toBe(false);
    }
  });

  it('keeps extracted shared data modules free of UI, icon, form, validation, CSS, and Firebase imports', () => {
    const forbidden = [
      /^react($|\/)/,
      /^lucide-react($|\/)/,
      /\.css$/,
      /^react-hook-form($|\/)/,
      /^zod($|\/)/,
      /firebase/,
    ];
    for (const source of [
      aboutCopySource,
      contactCopySource,
      siteLegalPoliciesSource,
      projectLabelsSource,
    ]) {
      const specifiers = staticImportSpecifiers(source);
      for (const specifier of specifiers) {
        for (const pattern of forbidden) {
          expect(specifier).not.toMatch(pattern);
        }
      }
    }
  });
});

describe('corridor localized entries', () => {
  const sources = (locale: 'tr' | 'en') => ({
    locale,
    settings: siteSettings,
    projects: portfolioProjects,
    journal: journalEntries,
    lab: labEntries,
  });

  it('builds localized entries for every corridor sub-page in tr and en', () => {
    for (const locale of ['tr', 'en'] as const) {
      for (const page of CORRIDOR_PAGES) {
        expect(corridorPageTitle(page, locale)).toBeTruthy();
        const entries = pageCorridorEntries(page, sources(locale));
        expect(entries.length).toBeGreaterThan(0);
      }

      const work = pageCorridorEntries('work', sources(locale));
      expect(work.slice(0, portfolioProjects.length).map((entry) => entry.id)).toEqual(
        portfolioProjects.map((project) => project.slug),
      );
      expect(work.at(-2)?.id).toBe('architecture-portfolio');
      expect(work.at(-1)?.id).toBe('contact');

      const about = pageCorridorEntries('about', sources(locale));
      expect(about[0]?.title).toBe(`${aboutCopy[locale].titleA} ${aboutCopy[locale].titleB} ${aboutCopy[locale].titleC}`);
      expect(about.filter((entry) => entry.id.startsWith('principle-')).map((entry) => entry.title)).toEqual(
        aboutPrinciples(locale).map((item) => item.title),
      );
      expect(about.filter((entry) => entry.id.startsWith('practice-')).map((entry) => entry.title)).toEqual(
        aboutPractice(locale).map((item) => item.title),
      );

      const contact = pageCorridorEntries('contact', sources(locale));
      expect(contact.map((entry) => entry.id)).toEqual(['intro', 'email', 'privacy', 'company', 'form']);
      expect(contact[0]?.title).toBe(contactCopy[locale].title);
      expect(contact[2]?.title).toBe(contactCopy[locale].privacyTitle);
      expect(contact[4]?.classic).toBe(true);

      for (const policyKind of ['privacy', 'terms'] as const) {
        const policy = siteLegalPolicies[policyKind];
        const policyEntries = pageCorridorEntries(policyKind, sources(locale));
        expect(policyEntries[0]?.title).toBe(policy.title[locale]);
        expect(policyEntries.slice(1, -1).map((entry) => entry.title)).toEqual(
          policy.sections.map((section) => section.heading[locale]),
        );
        expect(policyEntries.at(-1)?.id).toBe('contact');
      }
    }
  });

  it('builds localized project corridor branches for both standard and game projects', () => {
    const gameProject = portfolioProjects.find((project) => project.format === 'game');
    const nonGameProject = portfolioProjects.find((project) => project.format !== 'game');
    expect(gameProject).toBeDefined();
    expect(nonGameProject).toBeDefined();

    for (const locale of ['tr', 'en'] as const) {
      expect(projectCategory(gameProject!, locale)).toBe(gameLabel[locale]);
      expect(projectCategory(nonGameProject!, locale)).toBe(disciplineLabels[locale][nonGameProject!.discipline]);

      for (const project of [gameProject!, nonGameProject!]) {
        const entries = projectCorridorEntries(project, locale);
        expect(entries[0]?.id).toBe('overview');
        expect(entries[0]?.title).toBe(project.title[locale]);
        expect(entries.at(-1)).toMatchObject({
          id: 'case-study',
          kind: 'page',
          href: `/work/${project.slug}`,
        });
      }
    }
  });
});
