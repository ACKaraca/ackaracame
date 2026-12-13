import { describe, expect, it } from 'vitest';
import pageCorridorsSource from '../components/corridor/pageCorridors.ts?raw';
import contentContextSource from '../context/Content.tsx?raw';
import contactCopySource from '../data/contactCopy.ts?raw';
import { contentBundle, fallbackContentBundle } from '../data/portfolio';
import portfolioSource from '../data/portfolio.ts?raw';
import entryServerSource from '../entry-server.tsx?raw';
import journalPageSource from '../pages/JournalPage.tsx?raw';
import {
  journalEntryPath as contentJournalEntryPath,
  journalRouteBase as contentJournalRouteBase,
  parseContentBundle,
} from './content';
import { journalEntryPath, journalRouteBase } from './contentTypes';
import contentTypesSource from './contentTypes.ts?raw';

const PUBLIC_BOUNDARY_SOURCES = [
  ['src/domain/contentTypes.ts', contentTypesSource],
  ['src/data/contactCopy.ts', contactCopySource],
  ['src/data/portfolio.ts', portfolioSource],
  ['src/context/Content.tsx', contentContextSource],
  ['src/components/corridor/pageCorridors.ts', pageCorridorsSource],
  ['src/pages/JournalPage.tsx', journalPageSource],
  ['src/entry-server.tsx', entryServerSource],
] as const;

describe('public route Zod bundle boundary', () => {
  it.each(PUBLIC_BOUNDARY_SOURCES)(
    '%s does not import zod or runtime values from src/domain/content.ts',
    (_relativePath, source) => {
      expect(source).not.toMatch(/\bfrom\s+['"]zod(?:\/[^'"]*)?['"]/);
      expect(source).not.toMatch(/\bimport\s*\(\s*['"]zod(?:\/[^'"]*)?['"]\s*\)/);

      // Disallow any runtime static import (i.e. not `import type`) or dynamic import from domain/content.
      const staticContentImports = [
        ...source.matchAll(/^\s*import\s+(?!type\b)[\s\S]*?\bfrom\s+['"][^'"]*domain\/content(?:\.ts)?['"]/gm),
      ];
      expect(staticContentImports).toHaveLength(0);
      expect(source).not.toMatch(/\bimport\s*\(\s*['"][^'"]*domain\/content(?:\.ts)?['"]\s*\)/);
    },
  );

  it('src/components/corridor/pageCorridors.ts does not import ContactPage', () => {
    expect(pageCorridorsSource).not.toMatch(/pages\/ContactPage/);
  });

  it('re-exports identical route helpers from src/domain/content.ts and src/domain/contentTypes.ts', () => {
    expect(contentJournalRouteBase).toBe(journalRouteBase);
    expect(contentJournalEntryPath).toBe(journalEntryPath);
  });

  it('keeps static portfolio bundles strictly equal to canonical parseContentBundle output', () => {
    expect(fallbackContentBundle).toStrictEqual(parseContentBundle(fallbackContentBundle));
    expect(contentBundle).toStrictEqual(parseContentBundle(contentBundle));
  });
});
