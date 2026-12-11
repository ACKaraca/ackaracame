import { render, screen } from '@testing-library/react';
import { AppPreferencesProvider } from '../../context/AppPreferences';
import { Reveal } from './Reveal';

describe('Reveal', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders content immediately visible at opacity 1 when motion is disabled via AppPreferences', () => {
    window.localStorage.setItem('ack.motion', 'off');

    const { container } = render(
      <AppPreferencesProvider>
        <Reveal as="section" className="test-reveal">
          <h2>Visible immediately</h2>
        </Reveal>
      </AppPreferencesProvider>,
    );

    const section = container.querySelector('section.test-reveal');
    expect(section).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Visible immediately' })).toBeVisible();
    expect(section).not.toHaveStyle({ opacity: '0' });
  });

  it('renders content immediately visible when prefers-reduced-motion is enabled', () => {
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
      const { container } = render(
        <AppPreferencesProvider>
          <Reveal className="test-reveal-os">
            <p>OS reduced motion</p>
          </Reveal>
        </AppPreferencesProvider>,
      );

      const wrapper = container.querySelector('.test-reveal-os');
      expect(wrapper).toBeInTheDocument();
      expect(wrapper).not.toHaveStyle({ opacity: '0' });
    } finally {
      matchMediaSpy.mockRestore();
    }
  });
});
