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
  beforeEach(() => {
    window.sessionStorage.clear();
  });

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

  it('exposes the five navigation links, theme toggle, and 3D view link inside the mobile drawer', async () => {
    const user = userEvent.setup();
    renderEnglishHeader();
    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    await user.click(menuButton);

    const dialog = screen.getByRole('dialog', { name: 'Mobile navigation' });
    const navLinks = within(dialog).getAllByRole('link');
    // 5 primary links + 1 3D view link
    expect(navLinks).toHaveLength(6);
    expect(within(dialog).getByRole('button', { name: 'Toggle colour theme' })).toBeInTheDocument();

    const corridorLink = within(dialog).getByRole('link', { name: '3D view' });
    expect(corridorLink).toHaveAttribute('href', '/en/');
    await user.click(corridorLink);
    expect(window.sessionStorage.getItem('ack.view')).toBe('corridor');
  });
});
