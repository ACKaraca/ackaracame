import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesProvider } from '../../context/AppPreferences';
import { Reveal } from './Reveal';

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  readonly callback: IntersectionObserverCallback;
  readonly options?: IntersectionObserverInit;
  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    MockIntersectionObserver.instances.push(this);
  }

  trigger(isIntersecting: boolean) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

describe('Reveal', () => {
  const originalIO = globalThis.IntersectionObserver;

  beforeEach(() => {
    window.localStorage.clear();
    MockIntersectionObserver.instances = [];
    globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIO;
    window.localStorage.clear();
  });

  it('renders the requested HTML tag and passes --reveal-delay when delay > 0', () => {
    render(
      <AppPreferencesProvider>
        <Reveal as="section" className="custom-block" delay={0.12}>
          <span>Revealed content</span>
        </Reveal>
      </AppPreferencesProvider>,
    );

    const section = screen.getByText('Revealed content').parentElement as HTMLElement;
    expect(section.tagName).toBe('SECTION');
    expect(section).toHaveClass('reveal', 'reveal--hidden', 'custom-block');
    expect(section.style.getPropertyValue('--reveal-delay')).toBe('0.12s');
  });

  it('observes with -8% bottom rootMargin and reveals once on intersection', () => {
    render(
      <AppPreferencesProvider>
        <Reveal as="article">
          <span>Scroll target</span>
        </Reveal>
      </AppPreferencesProvider>,
    );

    const article = screen.getByText('Scroll target').parentElement as HTMLElement;
    expect(MockIntersectionObserver.instances).toHaveLength(1);
    const observer = MockIntersectionObserver.instances[0]!;
    expect(observer.options).toEqual({ rootMargin: '0px 0px -8% 0px' });
    expect(observer.observe).toHaveBeenCalledWith(article);
    expect(article).toHaveClass('reveal--hidden');

    act(() => {
      observer.trigger(false);
    });
    expect(article).toHaveClass('reveal--hidden');
    expect(observer.disconnect).not.toHaveBeenCalled();

    act(() => {
      observer.trigger(true);
    });
    expect(article).toHaveClass('reveal--visible');
    expect(article).not.toHaveClass('reveal--hidden');
    expect(observer.disconnect).toHaveBeenCalled();
    expect(MockIntersectionObserver.instances).toHaveLength(1);
  });

  it('renders immediately visible when motion is disabled', () => {
    window.localStorage.setItem('ack.motion', 'off');

    render(
      <AppPreferencesProvider>
        <Reveal as="header">
          <span>Static header</span>
        </Reveal>
      </AppPreferencesProvider>,
    );

    const header = screen.getByText('Static header').parentElement as HTMLElement;
    expect(header.tagName).toBe('HEADER');
    expect(header).toHaveClass('reveal', 'reveal--visible');
    expect(MockIntersectionObserver.instances).toHaveLength(0);
  });

  it('renders immediately visible when IntersectionObserver is unavailable', () => {
    // @ts-expect-error simulating environment without IntersectionObserver
    delete globalThis.IntersectionObserver;

    render(
      <AppPreferencesProvider>
        <Reveal as="li">
          <span>Fallback item</span>
        </Reveal>
      </AppPreferencesProvider>,
    );

    const li = screen.getByText('Fallback item').parentElement as HTMLElement;
    expect(li.tagName).toBe('LI');
    expect(li).toHaveClass('reveal', 'reveal--visible');
  });
});
