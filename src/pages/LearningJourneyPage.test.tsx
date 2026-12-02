import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Router } from 'wouter';
import { AppPreferencesProvider } from '../context/AppPreferences';
import LearningJourneyPage from './LearningJourneyPage';

describe('LearningJourneyPage', () => {
  it('renders the German A1-C1 hub in read-only visitor mode without edit controls', async () => {
    const user = userEvent.setup();

    render(
      <Router>
        <AppPreferencesProvider routeLocale="tr">
          <LearningJourneyPage slug="almanca-yolculugu" />
        </AppPreferencesProvider>
      </Router>,
    );

    expect(screen.getByRole('heading', { name: /Almanca Yolculuğu/i })).toBeInTheDocument();
    expect(screen.getByText(/Saltokunur Ziyaretçi Görünümü/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yeni Kart/i })).not.toBeInTheDocument();

    // Switch to Kanban & Roadmap tab
    await user.click(screen.getByRole('button', { name: /Kanban & Yol Haritası/i }));
    expect(screen.getByText(/Alfabe, Özel Sesler & Kendini Tanıtma/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yeni Kart/i })).not.toBeInTheDocument();

    // Switch to Vault tab and verify no private docs or owner import controls leak
    await user.click(screen.getByRole('button', { name: /Döküman & Konuşmalar/i }));
    expect(screen.getByText(/Henüz ziyaretçilere açık paylaşılmış bir döküman bulunmuyor/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Notu İçe Aktar/i })).not.toBeInTheDocument();
  });

  it('allows switching AI provider, model, and toggling A/B comparison mode in the Trainer Kit', async () => {
    const user = userEvent.setup();

    render(
      <Router>
        <AppPreferencesProvider routeLocale="tr">
          <LearningJourneyPage slug="almanca-yolculugu" />
        </AppPreferencesProvider>
      </Router>,
    );

    await user.click(screen.getByRole('button', { name: /Multimodal AI Kiti/i }));

    const providerA = screen.getByLabelText('Model A sağlayıcı');
    const modelA = screen.getByLabelText('Model A seçimi');
    expect(providerA).toHaveValue('gemini');
    expect(modelA).toHaveValue('gemini-4-neon');

    await user.selectOptions(providerA, 'claude');
    expect(screen.getByLabelText('Model A seçimi')).toHaveValue('claude-sonnet-5-5');

    await user.click(screen.getByRole('button', { name: /A\/B Karşılaştır/i }));
    expect(screen.getByLabelText('Model B sağlayıcı')).toHaveValue('gemini');
    expect(screen.getByLabelText('Model B seçimi')).toHaveValue('gemini-4-neon');
  });
});
