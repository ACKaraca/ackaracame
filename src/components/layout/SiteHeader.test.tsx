import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Router } from 'wouter';
import { AppPreferencesProvider } from '../../context/AppPreferences';
import { journalEntries, portfolioProjects, siteSettings } from '../../data/portfolio';
import { SiteHeader } from './SiteHeader';

const renderEnglishHeader = () => render(
  <Router base="/en">
    <AppPreferencesProvider routeLocale="en">
      <SiteHeader settings={siteSettings} projects={portfolioProjects} journal={journalEntries} />
    </AppPreferencesProvider>
  </Router>,
);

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

  it('sets lang="tr" on the locale toggle for English routes and lang="en" for Turkish routes', () => {
    const { unmount } = renderEnglishHeader();
    const toTurkish = screen.getByRole('button', { name: 'Türkçeye geç' });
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
    const toEnglish = screen.getByRole('button', { name: 'Switch to English' });
    expect(toEnglish).toHaveAttribute('lang', 'en');
    expect(toEnglish).toHaveClass('locale-button');
  });
});
