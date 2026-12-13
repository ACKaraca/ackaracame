import { createElement, StrictMode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { AppErrorBoundary, decodeHashTargetId, ScrollManager } from './App';

describe('route fragment parsing', () => {
  it('decodes a valid element id without treating it as a CSS selector', () => {
    expect(decodeHashTargetId('#section%20one')).toBe('section one');
    expect(decodeHashTargetId('#work%3Afeatured')).toBe('work:featured');
  });

  it('fails safely for empty and malformed fragments', () => {
    expect(decodeHashTargetId('')).toBeNull();
    expect(decodeHashTargetId('#')).toBeNull();
    expect(decodeHashTargetId('#%')).toBeNull();
  });
});

describe('ScrollManager', () => {
  const originalScrollTo = window.scrollTo;
  const originalRaf = window.requestAnimationFrame;
  const originalCancelRaf = window.cancelAnimationFrame;

  beforeEach(() => {
    window.scrollTo = vi.fn();
    window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = vi.fn();
    window.history.replaceState(null, '', '/classic');
  });

  afterEach(() => {
    window.scrollTo = originalScrollTo;
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCancelRaf;
    window.history.replaceState(null, '', '/');
  });

  it('does not focus #main-content on initial mount under StrictMode, and focuses it on route navigation', () => {
    const { hook, navigate } = memoryLocation({ path: '/classic' });
    render(
      createElement(
        StrictMode,
        null,
        createElement(Router, {
          hook,
          children: [
            createElement(ScrollManager, { key: 'scroll' }),
            createElement('a', { key: 'skip', className: 'skip-link', href: '#main-content' }, 'Skip'),
            createElement('main', { key: 'main', id: 'main-content', tabIndex: -1 }, 'Main'),
          ],
        }),
      ),
    );

    const main = document.getElementById('main-content');
    expect(main).not.toHaveFocus();
    expect(window.scrollTo).not.toHaveBeenCalled();

    act(() => {
      navigate('/work');
    });

    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    expect(main).toHaveFocus();
  });

  it('scrolls to and focuses non-natively focusable hash targets by adding tabIndex=-1', () => {
    const { hook, navigate } = memoryLocation({ path: '/classic' });
    render(
      createElement(Router, {
        hook,
        children: [
          createElement(ScrollManager, { key: 'scroll' }),
          createElement(
            'main',
            { key: 'main', id: 'main-content', tabIndex: -1 },
            createElement('section', { id: 'details' }, 'Details'),
            createElement('button', { id: 'cta', type: 'button' }, 'Action'),
          ),
        ],
      }),
    );

    const section = document.getElementById('details') as HTMLElement;
    const scrollIntoView = vi.fn();
    section.scrollIntoView = scrollIntoView;
    const focusSpy = vi.spyOn(section, 'focus');

    window.history.replaceState(null, '', '/about#details');
    act(() => {
      navigate('/about');
    });

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(section).toHaveAttribute('tabindex', '-1');
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(section).toHaveFocus();

    const button = document.getElementById('cta') as HTMLButtonElement;
    const buttonScrollIntoView = vi.fn();
    button.scrollIntoView = buttonScrollIntoView;
    window.history.replaceState(null, '', '/contact#cta');
    act(() => {
      navigate('/contact');
    });

    expect(buttonScrollIntoView).toHaveBeenCalledTimes(1);
    expect(button).not.toHaveAttribute('tabindex');
    expect(button).toHaveFocus();
  });
});

describe('AppErrorBoundary', () => {
  it('renders a focusable #main-content landmark on render failure', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const ThrowingChild = (): never => {
      throw new Error('boom');
    };

    try {
      render(
        createElement(
          AppErrorBoundary,
          null,
          createElement(ThrowingChild),
        ),
      );

      const main = screen.getByRole('main');
      expect(main).toHaveAttribute('id', 'main-content');
      expect(main).toHaveAttribute('tabindex', '-1');
      expect(main).toHaveClass('fatal-error', 'shell');
      main.focus();
      expect(main).toHaveFocus();
    } finally {
      consoleError.mockRestore();
    }
  });
});
