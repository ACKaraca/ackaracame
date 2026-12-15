import { render, screen } from '@testing-library/react';
import { Router } from 'wouter';
import { AppPreferencesProvider } from '../context/AppPreferences';
import { dateKey, type PublicLearning } from '../domain/learning';
import LearningPage from './LearningPage';

const today = dateKey();
const projection: PublicLearning = {
  units: [{ id: 'c1-u01', done: true }, { id: 'c1-u02', done: false }],
  days: [{ date: today, minutes: 95 }],
  writings: [{
    id: 'k1',
    unitId: 'c1-u01',
    prompt: 'Schreiben Sie vier Sätze über sich.',
    transcript: 'Ich komme aus die Türkei.',
    corrections: [{ wrong: 'aus die Türkei', correct: 'aus der Türkei', category: 'edat', note: '"aus" Dativ ister.' }],
    createdAt: '2026-12-08T10:00:00.000Z',
  }],
  chats: [{ date: '2026-12-10', minutes: 7, note: 'Kafede sipariş verme çalışıldı.' }],
};

vi.mock('../lib/learning/backend', () => ({
  LOCAL_DEV: false,
  loadPublicLearning: vi.fn(async () => projection),
}));

describe('LearningPage', () => {
  it('shows visitors the countdown, unit progress, streak and published writing, and no owner tools', async () => {
    render(
      <Router>
        <AppPreferencesProvider routeLocale="tr"><LearningPage /></AppPreferencesProvider>
      </Router>,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Dil belgesine \d+ gün\.$/);
    expect(await screen.findByRole('img', { name: 'Cilt 1: 1/18' })).toBeInTheDocument();
    expect(screen.getByText('1 gün üst üste')).toBeInTheDocument();
    expect(screen.getByText('1 sa 35 dk toplam')).toBeInTheDocument();
    expect(screen.getByText('Ich komme aus die Türkei.')).toBeInTheDocument();
    expect(screen.getByText('aus der Türkei')).toBeInTheDocument();
    expect(screen.getByText('Kafede sipariş verme çalışıldı.').closest('li')).toHaveTextContent('10 Aralık, 7 dk');
    expect(screen.getByText('1/84')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sahip girişi' })).toBeInTheDocument();
    expect(screen.queryByText('Çalışmayı başlat')).not.toBeInTheDocument();
    expect(screen.queryByText('Hata defteri')).not.toBeInTheDocument();
    expect(screen.queryByText('Sohbeti başlat')).not.toBeInTheDocument();
  });
});
