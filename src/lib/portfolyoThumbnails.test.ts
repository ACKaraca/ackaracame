import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import portfolioAppSource from '../../public/portfolyo/js/app.js?raw';
import portfolioDataSource from '../../public/portfolyo/data.js?raw';

interface PortfolioApi {
  go: (index: number, instant?: boolean) => void;
  setMode: (mode: 'present' | 'scroll' | 'grid') => void;
  pages: Array<{ type: string; title: string }>;
  TOTAL: number;
}

declare global {
  interface Window {
    PORTFOLIO?: unknown;
    __portfolio?: PortfolioApi;
    __ready?: boolean;
  }
}

const THUMB_PATTERN = /^\/portfolyo\/assets\/_thumbs\/[a-z0-9]+__[^/]+$/;
const FULL_ASSET_PATTERN = /^\/portfolyo\/assets\/[a-z0-9]+\/[^/]+$/;

describe('portfolyo multi-image thumbnails', () => {
  const trackedListeners: Array<{
    type: string;
    listener: EventListenerOrEventListenerObject;
    options?: boolean | AddEventListenerOptions;
  }> = [];

  const originalAddEventListener = window.addEventListener.bind(window);
  const originalScrollTo = window.scrollTo;
  const originalScrollIntoView = Element.prototype.scrollIntoView;

  beforeEach(() => {
    vi.useFakeTimers();
    trackedListeners.length = 0;

    vi.spyOn(window, 'addEventListener').mockImplementation((type, listener, options) => {
      trackedListeners.push({ type, listener, options });
      originalAddEventListener(type, listener, options);
    });

    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    for (const { type, listener, options } of trackedListeners) {
      window.removeEventListener(type, listener, options);
    }
    trackedListeners.length = 0;

    vi.restoreAllMocks();
    vi.useRealTimers();

    window.scrollTo = originalScrollTo;
    Element.prototype.scrollIntoView = originalScrollIntoView;
    document.body.innerHTML = '';
    delete document.body.dataset.mode;
    delete document.body.dataset.prev;
    delete document.body.dataset.dir;
    delete document.documentElement.dataset.mode;
    delete window.PORTFOLIO;
    delete window.__portfolio;
    delete window.__ready;
    window.history.replaceState(null, '', '/');
  });

  function bootPortfolio(url: string): PortfolioApi {
    window.history.replaceState(null, '', url);
    document.body.innerHTML = '<div id="stage"></div>';
    new Function(portfolioDataSource)();
    new Function(portfolioAppSource)();
    expect(window.__portfolio).toBeDefined();
    return window.__portfolio!;
  }

  it('loads 640px thumbnails for pc, pd, and hp cells in interactive mode while keeping heroes and pv mosaics full-res', () => {
    const api = bootPortfolio('/portfolyo/');

    for (let i = 0; i < api.TOTAL; i += 1) {
      api.go(i, true);
    }

    const multiSlides = document.querySelectorAll('.page.pc, .page.pd, .page.pv, .page.hp');
    expect(multiSlides).toHaveLength(20);

    const multiImages = Array.from(
      document.querySelectorAll<HTMLImageElement>('.page.pc img, .page.pd img, .page.hp img'),
    );
    expect(multiImages.length).toBeGreaterThan(0);
    for (const image of multiImages) {
      expect(image.getAttribute('src')).toMatch(THUMB_PATTERN);
    }

    // pv mosaic tiles are full-bleed cover crops far larger than 640px, so they stay full-res.
    const mosaicImages = Array.from(document.querySelectorAll<HTMLImageElement>('.page.pv img'));
    expect(mosaicImages.length).toBeGreaterThan(0);
    for (const image of mosaicImages) {
      expect(image.getAttribute('src')).toMatch(FULL_ASSET_PATTERN);
    }

    const heroImages = Array.from(
      document.querySelectorAll<HTMLImageElement>('.page.ph img, .page.ho img, .page.end img'),
    );
    expect(heroImages.length).toBeGreaterThan(0);
    for (const image of heroImages) {
      expect(image.getAttribute('src')).toMatch(FULL_ASSET_PATTERN);
    }

    const procImages = Array.from(document.querySelectorAll<HTMLImageElement>('.page.proc img'));
    expect(procImages.length).toBeGreaterThan(0);
    for (const image of procImages) {
      expect(image.getAttribute('src')).toMatch(/^\/portfolyo\/assets\/_process\/[^/]+$/);
    }
  });

  it('upgrades thumbnail URLs to full resolution when opening the lightbox', () => {
    const api = bootPortfolio('/portfolyo/');
    const lightbox = document.querySelector<HTMLElement>('.lightbox');
    const lightboxImg = lightbox?.querySelector<HTMLImageElement>('img');
    expect(lightbox).not.toBeNull();
    expect(lightboxImg).not.toBeNull();

    for (const slideType of ['pc', 'pd', 'hp'] as const) {
      const index = api.pages.findIndex((page) => page.type === slideType);
      expect(index).toBeGreaterThanOrEqual(0);
      api.go(index, true);

      const fig = document.querySelector<HTMLElement>(`.page.${slideType} .fig`);
      const cellImg = fig?.querySelector<HTMLImageElement>('img');
      expect(fig).not.toBeNull();
      expect(cellImg?.getAttribute('src')).toMatch(THUMB_PATTERN);

      fig!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(lightbox!.classList.contains('on')).toBe(true);
      expect(lightboxImg!.getAttribute('src')).toMatch(FULL_ASSET_PATTERN);
      expect(lightboxImg!.getAttribute('src')).not.toContain('/_thumbs/');

      lightbox!.click();
      expect(lightbox!.classList.contains('on')).toBe(false);
    }
  });

  it('loads all pages and upgrades multi-image cells to full resolution on beforeprint', () => {
    bootPortfolio('/portfolyo/');

    window.dispatchEvent(new Event('beforeprint'));

    expect(document.querySelectorAll('img[data-src]')).toHaveLength(0);

    const multiImages = Array.from(
      document.querySelectorAll<HTMLImageElement>('.page.pc img, .page.pd img, .page.pv img, .page.hp img'),
    );
    expect(multiImages).toHaveLength(98);
    for (const image of multiImages) {
      expect(image.getAttribute('src')).toMatch(FULL_ASSET_PATTERN);
      expect(image.getAttribute('src')).not.toContain('/_thumbs/');
    }
  });

  it('emits full-resolution URLs directly for multi-image cells in ?print mode', () => {
    bootPortfolio('/portfolyo/?print');

    expect(document.body.dataset.mode).toBe('print');
    expect(document.querySelectorAll('img[data-src]')).toHaveLength(0);

    const multiImages = Array.from(
      document.querySelectorAll<HTMLImageElement>('.page.pc img, .page.pd img, .page.pv img, .page.hp img'),
    );
    expect(multiImages).toHaveLength(98);
    for (const image of multiImages) {
      expect(image.getAttribute('src')).toMatch(FULL_ASSET_PATTERN);
      expect(image.getAttribute('src')).not.toContain('/_thumbs/');
    }
  });

  it('falls back to the full-resolution URL if a thumbnail fails to load', () => {
    const api = bootPortfolio('/portfolyo/');
    const pcIndex = api.pages.findIndex((page) => page.type === 'pc');
    api.go(pcIndex, true);

    const thumbImg = document.querySelector<HTMLImageElement>('.page.pc img');
    expect(thumbImg).not.toBeNull();
    expect(thumbImg!.getAttribute('src')).toMatch(THUMB_PATTERN);

    thumbImg!.onerror?.(new Event('error'));
    expect(thumbImg!.getAttribute('src')).toMatch(FULL_ASSET_PATTERN);
    expect(thumbImg!.getAttribute('src')).not.toContain('/_thumbs/');
  });
});
