import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { NARROW_VIEWPORT_MAX_WIDTH, setViewMode, useViewMode } from './viewMode';

const setViewportWidth = (width: number) => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes(`${NARROW_VIEWPORT_MAX_WIDTH}px`) && width <= NARROW_VIEWPORT_MAX_WIDTH,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
};

describe('useViewMode', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    setViewportWidth(1280);
  });

  it('defaults to corridor on viewports wider than 480px', () => {
    setViewportWidth(1280);
    const { result } = renderHook(() => useViewMode());
    expect(result.current).toBe('corridor');
  });

  it('defaults to classic on viewports 480px or narrower when no override is set', () => {
    setViewportWidth(320);
    const { result } = renderHook(() => useViewMode());
    expect(result.current).toBe('classic');
  });

  it('switches to corridor on narrow viewports when explicitly opted in', () => {
    setViewportWidth(320);
    const { result } = renderHook(() => useViewMode());
    expect(result.current).toBe('classic');

    act(() => {
      setViewMode('corridor');
    });

    expect(result.current).toBe('corridor');
    expect(window.sessionStorage.getItem('ack.view')).toBe('corridor');
  });

  it('keeps the SSR server snapshot deterministic as classic', () => {
    const Probe = () => {
      const mode = useViewMode();
      return <span data-mode={mode}>{mode}</span>;
    };
    const html = renderToString(<Probe />);
    expect(html).toContain('data-mode="classic"');
  });
});
