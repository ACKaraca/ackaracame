import { render, screen } from '@testing-library/react';
import { AppErrorBoundary, LoadingSurface } from './App';
import { AppPreferencesProvider } from './context/AppPreferences';

const BrokenRoute = (): never => {
  throw new Error('Synthetic render failure');
};

describe('AppErrorBoundary', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    document.documentElement.lang = 'tr';
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('renders Turkish recovery copy without mixed English when document lang is tr', () => {
    document.documentElement.lang = 'tr';

    render(
      <AppErrorBoundary>
        <BrokenRoute />
      </AppErrorBoundary>,
    );

    expect(screen.getByText('Yüzey kurtarma')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bu yüzey yüklenemedi.' })).toBeInTheDocument();
    expect(screen.getByText('Sayfayı güvenli biçimde yeniden yükleyerek devam edebilirsiniz.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yeniden yükle' })).toBeInTheDocument();
    expect(screen.queryByText('Render recovery')).not.toBeInTheDocument();
  });

  it('renders English recovery copy when document lang is en', () => {
    document.documentElement.lang = 'en';

    render(
      <AppErrorBoundary>
        <BrokenRoute />
      </AppErrorBoundary>,
    );

    expect(screen.getByText('Render recovery')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'This surface could not load.' })).toBeInTheDocument();
    expect(screen.getByText('Reload the page safely to continue.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
    expect(screen.queryByText('Bu yüzey yüklenemedi.')).not.toBeInTheDocument();
  });
});

describe('LoadingSurface', () => {
  it('renders Turkish loading status on Turkish routes', () => {
    render(
      <AppPreferencesProvider routeLocale="tr">
        <LoadingSurface />
      </AppPreferencesProvider>,
    );

    expect(screen.getByText('Yükleniyor')).toBeInTheDocument();
  });

  it('renders English loading status on English routes', () => {
    render(
      <AppPreferencesProvider routeLocale="en">
        <LoadingSurface />
      </AppPreferencesProvider>,
    );

    expect(screen.getByText('Loading')).toBeInTheDocument();
  });
});
