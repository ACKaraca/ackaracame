import { describe, expect, it } from 'vitest';
import contrastTokensCss from './contrast-tokens.css?raw';
import globalCss from './global.css?raw';
import studioCss from './studio.css?raw';
import corridorCss from '../components/corridor/corridor.css?raw';
import mainTsx from '../main.tsx?raw';

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

type TokenMap = Record<string, string>;

const stripComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//gu, '');

const normalizeSelector = (selector: string): string =>
  selector.replace(/\s+/gu, ' ').replace(/"/gu, "'").trim();

/**
 * Extracts top-level CSS rule blocks (skipping nested @-rules like @media / @keyframes)
 * and collects custom property declarations for blocks whose selector matches `targetSelector`.
 */
const extractTokensForSelector = (css: string, targetSelector: string): TokenMap => {
  const cleaned = stripComments(css);
  const target = normalizeSelector(targetSelector);
  const tokens: TokenMap = {};

  let index = 0;
  while (index < cleaned.length) {
    const openBrace = cleaned.indexOf('{', index);
    if (openBrace === -1) break;

    const header = cleaned.slice(index, openBrace).trim();

    let depth = 1;
    let cursor = openBrace + 1;
    while (cursor < cleaned.length && depth > 0) {
      if (cleaned[cursor] === '{') depth += 1;
      else if (cleaned[cursor] === '}') depth -= 1;
      cursor += 1;
    }

    const body = cleaned.slice(openBrace + 1, cursor - 1);
    index = cursor;

    if (header.startsWith('@')) continue;

    const selectors = header.split(',').map(normalizeSelector);
    if (!selectors.includes(target)) continue;

    const declRegex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/giu;
    for (const match of body.matchAll(declRegex)) {
      const [, name, rawValue] = match;
      if (name && rawValue) {
        tokens[name.trim()] = rawValue.trim();
      }
    }
  }

  return tokens;
};

const parseColor = (rawValue: string, tokens: TokenMap, depth = 0): Rgba => {
  if (depth > 8) {
    throw new Error(`Circular CSS custom property reference while parsing "${rawValue}"`);
  }

  const value = rawValue.trim();

  if (value === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const varMatch = /^var\(\s*(--[a-z0-9-]+)(?:\s*,\s*([^)]+))?\s*\)$/iu.exec(value);
  if (varMatch) {
    const [, tokenName, fallback] = varMatch;
    const resolved = tokenName ? tokens[tokenName] : undefined;
    if (resolved !== undefined) {
      return parseColor(resolved, tokens, depth + 1);
    }
    if (fallback !== undefined) {
      return parseColor(fallback, tokens, depth + 1);
    }
    throw new Error(`Undefined CSS custom property: ${tokenName}`);
  }

  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value);
  if (hexMatch) {
    const rawHex = hexMatch[1] ?? '';
    const hex =
      rawHex.length === 3
        ? rawHex
            .split('')
            .map((ch) => ch + ch)
            .join('')
        : rawHex;
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
      a: 1,
    };
  }

  const rgbMatch =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/iu.exec(value);
  if (rgbMatch) {
    return {
      r: Number.parseFloat(rgbMatch[1] ?? '0'),
      g: Number.parseFloat(rgbMatch[2] ?? '0'),
      b: Number.parseFloat(rgbMatch[3] ?? '0'),
      a: rgbMatch[4] !== undefined ? Number.parseFloat(rgbMatch[4]) : 1,
    };
  }

  const mixMatch =
    /^color-mix\(\s*in\s+srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+?)\s*\)$/iu.exec(value);
  if (mixMatch) {
    const c1 = parseColor(mixMatch[1] ?? '', tokens, depth + 1);
    const weight = Number.parseFloat(mixMatch[2] ?? '0') / 100;
    const c2 = parseColor(mixMatch[3] ?? '', tokens, depth + 1);

    if (c2.a === 0) {
      return { r: c1.r, g: c1.g, b: c1.b, a: c1.a * weight };
    }
    return {
      r: c1.r * weight + c2.r * (1 - weight),
      g: c1.g * weight + c2.g * (1 - weight),
      b: c1.b * weight + c2.b * (1 - weight),
      a: c1.a * weight + c2.a * (1 - weight),
    };
  }

  throw new Error(`Unsupported CSS color syntax: "${value}"`);
};

