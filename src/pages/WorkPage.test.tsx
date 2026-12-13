import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { Router } from 'wouter';
import { AppPreferencesProvider } from '../context/AppPreferences';
import { ContentProvider } from '../context/Content';
import { portfolioProjects } from '../data/portfolio';
import WorkPage from './WorkPage';

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeAll(() => {
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

function renderWorkPage(locale: 'tr' | 'en' = 'tr') {
  return render(
    <Router>
      <AppPreferencesProvider routeLocale={locale}>
        <ContentProvider>
          <WorkPage />
        </ContentProvider>
      </AppPreferencesProvider>
    </Router>,
  );
}

describe('WorkPage live status announcements', () => {
  it('renders a single atomic polite status region with the full result count phrase', () => {
    renderWorkPage('en');

    const statusRegion = screen.getByRole('status');
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(statusRegion).toHaveAttribute('aria-atomic', 'true');
    expect(statusRegion).toHaveTextContent(`${portfolioProjects.length} results`);
  });

  it('updates the persistent live status region when filtering and announces zero-result empty state', async () => {
    const user = userEvent.setup();
    renderWorkPage('tr');

    const statusRegion = screen.getByRole('status');
    expect(statusRegion).toHaveTextContent(`${portfolioProjects.length} sonuç`);

    const searchInput = screen.getByRole('searchbox', { name: 'Projelerde ara' });
    await user.type(searchInput, 'zzznonexistentprojectquery');

    expect(statusRegion).toHaveTextContent('0 sonuç — Bu filtrelerle eşleşen bir çalışma yok.');
    expect(screen.getByRole('button', { name: 'Filtreleri temizle' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filtreleri temizle' }));
    expect(statusRegion).toHaveTextContent(`${portfolioProjects.length} sonuç`);
    expect(statusRegion).not.toHaveTextContent('Bu filtrelerle eşleşen bir çalışma yok.');
  });
});
