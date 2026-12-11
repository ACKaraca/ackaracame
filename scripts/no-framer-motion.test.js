import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

const collectSourceFiles = (directory) => {
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/u.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
};

describe('framer-motion removal regression guard', () => {
  it('contains no framer-motion dependency in package.json', () => {
    const packageJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));

    expect(packageJson.dependencies?.['framer-motion']).toBeUndefined();
    expect(packageJson.devDependencies?.['framer-motion']).toBeUndefined();
    expect(packageJson.optionalDependencies?.['framer-motion']).toBeUndefined();
    expect(packageJson.peerDependencies?.['framer-motion']).toBeUndefined();
  });

  it('contains no framer-motion imports in src/', () => {
    const offenders = [];
    for (const file of collectSourceFiles(SRC_DIR)) {
      const content = fs.readFileSync(file, 'utf8');
      if (/\bframer-motion\b/u.test(content)) {
        offenders.push(path.relative(ROOT_DIR, file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
