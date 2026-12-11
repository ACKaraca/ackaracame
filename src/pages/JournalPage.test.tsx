import { render, screen } from '@testing-library/react';
import { Router } from 'wouter';
import { AppPreferencesProvider } from '../context/AppPreferences';
import { ContentProvider } from '../context/Content';
import { journalEntries, labEntries } from '../data/portfolio';
import { uiCopy } from '../lib/uiCopy';
import JournalEntryPage from './JournalEntryPage';
import JournalPage from './JournalPage';

describe('JournalPage', () => {
  it('exposes every published journal-family entry at its canonical route', () => {
    render(
      <Router>
        <AppPreferencesProvider routeLocale="tr">
          <ContentProvider><JournalPage /></ContentProvider>
        </AppPreferencesProvider>
      </Router>,
    );

    const published = journalEntries.find((entry) => entry.status === 'published');
    expect(published).toBeDefined();
    expect(screen.getByRole('link', { name: new RegExp(published?.title.tr ?? '') })).toHaveAttribute(
      'href',
      `/journal/${published?.slug}`,
    );
  });

  it('renders localized archive eyebrows on Turkish and English routes', () => {
    const { unmount } = render(
      <Router>
        <AppPreferencesProvider routeLocale="tr">
          <ContentProvider><JournalPage /></ContentProvider>
        </AppPreferencesProvider>
      </Router>,
    );

    expect(screen.getByText('01 / Arşiv')).toBeInTheDocument();
    expect(screen.queryByText('01 / Archive')).not.toBeInTheDocument();
    unmount();

    render(
      <Router base="/en">
        <AppPreferencesProvider routeLocale="en">
          <ContentProvider><JournalPage /></ContentProvider>
        </AppPreferencesProvider>
      </Router>,
    );

    expect(screen.getByText('01 / Archive')).toBeInTheDocument();
    expect(screen.queryByText('01 / Arşiv')).not.toBeInTheDocument();
  });

  it('renders localized entry type labels in JournalEntryPage for Turkish and English routes', () => {
    const labEntry = labEntries.find((entry) => entry.status === 'published');
    expect(labEntry).toBeDefined();
    const path = `/lab/${labEntry!.slug}`;
    window.history.pushState({}, '', path);

    const { unmount } = render(
      <Router>
        <AppPreferencesProvider routeLocale="tr">
          <ContentProvider><JournalEntryPage base="lab" /></ContentProvider>
        </AppPreferencesProvider>
      </Router>,
    );

    expect(screen.getByText(new RegExp(`^Lab notu / ${labEntry!.publishedAt?.slice(0, 10) ?? ''}`))).toBeInTheDocument();
    expect(screen.queryByText(/^Lab note \//)).not.toBeInTheDocument();
    unmount();

    const second = render(
      <Router>
        <AppPreferencesProvider routeLocale="en">
          <ContentProvider><JournalEntryPage base="lab" /></ContentProvider>
        </AppPreferencesProvider>
      </Router>,
    );

    expect(screen.getByText(new RegExp(`^Lab note / ${labEntry!.publishedAt?.slice(0, 10) ?? ''}`))).toBeInTheDocument();
    expect(screen.queryByText(/^Lab notu \//)).not.toBeInTheDocument();

    expect(uiCopy.tr.journal.entryTypes['release-note']).toBe('Sürüm notu');
    expect(uiCopy.en.journal.entryTypes['release-note']).toBe('Release note');
    second.unmount();
    window.history.pushState({}, '', '/');
  });
});
