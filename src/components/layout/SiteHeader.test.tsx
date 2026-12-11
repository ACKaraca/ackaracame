import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { AppPreferencesProvider } from '../../context/AppPreferences';
import { journalEntries, portfolioProjects, siteSettings } from '../../data/portfolio';
import { SiteHeader } from './SiteHeader';

const renderEnglishHeader = (initialPath = '/en/work') => {
  const { hook } = memoryLocation({ path: initialPath });
  return render(
    <Router hook={hook}>
      <Router base="/en">
        <AppPreferencesProvider routeLocale="en">
          <a className="skip-link" href="#main-content">Skip to content</a>
          <SiteHeader settings={siteSettings} projects={portfolioProjects} journal={journalEntries} />
          <main id="main-content" tabIndex={-1}>Content</main>
          <footer className="site-footer">Footer</footer>
        </AppPreferencesProvider>
      </Router>
    </Router>,
  );
};

describe('SiteHeader locale-aware navigation', () => {
  it('keeps navigation destinations inside /en', async () => {
    renderEnglishHeader();

    expect(screen.getByRole('link', { name: 'Work' })).toHaveAttribute('href', '/en/work');
  });

  it('restores focus to the actual mobile-menu button after Escape', async () => {
    const user = userEvent.setup();
    renderEnglishHeader();
    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    await user.click(menuButton);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menuButton).toHaveFocus();
  });

  it('renders the 3D view link inside #mobile-navigation and includes it in the focus trap', async () => {
    const user = userEvent.setup();
    renderEnglishHeader();
    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    await user.click(menuButton);

    const dialog = screen.getByRole('dialog', { name: 'Mobile navigation' });
    const links = within(dialog).getAllByRole('link');
    expect(links).toHaveLength(6);

    const corridorLink = within(dialog).getByRole('link', { name: /3D view/i });
    expect(corridorLink).toHaveAttribute('href', '/en/');

    // Shift+Tab from the menu button wraps to the last focusable item (the 3D view link).
    menuButton.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(corridorLink).toHaveFocus();

    // Tab from the 3D view link wraps back to the menu button.
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(menuButton).toHaveFocus();
  });

  it('applies inert to .skip-link, non-dialog header siblings, #main-content, and .site-footer while open', async () => {
    const user = userEvent.setup();
    const { container } = renderEnglishHeader();

    const mobileNav = container.querySelector('#mobile-navigation');
    expect(mobileNav).toHaveAttribute('hidden');

    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    await user.click(menuButton);

    expect(mobileNav).not.toHaveAttribute('hidden');

    const isolatedElements = [
      container.querySelector('.skip-link'),
      container.querySelector('.brand'),
      container.querySelector('.site-header__nav'),
      container.querySelector('.site-header__corridor'),
      container.querySelector('.site-header__theme'),
      ...Array.from(container.querySelectorAll('.locale-button')),
      container.querySelector('#main-content'),
      container.querySelector('.site-footer'),
    ];

    for (const element of isolatedElements) {
      expect(element).not.toBeNull();
      expect(element).toHaveAttribute('inert');
    }
    expect(menuButton).not.toHaveAttribute('inert');

    fireEvent.keyDown(document, { key: 'Escape' });

    for (const element of isolatedElements) {
      expect(element).not.toHaveAttribute('inert');
    }
    expect(mobileNav).toHaveAttribute('hidden');
  });

  it('skips restoring focus to the menu button when closed via a navigation link, but restores focus on toggle dismissal', async () => {
    const user = userEvent.setup();
    renderEnglishHeader('/en/work');

    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    await user.click(menuButton);

    const focusSpy = vi.spyOn(menuButton, 'focus');
    const dialog = screen.getByRole('dialog', { name: 'Mobile navigation' });
    await user.click(within(dialog).getByRole('link', { name: /Profile/i }));

    expect(focusSpy).not.toHaveBeenCalled();

    // Opening again and closing via the toggle button restores focus to menuButton.
    await user.click(menuButton);
    focusSpy.mockClear();
    await user.click(menuButton);
    expect(focusSpy).toHaveBeenCalled();
    expect(menuButton).toHaveFocus();
  });

  it('sets aria-current="page" on active desktop and mobile links and omits it on inactive links', async () => {
    const user = userEvent.setup();
    renderEnglishHeader('/en/work/sample-project');

    const desktopNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    expect(within(desktopNav).getByRole('link', { name: 'Work' })).toHaveAttribute('aria-current', 'page');
    expect(within(desktopNav).getByRole('link', { name: 'Profile' })).not.toHaveAttribute('aria-current');
    expect(within(desktopNav).getByRole('link', { name: 'Contact' })).not.toHaveAttribute('aria-current');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const dialog = screen.getByRole('dialog', { name: 'Mobile navigation' });
    expect(within(dialog).getByRole('link', { name: /Work/i })).toHaveAttribute('aria-current', 'page');
    expect(within(dialog).getByRole('link', { name: /Profile/i })).not.toHaveAttribute('aria-current');
    expect(within(dialog).getByRole('link', { name: /3D view/i })).not.toHaveAttribute('aria-current');
  });

  it('sets lang="tr" on the locale toggle for English routes and lang="en" for Turkish routes', () => {
    const { unmount } = renderEnglishHeader();
    const toTurkish = screen.getByRole('button', { name: /Türkçeye geç/ });
    expect(toTurkish).toHaveAttribute('lang', 'tr');
    expect(toTurkish).toHaveClass('locale-button');
    unmount();

    render(
      <Router>
        <AppPreferencesProvider routeLocale="tr">
          <SiteHeader settings={siteSettings} projects={portfolioProjects} journal={journalEntries} />
        </AppPreferencesProvider>
      </Router>,
    );
    const toEnglish = screen.getByRole('button', { name: /Switch to English/ });
    expect(toEnglish).toHaveAttribute('lang', 'en');
    expect(toEnglish).toHaveClass('locale-button');
  });

  it('exposes visible EN/TR label at the start of the locale toggle accessible name without aria-label override', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <Router>
        <AppPreferencesProvider>
          <SiteHeader settings={siteSettings} projects={portfolioProjects} journal={journalEntries} />
        </AppPreferencesProvider>
      </Router>,
    );

    const trToEnButton = screen.getByRole('button', { name: /^EN\b/i });
    expect(trToEnButton).not.toHaveAttribute('aria-label');
    expect(trToEnButton).toHaveAccessibleName('EN — Switch to English');

    await user.click(trToEnButton);

    const enToTrButton = screen.getByRole('button', { name: /^TR\b/i });
    expect(enToTrButton).not.toHaveAttribute('aria-label');
    expect(enToTrButton).toHaveAccessibleName('TR — Türkçeye geç');

    unmount();
    renderEnglishHeader();
    const routedEnButton = screen.getByRole('button', { name: /^TR\b/i });
    expect(routedEnButton).not.toHaveAttribute('aria-label');
    expect(routedEnButton).toHaveAccessibleName('TR — Türkçeye geç');
  });
});
