import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_PATH = path.join(ROOT, 'public/portfolyo/data.js');
const APP_PATH = path.join(ROOT, 'public/portfolyo/js/app.js');

function permutations(a) {
  if (a.length <= 1) return [a];
  const out = [];
  a.forEach((x, i) => {
    permutations(a.slice(0, i).concat(a.slice(i + 1))).forEach((r) => out.push([x].concat(r)));
  });
  return out;
}

function genTrees(items) {
  if (items.length === 1) return [{ leaf: items[0], A: items[0].ar }];
  const out = [];
  for (let s = 1; s < items.length; s++) {
    const L = genTrees(items.slice(0, s));
    const Rr = genTrees(items.slice(s));
    L.forEach((l) => Rr.forEach((r) => {
      out.push({ dir: 'v', a: l, b: r, A: l.A + r.A });
      out.push({ dir: 'h', a: l, b: r, A: 1 / (1 / l.A + 1 / r.A) });
    }));
  }
  return out;
}

function exhaustiveBestCost(items, W, H, gap, cap) {
  const AT = (W * H) / items.length;
  function evalTree(t, w, h, max) {
    if (t.leaf) {
      const fh = Math.max(20, h - cap);
      const dv = Math.log((w / fh) / t.leaf.ar);
      const lr = Math.log(AT / Math.max(400, w * h));
      return 6 * dv * dv + 0.7 * lr * lr + (Math.min(w, fh) < 90 ? 50 : 0);
    }
    if (t.dir === 'v') {
      const w1 = ((w - gap) * t.a.A) / (t.a.A + t.b.A);
      const c = evalTree(t.a, w1, h, max);
      return c >= max ? c : c + evalTree(t.b, w - gap - w1, h, max - c);
    }
    const i1 = 1 / t.a.A;
    const i2 = 1 / t.b.A;
    const h1 = ((h - gap) * i1) / (i1 + i2);
    const c = evalTree(t.a, w, h1, max);
    return c >= max ? c : c + evalTree(t.b, w, h - gap - h1, max - c);
  }

  let bc = 1e18;
  const orders = items.length <= 6 ? permutations(items) : [items];
  for (const ord of orders) {
    for (const tr of genTrees(ord)) {
      const c = evalTree(tr, W, H, bc);
      if (c < bc) bc = c;
    }
  }
  return bc;
}

function collectProductionPackPages(portfolioData) {
  const { projects: P, order: ORDER } = portfolioData;
  const cases = [];

  for (const slug of ORDER.akademik) {
    const p = P[slug];
    if (!p) continue;
    const conceptImgs = (p.concept_imgs || []).slice(0, 3);
    cases.push({
      id: `${slug}:pc`,
      p,
      list: conceptImgs,
      W: 647,
      H: 626,
      opt: { gap: 12 },
    });

    const dr = (p.drawings || []).slice(0, 6);
    const si = dr.findIndex((x) => x.w / x.h > 5);
    if (si >= 0 && dr.length === 4) {
      const s = dr.splice(si, 1)[0];
      dr.push(s);
    }
    cases.push({
      id: `${slug}:pd`,
      p,
      list: dr,
      W: 1019,
      H: 592,
      opt: { gap: 14 },
    });
  }

  for (const slug of ORDER.otel) {
    const p = P[slug];
    if (!p) continue;
    const pl = (p.drawings || []).slice(0, 6);
    const ph = (p.visuals || []).slice(0, 2);
    const all = pl.concat(pl.length < 6 ? ph.slice(0, 6 - pl.length) : []);
    cases.push({
      id: `${slug}:hp`,
      p,
      list: all,
      W: 1019,
      H: 568,
      opt: { gap: 12 },
    });
  }

  const pr = (portfolioData.process && portfolioData.process.images) || [];
  const fallback = [];
  for (const slug of ORDER.otel) {
    const p = P[slug];
    if (p && p.drawings && p.drawings[0]) fallback.push({ p, it: p.drawings[0] });
  }
  const tiles = pr.length
    ? pr.map((it) => ({ p: { slug: '_process', title: 'Arşiv' }, it }))
    : fallback;
  cases.push({
    id: 'proc',
    p: null,
    list: tiles.slice(0, 6).map((e) => ({ p: e.p, it: e.it })),
    W: 641,
    H: 636,
    opt: { gap: 12 },
  });

  return cases;
}

function toItems(p, list) {
  return list.map((it, i) => ({
    p: it.p || p,
    it: it.it || it,
    ar: (it.it || it).w && (it.it || it).h ? (it.it || it).w / (it.it || it).h : 1.3,
    i,
  }));
}

