import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

export type OverlayInertTarget = RefObject<HTMLElement | null> | string;

export interface UseOverlayFocusOptions {
  /** Whether the overlay is currently active and should trap focus. */
  open: boolean;
  /** Primary overlay container ref. */
  containerRef: RefObject<HTMLElement | null>;
  /** Optional external controls (e.g. a toggle button) allowed in the focus cycle. */
  extraFocusRefs?: ReadonlyArray<RefObject<HTMLElement | null>>;
  /** Background element refs or CSS selectors to mark `inert` while open. */
  inertTargets?: ReadonlyArray<OverlayInertTarget>;
  /**
   * When true, walks up from `containerRef` to `document.body` and marks all
   * non-ancestor, non-extra sibling elements `inert` while open.
   */
  isolateSiblings?: boolean;
  /** Invoked when Escape is pressed while the overlay is open. */
  onDismiss?: () => void;
  /** Fallback focus target when the originally captured trigger is unavailable on close. */
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  /**
   * Whether to restore focus when the overlay closes (defaults to `true`).
   * May be a callback checked at close time (e.g. to suppress restoration during navigation).
   */
  restoreFocus?: boolean | (() => boolean);
  /**
   * Optional identity key for the active panel inside an already-open overlay.
   * When this changes while `open` remains `true`, focus moves into the new panel
   * without overwriting the originally captured trigger element.
   */
  focusKey?: string | number | null;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(',');

const isElementHiddenOrInert = (element: HTMLElement): boolean => {
  if (!element.isConnected) return true;
  if (element.hasAttribute('disabled') || element.closest('[hidden], [inert]')) return true;
  const style = window.getComputedStyle(element);
  return style.display === 'none' || style.visibility === 'hidden';
};

const isFocusableTarget = (element: HTMLElement | null): element is HTMLElement => {
  if (!element) return false;
  if (element === document.body || element === document.documentElement) return false;
  return !isElementHiddenOrInert(element);
};

const getContainerFocusables = (container: HTMLElement | null): HTMLElement[] => {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    .filter((element) => !isElementHiddenOrInert(element));
};

const collectInertElements = (
  container: HTMLElement | null,
  extraElements: HTMLElement[],
  targets: ReadonlyArray<OverlayInertTarget> | undefined,
  isolateSiblings: boolean,
): HTMLElement[] => {
  const candidates = new Set<HTMLElement>();

  if (targets) {
    for (const target of targets) {
      if (typeof target === 'string') {
        document.querySelectorAll<HTMLElement>(target).forEach((el) => candidates.add(el));
      } else if (target.current) {
        candidates.add(target.current);
      }
    }
  }

  if (isolateSiblings && container) {
    let current: HTMLElement | null = container;
    while (current && current !== document.body) {
      const parent: HTMLElement | null = current.parentElement;
      if (!parent) break;
      for (const child of Array.from(parent.children)) {
        if (child instanceof HTMLElement && child !== current) {
          candidates.add(child);
        }
      }
      current = parent;
    }
  }

  const protectedNodes = [container, ...extraElements].filter((node): node is HTMLElement => Boolean(node));
  const result: HTMLElement[] = [];

  for (const element of candidates) {
    const conflictsWithOverlay = protectedNodes.some(
      (node) => element === node || element.contains(node) || node.contains(element),
    );
    if (!conflictsWithOverlay && !element.hasAttribute('inert')) {
      result.push(element);
    }
  }

  return result;
};

/**
 * Shared overlay focus manager: captures the trigger element on open, moves focus
 * into the overlay via `requestAnimationFrame`, marks background elements `inert`,
 * traps `Tab` / `Shift+Tab`, dismisses on `Escape`, and restores focus on close.
 */
export const useOverlayFocus = ({
  open,
  containerRef,
  extraFocusRefs,
  inertTargets,
  isolateSiblings = false,
  onDismiss,
  fallbackFocusRef,
  restoreFocus = true,
  focusKey,
}: UseOverlayFocusOptions) => {
  const optionsRef = useRef({
    extraFocusRefs,
    inertTargets,
    isolateSiblings,
    onDismiss,
    fallbackFocusRef,
    restoreFocus,
  });

  useLayoutEffect(() => {
    optionsRef.current = {
      extraFocusRefs,
      inertTargets,
      isolateSiblings,
      onDismiss,
      fallbackFocusRef,
      restoreFocus,
    };
  });

  const previousFocusRef = useRef<HTMLElement | null>(null);
  const lastFocusKeyRef = useRef<string | number | null | undefined>(focusKey);

  useEffect(() => {
    if (!open) return undefined;

    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousFocusRef.current = active && active !== document.body && active !== document.documentElement
      ? active
      : null;

    const getExtraElements = () => (optionsRef.current.extraFocusRefs ?? [])
      .map((ref) => ref.current)
      .filter((element): element is HTMLElement => element !== null && !isElementHiddenOrInert(element));

    const getFocusCycle = () => {
      const seen = new Set<HTMLElement>();
      const ordered: HTMLElement[] = [];
      for (const element of [...getExtraElements(), ...getContainerFocusables(containerRef.current)]) {
        if (!seen.has(element)) {
          seen.add(element);
          ordered.push(element);
        }
      }
      return ordered;
    };

    const markedInert = collectInertElements(
      containerRef.current,
      getExtraElements(),
      optionsRef.current.inertTargets,
      optionsRef.current.isolateSiblings,
    );
    markedInert.forEach((element) => element.setAttribute('inert', ''));

    const frameId = window.requestAnimationFrame(() => {
      const firstInside = getContainerFocusables(containerRef.current)[0];
      if (firstInside) {
        firstInside.focus();
        return;
      }
      const container = containerRef.current;
      if (container && !isElementHiddenOrInert(container) && container.tabIndex >= 0) {
        container.focus();
        return;
      }
      getExtraElements()[0]?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        optionsRef.current.onDismiss?.();
        return;
      }
      if (event.key !== 'Tab') return;

      const elements = getFocusCycle();
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first || !last) return;

      const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!activeElement || !elements.includes(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    lastFocusKeyRef.current = focusKey;

    return () => {
      window.cancelAnimationFrame(frameId);
      document.removeEventListener('keydown', handleKeyDown);
      markedInert.forEach((element) => element.removeAttribute('inert'));

      const shouldRestore = typeof optionsRef.current.restoreFocus === 'function'
        ? optionsRef.current.restoreFocus()
        : optionsRef.current.restoreFocus;

      if (shouldRestore) {
        const trigger = previousFocusRef.current;
        const fallback = optionsRef.current.fallbackFocusRef?.current ?? null;
        if (isFocusableTarget(trigger)) {
          trigger.focus();
        } else if (isFocusableTarget(fallback)) {
          fallback.focus();
        }
      }

      previousFocusRef.current = null;
    };
    // `focusKey` is handled by the companion effect below so changing panels preserves `previousFocusRef`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, containerRef]);

  useEffect(() => {
    if (!open) {
      lastFocusKeyRef.current = focusKey;
      return undefined;
    }
    if (lastFocusKeyRef.current === focusKey) return undefined;
    lastFocusKeyRef.current = focusKey;

    const frameId = window.requestAnimationFrame(() => {
      getContainerFocusables(containerRef.current)[0]?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [open, focusKey, containerRef]);
};
