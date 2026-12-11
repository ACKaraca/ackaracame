import { useSyncExternalStore } from 'react';

/**
 * Which presentation the visitor chose: the 3D corridor (default) or the classic site. Picking the
 * classic home switches the sub-pages to their classic layout for the rest of the session.
 */
export type ViewMode = 'corridor' | 'classic';

export const NARROW_VIEWPORT_MAX_WIDTH = 480;

const KEY = 'ack.view';
const NARROW_MEDIA_QUERY = `(max-width: ${NARROW_VIEWPORT_MAX_WIDTH}px)`;
const listeners = new Set<() => void>();
let memoryOverride: ViewMode | null = null;

const isNarrowViewport = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(NARROW_MEDIA_QUERY).matches;
  }
  return window.innerWidth <= NARROW_VIEWPORT_MAX_WIDTH;
};

const readOverride = (): ViewMode | null => {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(KEY);
    return stored === 'classic' || stored === 'corridor' ? stored : null;
  } catch {
    return memoryOverride;
  }
};

const read = (): ViewMode => {
  const override = readOverride();
  if (override) return override;
  return isNarrowViewport() ? 'classic' : 'corridor';
};

export const setViewMode = (mode: ViewMode) => {
  const previous = read();
  const previousOverride = readOverride();
  memoryOverride = mode;
  try {
    window.sessionStorage.setItem(KEY, mode);
  } catch {
    // Storage blocked: keep the choice in memory for this session.
  }
  if (previous !== mode || previousOverride !== mode) {
    listeners.forEach((listener) => listener());
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }
  const mql = typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_MEDIA_QUERY) : null;
  const onViewportChange = () => listener();
  mql?.addEventListener?.('change', onViewportChange);
  window.addEventListener('resize', onViewportChange, { passive: true });
  return () => {
    listeners.delete(listener);
    mql?.removeEventListener?.('change', onViewportChange);
    window.removeEventListener('resize', onViewportChange);
  };
};

/** The prerendered HTML is the classic page, so the server snapshot is classic. */
export const useViewMode = () => useSyncExternalStore(subscribe, read, (): ViewMode => 'classic');

/** Routes that have a corridor presentation besides the home page. */
export const CORRIDOR_PAGES = ['work', 'about', 'lab', 'journal', 'contact', 'privacy', 'terms'] as const;
export type CorridorPage = (typeof CORRIDOR_PAGES)[number];