const compositeOver = (fg: Rgba, bg: Rgba): Rgba => {
  const alpha = fg.a;
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
    a: 1,
  };
};

const relativeLuminance = ({ r, g, b }: Rgba): number => {
  const linearize = (channel: number): number => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
};

const contrastRatio = (fg: Rgba, bg: Rgba): number => {
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

const resolveSurface = (surfaceChain: string[], tokens: TokenMap): Rgba => {
  if (surfaceChain.length === 0) {
    throw new Error('Surface chain must contain at least one color');
  }
  let current = parseColor(surfaceChain[0] ?? '', tokens);
  for (let i = 1; i < surfaceChain.length; i += 1) {
    const layer = parseColor(surfaceChain[i] ?? '', tokens);
    current = compositeOver(layer, current);
  }
  return current;
};

interface ContrastExpectation {
  label: string;
  fg: string;
  bg: string[];
  minRatio: number;
}

// Merge tokens in exact stylesheet cascade order: contrast-tokens.css -> domain stylesheet
const publicLightTokens: TokenMap = {
  ...extractTokensForSelector(contrastTokensCss, ':root'),
  ...extractTokensForSelector(globalCss, ':root'),
};

const publicDarkTokens: TokenMap = {
  ...publicLightTokens,
  ...extractTokensForSelector(contrastTokensCss, "html[data-theme='dark']"),
  ...extractTokensForSelector(globalCss, "html[data-theme='dark']"),
};

const studioLightTokens: TokenMap = {
  ...extractTokensForSelector(contrastTokensCss, '.studio-root'),
  ...extractTokensForSelector(studioCss, '.studio-root'),
};

const studioDarkTokens: TokenMap = {
  ...studioLightTokens,
  ...extractTokensForSelector(contrastTokensCss, "[data-theme='dark'] .studio-root"),
  ...extractTokensForSelector(studioCss, "[data-theme='dark'] .studio-root"),
};

const corridorDarkTokens: TokenMap = {
  ...extractTokensForSelector(contrastTokensCss, '.corridor'),
  ...extractTokensForSelector(corridorCss, '.corridor'),
};

const corridorLightTokens: TokenMap = {
  ...corridorDarkTokens,
  ...extractTokensForSelector(contrastTokensCss, ":root[data-theme='light'] .corridor"),
  ...extractTokensForSelector(corridorCss, ":root[data-theme='light'] .corridor"),
};

const assertMatrix = (tokens: TokenMap, cases: ContrastExpectation[]): void => {
  for (const testCase of cases) {
    const fg = parseColor(testCase.fg, tokens);
    const bg = resolveSurface(testCase.bg, tokens);
    const ratio = contrastRatio(fg, bg);
    expect(
      ratio,
      `${testCase.label}: expected >= ${testCase.minRatio.toFixed(1)}:1, got ${ratio.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(testCase.minRatio);
  }
};

describe('semantic contrast tokens (WCAG 2.2 AA)', () => {
  it('imports contrast-tokens.css before global.css in main.tsx and preserves forced-colors focus', () => {
    const contrastImport = mainTsx.indexOf("./styles/contrast-tokens.css");
    const globalImport = mainTsx.indexOf("./styles/global.css");
    expect(contrastImport).toBeGreaterThan(-1);
    expect(globalImport).toBeGreaterThan(contrastImport);
    expect(contrastTokensCss).toContain('@media (forced-colors: active)');
  });

  it('keeps studio and corridor tokens scoped out of public :root selectors', () => {
    const rootKeys = [
      ...Object.keys(extractTokensForSelector(contrastTokensCss, ':root')),
      ...Object.keys(extractTokensForSelector(contrastTokensCss, "html[data-theme='dark']")),
      ...Object.keys(extractTokensForSelector(studioCss, ':root')),
      ...Object.keys(extractTokensForSelector(corridorCss, ':root')),
    ];

    const leaked = rootKeys.filter(
      (key) => key.startsWith('--studio-') || key.startsWith('--corridor-'),
    );
    expect(leaked).toEqual([]);
  });

  it('passes WCAG 2.2 text (4.5:1) and non-text (3.0:1) contrast in public light theme', () => {
    assertMatrix(publicLightTokens, [
      { label: 'light --ink on --bg', fg: 'var(--ink)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'light --ink-soft on --bg', fg: 'var(--ink-soft)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'light --ink-faint on --bg', fg: 'var(--ink-faint)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'light --ink-faint on --bg-raised', fg: 'var(--ink-faint)', bg: ['var(--bg-raised)'], minRatio: 4.5 },
      { label: 'light --ink-faint on --bg-deep', fg: 'var(--ink-faint)', bg: ['var(--bg-deep)'], minRatio: 4.5 },
      { label: 'light --signal-ink on --bg', fg: 'var(--signal-ink)', bg: ['var(--bg)'], minRatio: 4.5 },
      {
        label: 'light .availability (--signal-ink on --signal-soft over --bg)',
        fg: 'var(--signal-ink)',
        bg: ['var(--bg)', 'var(--signal-soft)'],
        minRatio: 4.5,
      },
      { label: 'light --danger on --bg', fg: 'var(--danger)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'light --danger on --bg-raised', fg: 'var(--danger)', bg: ['var(--bg-raised)'], minRatio: 4.5 },
      { label: 'light --line-control on --bg', fg: 'var(--line-control)', bg: ['var(--bg)'], minRatio: 3.0 },
      { label: 'light --line-control on --bg-raised', fg: 'var(--line-control)', bg: ['var(--bg-raised)'], minRatio: 3.0 },
      { label: 'light --line-control on --bg-deep', fg: 'var(--line-control)', bg: ['var(--bg-deep)'], minRatio: 3.0 },
      { label: 'light --focus-ring on --bg', fg: 'var(--focus-ring)', bg: ['var(--bg)'], minRatio: 3.0 },
      { label: 'light --focus-ring on --bg-raised', fg: 'var(--focus-ring)', bg: ['var(--bg-raised)'], minRatio: 3.0 },
      { label: 'light --inverse-ink on --inverse-bg', fg: 'var(--inverse-ink)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'light --inverse-ink-muted on --inverse-bg', fg: 'var(--inverse-ink-muted)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'light --inverse-accent-hover on --inverse-bg', fg: 'var(--inverse-accent-hover)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'light --inverse-focus-ring on --inverse-bg (text & focus)', fg: 'var(--inverse-focus-ring)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'light --inverse-line-control on --inverse-bg', fg: 'var(--inverse-line-control)', bg: ['var(--inverse-bg)'], minRatio: 3.0 },
    ]);
  });

  it('passes WCAG 2.2 text (4.5:1) and non-text (3.0:1) contrast in public dark theme', () => {
    assertMatrix(publicDarkTokens, [
      { label: 'dark --ink on --bg', fg: 'var(--ink)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'dark --ink-soft on --bg', fg: 'var(--ink-soft)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'dark --ink-faint on --bg', fg: 'var(--ink-faint)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'dark --ink-faint on --bg-raised', fg: 'var(--ink-faint)', bg: ['var(--bg-raised)'], minRatio: 4.5 },
      { label: 'dark --ink-faint on --bg-deep', fg: 'var(--ink-faint)', bg: ['var(--bg-deep)'], minRatio: 4.5 },
      { label: 'dark --signal-ink on --bg', fg: 'var(--signal-ink)', bg: ['var(--bg)'], minRatio: 4.5 },
      {
        label: 'dark .availability (--signal-ink on --signal-soft over --bg)',
        fg: 'var(--signal-ink)',
        bg: ['var(--bg)', 'var(--signal-soft)'],
        minRatio: 4.5,
      },
      { label: 'dark --danger on --bg', fg: 'var(--danger)', bg: ['var(--bg)'], minRatio: 4.5 },
      { label: 'dark --danger on --bg-raised', fg: 'var(--danger)', bg: ['var(--bg-raised)'], minRatio: 4.5 },
      { label: 'dark --line-control on --bg', fg: 'var(--line-control)', bg: ['var(--bg)'], minRatio: 3.0 },
      { label: 'dark --line-control on --bg-raised', fg: 'var(--line-control)', bg: ['var(--bg-raised)'], minRatio: 3.0 },
      { label: 'dark --line-control on --bg-deep', fg: 'var(--line-control)', bg: ['var(--bg-deep)'], minRatio: 3.0 },
      { label: 'dark --focus-ring on --bg', fg: 'var(--focus-ring)', bg: ['var(--bg)'], minRatio: 3.0 },
      { label: 'dark --focus-ring on --bg-raised', fg: 'var(--focus-ring)', bg: ['var(--bg-raised)'], minRatio: 3.0 },
      { label: 'dark --inverse-ink on --inverse-bg', fg: 'var(--inverse-ink)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'dark --inverse-ink-muted on --inverse-bg', fg: 'var(--inverse-ink-muted)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'dark --inverse-accent-hover on --inverse-bg', fg: 'var(--inverse-accent-hover)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'dark --inverse-focus-ring on --inverse-bg (text & focus)', fg: 'var(--inverse-focus-ring)', bg: ['var(--inverse-bg)'], minRatio: 4.5 },
      { label: 'dark --inverse-line-control on --inverse-bg', fg: 'var(--inverse-line-control)', bg: ['var(--inverse-bg)'], minRatio: 3.0 },
    ]);
  });

  it('passes WCAG 2.2 text (4.5:1) and non-text (3.0:1) contrast in studio light and dark themes', () => {
    assertMatrix(studioLightTokens, [
      { label: 'studio light --studio-ink on --studio-bg', fg: 'var(--studio-ink)', bg: ['var(--studio-bg)'], minRatio: 4.5 },
      { label: 'studio light --studio-muted on --studio-bg', fg: 'var(--studio-muted)', bg: ['var(--studio-bg)'], minRatio: 4.5 },
      { label: 'studio light --studio-muted on --studio-panel', fg: 'var(--studio-muted)', bg: ['var(--studio-panel)'], minRatio: 4.5 },
      { label: 'studio light --studio-muted on --studio-panel-strong', fg: 'var(--studio-muted)', bg: ['var(--studio-panel-strong)'], minRatio: 4.5 },
      { label: 'studio light --studio-accent-ink on --studio-accent', fg: 'var(--studio-accent-ink)', bg: ['var(--studio-accent)'], minRatio: 4.5 },
      { label: 'studio light --studio-danger-ink on --studio-danger', fg: 'var(--studio-danger-ink)', bg: ['var(--studio-danger)'], minRatio: 4.5 },
      { label: 'studio light --studio-line-control on --studio-bg', fg: 'var(--studio-line-control)', bg: ['var(--studio-bg)'], minRatio: 3.0 },
      { label: 'studio light --studio-line-control on --studio-panel', fg: 'var(--studio-line-control)', bg: ['var(--studio-panel)'], minRatio: 3.0 },
      { label: 'studio light --studio-line-control on --studio-panel-strong', fg: 'var(--studio-line-control)', bg: ['var(--studio-panel-strong)'], minRatio: 3.0 },
      { label: 'studio light --studio-focus-ring on --studio-bg', fg: 'var(--studio-focus-ring)', bg: ['var(--studio-bg)'], minRatio: 3.0 },
    ]);

    assertMatrix(studioDarkTokens, [
      { label: 'studio dark --studio-ink on --studio-bg', fg: 'var(--studio-ink)', bg: ['var(--studio-bg)'], minRatio: 4.5 },
      { label: 'studio dark --studio-muted on --studio-bg', fg: 'var(--studio-muted)', bg: ['var(--studio-bg)'], minRatio: 4.5 },
      { label: 'studio dark --studio-muted on --studio-panel', fg: 'var(--studio-muted)', bg: ['var(--studio-panel)'], minRatio: 4.5 },
      { label: 'studio dark --studio-muted on --studio-panel-strong', fg: 'var(--studio-muted)', bg: ['var(--studio-panel-strong)'], minRatio: 4.5 },
      { label: 'studio dark --studio-accent-ink on --studio-accent', fg: 'var(--studio-accent-ink)', bg: ['var(--studio-accent)'], minRatio: 4.5 },
      { label: 'studio dark --studio-danger-ink on --studio-danger', fg: 'var(--studio-danger-ink)', bg: ['var(--studio-danger)'], minRatio: 4.5 },
      { label: 'studio dark --studio-line-control on --studio-bg', fg: 'var(--studio-line-control)', bg: ['var(--studio-bg)'], minRatio: 3.0 },
      { label: 'studio dark --studio-line-control on --studio-panel', fg: 'var(--studio-line-control)', bg: ['var(--studio-panel)'], minRatio: 3.0 },
      { label: 'studio dark --studio-line-control on --studio-panel-strong', fg: 'var(--studio-line-control)', bg: ['var(--studio-panel-strong)'], minRatio: 3.0 },
      { label: 'studio dark --studio-focus-ring on --studio-panel-strong', fg: 'var(--studio-focus-ring)', bg: ['var(--studio-panel-strong)'], minRatio: 3.0 },
    ]);
  });

  it('passes WCAG 2.2 text (4.5:1) and non-text (3.0:1) contrast in corridor dark and light themes', () => {
    assertMatrix(corridorDarkTokens, [
      { label: 'corridor dark --corridor-ink on --corridor-bg', fg: 'var(--corridor-ink)', bg: ['var(--corridor-bg)'], minRatio: 4.5 },
      { label: 'corridor dark --corridor-soft on --corridor-bg', fg: 'var(--corridor-soft)', bg: ['var(--corridor-bg)'], minRatio: 4.5 },
      { label: 'corridor dark --corridor-pill-muted on #f6f5f2', fg: 'var(--corridor-pill-muted)', bg: ['#f6f5f2'], minRatio: 4.5 },
      { label: 'corridor dark --corridor-line-control on --corridor-bg', fg: 'var(--corridor-line-control)', bg: ['var(--corridor-bg)'], minRatio: 3.0 },
      {
        label: 'corridor dark --corridor-line-control on --corridor-glass over --corridor-bg',
        fg: 'var(--corridor-line-control)',
        bg: ['var(--corridor-bg)', 'var(--corridor-glass)'],
        minRatio: 3.0,
      },
      { label: 'corridor dark --corridor-focus-ring on --corridor-bg', fg: 'var(--corridor-focus-ring)', bg: ['var(--corridor-bg)'], minRatio: 3.0 },
    ]);

    assertMatrix(corridorLightTokens, [
      { label: 'corridor light --corridor-ink on --corridor-bg', fg: 'var(--corridor-ink)', bg: ['var(--corridor-bg)'], minRatio: 4.5 },
      { label: 'corridor light --corridor-soft on --corridor-bg', fg: 'var(--corridor-soft)', bg: ['var(--corridor-bg)'], minRatio: 4.5 },
      { label: 'corridor light --corridor-pill-muted on #f6f5f2', fg: 'var(--corridor-pill-muted)', bg: ['#f6f5f2'], minRatio: 4.5 },
      { label: 'corridor light --corridor-line-control on --corridor-bg', fg: 'var(--corridor-line-control)', bg: ['var(--corridor-bg)'], minRatio: 3.0 },
      {
        label: 'corridor light --corridor-line-control on --corridor-glass over --corridor-bg',
        fg: 'var(--corridor-line-control)',
        bg: ['var(--corridor-bg)', 'var(--corridor-glass)'],
        minRatio: 3.0,
      },
      { label: 'corridor light --corridor-focus-ring on --corridor-bg', fg: 'var(--corridor-focus-ring)', bg: ['var(--corridor-bg)'], minRatio: 3.0 },
    ]);
  });
});
