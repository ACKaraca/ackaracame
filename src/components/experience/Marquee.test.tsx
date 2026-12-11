import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppPreferencesProvider, type Locale } from '../../context/AppPreferences';
import { Marquee } from './Marquee';

const ITEMS = ['ArchBuilder', 'PeakActivity', 'TypeScript'] as const;

const renderMarquee = (locale: Locale = 'tr') =>
  render(
    <AppPreferencesProvider routeLocale={locale}>
      <Marquee items={ITEMS} />
    </AppPreferencesProvider>,
  );

describe('Marquee', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('exposes a single semantic list to assistive technology and hides the cloned track', () => {
    const { container } = renderMarquee('en');

    const region = screen.getByRole('region', { name: 'Featured projects and technologies' });
    expect(region).not.toHaveAttribute('role', 'presentation');

    const lists = within(region).getAllByRole('list');
    expect(lists).toHaveLength(1);

    const listItems = within(lists[0]!).getAllByRole('listitem');
    expect(listItems.map((item) => item.textContent)).toEqual([...ITEMS]);

    const clone = container.querySelector('.marquee__item--clone');
    expect(clone).toBeInTheDocument();
    expect(clone).toHaveAttribute('aria-hidden', 'true');
  });

  it('toggles pause and play state via click and keyboard in Turkish', async () => {
    const user = userEvent.setup();
    renderMarquee('tr');

    const region = screen.getByRole('region', { name: 'Öne çıkan projeler ve teknolojiler' });
    const button = screen.getByRole('button', { name: 'Kayan bandı duraklat' });

    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveTextContent('Duraklat');
    expect(region).not.toHaveAttribute('data-paused');

    await user.click(button);

    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAccessibleName('Kayan bandı oynat');
    expect(button).toHaveTextContent('Oynat');
    expect(region).toHaveAttribute('data-paused', 'true');

    button.focus();
    await user.keyboard('{Enter}');

    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAccessibleName('Kayan bandı duraklat');
    expect(button).toHaveTextContent('Duraklat');
    expect(region).not.toHaveAttribute('data-paused');
  });

  it('localizes the toggle control in English and toggles with Space', async () => {
    const user = userEvent.setup();
    renderMarquee('en');

    const button = screen.getByRole('button', { name: 'Pause scrolling marquee' });
    expect(button).toHaveTextContent('Pause');
    expect(button).toHaveAttribute('aria-pressed', 'false');

    button.focus();
    await user.keyboard(' ');

    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAccessibleName('Play scrolling marquee');
    expect(button).toHaveTextContent('Play');
  });

  it('renders a single non-duplicated row without a pause control when motion is disabled', () => {
    window.localStorage.setItem('ack.motion', 'off');
    const { container } = renderMarquee('en');

    const region = screen.getByRole('region', { name: 'Featured projects and technologies' });
    expect(region).toHaveAttribute('data-reduced-motion', 'true');
    expect(container.querySelector('.marquee__item--clone')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    const listItems = within(region).getAllByRole('listitem');
    expect(listItems.map((item) => item.textContent)).toEqual([...ITEMS]);
  });
});
