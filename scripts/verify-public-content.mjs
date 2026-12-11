import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createServer } from 'vite';

const repositoryRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vite = await createServer({
  root: repositoryRoot,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true }
});

try {
  const domain = await vite.ssrLoadModule('/src/domain/content.ts');
  const { contentBundle, fallbackContentBundle } = await vite.ssrLoadModule('/src/data/portfolio.ts');

  const canonicalContent = domain.parseContentBundle(contentBundle);
  if (!isDeepStrictEqual(contentBundle, canonicalContent)) {
    throw new Error(
      'Public contentBundle differs from canonical parseContentBundle output (un-normalized text or missing schema defaults).'
    );
  }

  const canonicalFallback = domain.parseContentBundle(fallbackContentBundle);
  if (!isDeepStrictEqual(fallbackContentBundle, canonicalFallback)) {
    throw new Error(
      'Bundled fallbackContentBundle differs from canonical parseContentBundle output (un-normalized text or missing schema defaults).'
    );
  }

  const privateRecords = [
    ...canonicalContent.projects.map((item) => ({ collection: 'projects', ...item })),
    ...canonicalContent.journal.map((item) => ({ collection: 'journal', ...item }))
  ].filter((item) => item.status !== 'published');
  if (privateRecords.length > 0) {
    const paths = privateRecords.map((item) => `${item.collection}/${item.slug}`).join(', ');
    throw new Error(`Private content must never enter the public source bundle: ${paths}`);
  }
  if (canonicalContent.projects.length === 0) {
    throw new Error('The public source bundle must contain at least one published project.');
  }
  const functionsArtifactPath = path.join(
    repositoryRoot,
    'functions',
    'data',
    'canonical-content.json'
  );
  const functionsArtifact = domain.parseContentBundle(JSON.parse(
    fs.readFileSync(functionsArtifactPath, 'utf8')
  ));
  if (!isDeepStrictEqual(functionsArtifact, canonicalFallback)) {
    throw new Error(
      'Canonical Functions content drifted from the bundled fallback; run npm run content:sync-functions.'
    );
  }
  console.log(
    `Verified public-only content: ${canonicalContent.projects.length} projects, `
    + `${canonicalContent.journal.length} journal entries; Functions fallback is exact.`
  );
} finally {
  await vite.close();
}
