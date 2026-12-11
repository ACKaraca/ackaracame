import { render, screen } from '@testing-library/react';
import { AppPreferencesProvider } from '../context/AppPreferences';
import { CountUp } from './ClassicHomePage';

describe('CountUp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the final numeric value immediately when motion is disabled via AppPreferences', () => {
    window.localStorage.setItem('ack.motion', 'off');

    render(
      <AppPreferencesProvider>
        <CountUp value={11} />
        <CountUp value={2} />
        <CountUp value={48} />
      </AppPreferencesProvider>,
    );

    expect(screen.getByText('11')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('48')).toBeInTheDocument();
  });

  it('renders the final numeric value immediately when OS prefers-reduced-motion is enabled', () => {
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      render(
        <AppPreferencesProvider>
          <CountUp value={48} />
        </AppPreferencesProvider>,
      );

      expect(screen.getByText('48')).toBeInTheDocument();
    } finally {
      matchMediaSpy.mockRestore();
    }
  });
});
