import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesProvider } from '../context/AppPreferences';
import { CountUp } from './ClassicHomePage';

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  readonly callback: IntersectionObserverCallback;
  readonly options?: IntersectionObserverInit;
  readonly observe = vi.fn();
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

describe('CountUp', () => {
  const originalIO = globalThis.IntersectionObserver;
  const originalRAF = window.requestAnimationFrame;
  const originalCancelRAF = window.cancelAnimationFrame;

  beforeEach(() => {
    window.localStorage.clear();
    MockIntersectionObserver.instances = [];
    globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIO;
    window.requestAnimationFrame = originalRAF;
    window.cancelAnimationFrame = originalCancelRAF;
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('animates from 0 to target value over 1500ms once scrolled into view', () => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let nextId = 1;
    let now = 1000;

    vi.spyOn(performance, 'now').mockImplementation(() => now);
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    });
    window.cancelAnimationFrame = vi.fn((id: number) => {
      callbacks.delete(id);
    });

    const { unmount } = render(
      <AppPreferencesProvider>
        <CountUp value={100} />
      </AppPreferencesProvider>,
    );

    expect(screen.getByText('0')).toBeInTheDocument();
    expect(MockIntersectionObserver.instances).toHaveLength(1);
    const observer = MockIntersectionObserver.instances[0]!;
    expect(observer.options).toEqual({ rootMargin: '0px 0px -10% 0px' });

    act(() => {
      observer.trigger(true);
    });
    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(callbacks.size).toBe(1);

    // Mid-animation at 300ms: cubic-bezier(0.22, 1, 0.36, 1) eases out rapidly
    act(() => {
      now = 1300;
      const [id, cb] = [...callbacks.entries()][0]!;
      callbacks.delete(id);
      cb(now);
    });
    const midValue = Number(screen.getByRole('strong').textContent);
    expect(midValue).toBeGreaterThan(20);
    expect(midValue).toBeLessThan(100);

    // Complete at >= 1500ms
    act(() => {
      now = 2600;
      const [id, cb] = [...callbacks.entries()][0]!;
      callbacks.delete(id);
      cb(now);
    });
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(callbacks.size).toBe(0);

    unmount();
  });

  it('cancels pending animation frames on unmount', () => {
    const cancelSpy = vi.fn();
    window.requestAnimationFrame = vi.fn(() => 42);
    window.cancelAnimationFrame = cancelSpy;

    const { unmount } = render(
      <AppPreferencesProvider>
        <CountUp value={50} />
      </AppPreferencesProvider>,
    );

    act(() => {
      MockIntersectionObserver.instances[0]!.trigger(true);
    });
    unmount();
    expect(cancelSpy).toHaveBeenCalledWith(42);
  });

  it('renders final value immediately when motion is disabled', () => {
    window.localStorage.setItem('ack.motion', 'off');

    render(
      <AppPreferencesProvider>
        <CountUp value={42} />
      </AppPreferencesProvider>,
    );

    expect(screen.getByText('42')).toBeInTheDocument();
    expect(MockIntersectionObserver.instances).toHaveLength(0);
  });

  it('renders final value immediately when IntersectionObserver is unavailable', () => {
    // @ts-expect-error simulating environment without IntersectionObserver
    delete globalThis.IntersectionObserver;

    render(
      <AppPreferencesProvider>
        <CountUp value={19} />
      </AppPreferencesProvider>,
    );

    expect(screen.getByText('19')).toBeInTheDocument();
  });
});