describe('portfolyo guillotine packer', () => {
  let portfolioApi;
  let productionPages;

  beforeAll(() => {
    document.body.innerHTML = '<div id="stage"></div>';
    if (!window.matchMedia) {
      window.matchMedia = () => ({
        matches: false,
        media: '',
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      });
    }

    const dataCode = fs.readFileSync(DATA_PATH, 'utf8');
    const appCode = fs.readFileSync(APP_PATH, 'utf8');
    window.eval(dataCode);
    window.eval(appCode);

    portfolioApi = window.__portfolio;
    productionPages = collectProductionPackPages(window.PORTFOLIO);
  });

  it('stores exactly 12,156 canonical subtrees at n = 6', () => {
    const sixItems = Array.from({ length: 6 }, (_, i) => ({
      ar: 1 + i * 0.15,
      i,
    }));
    const byMask = portfolioApi.buildCanonicalSubtrees(sixItems);
    let totalNodes = 0;
    for (let mask = 1; mask < (1 << 6) - 1; mask++) {
      totalNodes += byMask[mask].length;
    }
    expect(totalNodes).toBe(12156);
  });

  it('matches exhaustive baseline optimal cost within 1e-12 across all 16 production pages', () => {
    expect(productionPages.length).toBe(16);

    for (const page of productionPages) {
      const gap = page.opt.gap || 12;
      const cap = page.opt.cap || 38;
      const items = toItems(page.p, page.list);
      const { tree, cost } = portfolioApi.findBestTree(items, page.W, page.H, gap, cap);
      const baselineCost = exhaustiveBestCost(items, page.W, page.H, gap, cap);

      expect(tree).not.toBeNull();
      expect(Math.abs(cost - baselineCost)).toBeLessThan(1e-12);
    }
  });

  it('packs all 16 production pages in under 150 ms with valid DOM output', () => {
    // Warm up JIT once before measuring
    for (const page of productionPages) {
      portfolioApi.pack(page.p, page.list, page.W, page.H, page.opt);
    }

    const start = performance.now();
    const outputs = productionPages.map((page) => ({
      page,
      html: portfolioApi.pack(page.p, page.list, page.W, page.H, page.opt),
    }));
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(150);

    for (const { page, html } of outputs) {
      expect(html).toContain('class="gl"');
      if (page.list.length > 1) {
        expect(html).toContain('class="gn"');
      }
      for (const entry of page.list) {
        const it = entry.it || entry;
        expect(html).toContain(it.file);
      }
    }
  });

  it('handles edge cases: empty list (n=0), single item (n=1), and linear fallback (n=7)', () => {
    const sampleProject = window.PORTFOLIO.projects.tasarim3;

    expect(portfolioApi.pack(sampleProject, [], 647, 626, { gap: 12 })).toBe('');
    expect(portfolioApi.findBestTree([], 647, 626, 12, 38)).toEqual({ tree: null, cost: 0 });

    const oneList = sampleProject.drawings.slice(0, 1);
    const oneHtml = portfolioApi.pack(sampleProject, oneList, 647, 626, { gap: 12 });
    expect(oneHtml).toContain('class="gl"');
    expect(oneHtml).not.toContain('class="gn"');
    expect(oneHtml).toContain(oneList[0].file);
    const oneItems = toItems(sampleProject, oneList);
    expect(
      Math.abs(
        portfolioApi.findBestTree(oneItems, 647, 626, 12, 38).cost -
          exhaustiveBestCost(oneItems, 647, 626, 12, 38),
      ),
    ).toBeLessThan(1e-12);

    const sevenList = sampleProject.drawings.concat(sampleProject.visuals.slice(0, 1));
    expect(sevenList.length).toBe(7);
    const sevenItems = toItems(sampleProject, sevenList);
    const sevenResult = portfolioApi.findBestTree(sevenItems, 1019, 592, 14, 38);
    const sevenBaseline = exhaustiveBestCost(sevenItems, 1019, 592, 14, 38);
    expect(Math.abs(sevenResult.cost - sevenBaseline)).toBeLessThan(1e-12);

    const sevenHtml = portfolioApi.pack(sampleProject, sevenList, 1019, 592, { gap: 14 });
    for (const item of sevenList) {
      expect(sevenHtml).toContain(item.file);
    }
  });

  it('produces byte-for-byte identical rendered HTML to master across all 40 ?print pages', () => {
    const appCode = fs.readFileSync(APP_PATH, 'utf8');
    const masterPackReplacement = `
  function permutations(a) { if (a.length <= 1) return [a]; const o = []; a.forEach((x, i) => permutations(a.slice(0, i).concat(a.slice(i + 1))).forEach((r) => o.push([x].concat(r)))); return o; }
  function findBestTree(items, W, H, gap, cap) {
    const n = items.length;
    if (n === 0) return { tree: null, cost: 0 };
    AT = W * H / n;
    let best = null, bc = 1e18;
    const orders = n <= 6 ? permutations(items) : [items];
    orders.forEach((ord) => { genTrees(ord).forEach((tr) => { const c = evalTree(tr, W, H, gap, cap, bc); if (c < bc) { bc = c; best = tr; } }); });
    return { tree: best, cost: bc };
  }
`;
    const findBestTreePattern =
      /  function findBestTree\(items, W, H, gap, cap\) \{[\s\S]*?\n  \}\n  function renderTree\(/;
    expect(findBestTreePattern.test(appCode)).toBe(true);
    const masterAppCode = appCode.replace(
      findBestTreePattern,
      `${masterPackReplacement}  function renderTree(`,
    );

    const renderPrintPages = (source) => {
      document.body.innerHTML = '<div id="stage"></div>';
      window.history.replaceState(null, '', '/portfolyo/?print');
      window.eval(source);
      return Array.from(document.querySelectorAll('#stage > .pw > .page')).map((el, idx) => ({
        page: idx + 1,
        className: el.className,
        html: el.innerHTML,
      }));
    };

    try {
      const prPages = renderPrintPages(appCode);
      const masterPages = renderPrintPages(masterAppCode);

      expect(prPages.length).toBe(40);
      expect(masterPages.length).toBe(40);

      const differingPages = [];
      for (let i = 0; i < 40; i++) {
        if (
          prPages[i].className !== masterPages[i].className ||
          prPages[i].html !== masterPages[i].html
        ) {
          differingPages.push(i + 1);
        }
      }
      expect(differingPages).toEqual([]);
    } finally {
      window.history.replaceState(null, '', '/');
      document.body.innerHTML = '<div id="stage"></div>';
      window.eval(appCode);
      portfolioApi = window.__portfolio;
    }
  });

  it('matches master exact tree selection on equal aspect ratios and exact-zero cost', () => {
    const treeSig = (t) => (t.leaf ? String(t.leaf.i) : `${t.dir}(${treeSig(t.a)},${treeSig(t.b)})`);
    const exhaustiveBestTree = (items, W, H, gap, cap) => {
      const AT = (W * H) / items.length;
      const evalT = (t, w, h, max) => {
        if (t.leaf) {
          const fh = Math.max(20, h - cap);
          const dv = Math.log((w / fh) / t.leaf.ar);
          const lr = Math.log(AT / Math.max(400, w * h));
          return 6 * dv * dv + 0.7 * lr * lr + (Math.min(w, fh) < 90 ? 50 : 0);
        }
        if (t.dir === 'v') {
          const w1 = ((w - gap) * t.a.A) / (t.a.A + t.b.A);
          const c = evalT(t.a, w1, h, max);
          return c >= max ? c : c + evalT(t.b, w - gap - w1, h, max - c);
        }
        const i1 = 1 / t.a.A;
        const i2 = 1 / t.b.A;
        const h1 = ((h - gap) * i1) / (i1 + i2);
        const c = evalT(t.a, w, h1, max);
        return c >= max ? c : c + evalT(t.b, w, h - gap - h1, max - c);
      };
      let best = null;
      let bc = 1e18;
      for (const ord of permutations(items)) {
        for (const tr of genTrees(ord)) {
          const c = evalT(tr, W, H, bc);
          if (c < bc) {
            bc = c;
            best = tr;
          }
        }
      }
      return best;
    };

    const syntheticCases = [
      { items: Array.from({ length: 6 }, (_, i) => ({ ar: 1.0, i })), W: 1019, H: 592, gap: 14, cap: 38 },
      { items: [{ ar: 1.0, i: 0 }, { ar: 1.0, i: 1 }], W: 1012, H: 538, gap: 12, cap: 38 },
      { items: [{ ar: 1.5, i: 0 }, { ar: 0.75, i: 1 }, { ar: 1.5, i: 2 }, { ar: 0.75, i: 3 }], W: 800, H: 600, gap: 12, cap: 38 },
    ];

    for (const tc of syntheticCases) {
      const actual = portfolioApi.findBestTree(tc.items, tc.W, tc.H, tc.gap, tc.cap).tree;
      const expected = exhaustiveBestTree(tc.items, tc.W, tc.H, tc.gap, tc.cap);
      expect(treeSig(actual)).toBe(treeSig(expected));
    }
  });
});
