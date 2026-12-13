import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { SiteSettings } from '../domain/content';
import ContactPage from './ContactPage';

const mocks = vi.hoisted(() => ({
  availability: 'unavailable' as SiteSettings['availability'],
  submitInquiry: vi.fn(),
}));

vi.mock('../context/AppPreferences', () => ({
  useAppPreferences: () => ({ locale: 'tr' }),
}));

vi.mock('../context/Content', () => ({
  useContent: () => ({
    settings: {
      availability: mocks.availability,
      contactEmail: 'info@ackaraca.me',
    },
  }),
}));

vi.mock('../hooks/useDocumentMeta', () => ({ useDocumentMeta: vi.fn() }));
vi.mock('../lib/firebase/config', () => ({ publicInquiryConfigured: true }));
vi.mock('../lib/firebase/inquiries', () => ({
  submitInquiry: (...args: unknown[]) => mocks.submitInquiry(...args),
}));

describe('ContactPage availability fence', () => {
  beforeEach(() => {
    mocks.availability = 'unavailable';
  });

  it('does not render an inquiry form while unavailable and preserves support and legal email access', () => {
    const { container } = render(<ContactPage />);

    expect(container.querySelector('.contact-form-panel form')).toBeNull();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mesajı güvenli gönder' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Ad soyad')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /info@ackaraca\.me|Doğrudan e-posta/ })).not.toHaveLength(0);
    expect(screen.getAllByRole('status').map((item) => item.textContent).join(' ')).toMatch(/Ürün desteği.*yasal talep/i);
  });

  it('keeps the form available for limited availability', () => {
    mocks.availability = 'limited';
    render(<ContactPage />);

    expect(screen.getByLabelText('Ad soyad')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mesajı güvenli gönder' })).toBeEnabled();
    expect(screen.queryByText('Yeni görüşme formu şu anda kapalı.')).not.toBeInTheDocument();
  });
});

describe('ContactPage accessibility primitives', () => {
  beforeEach(() => {
    mocks.availability = 'open-to-inquiries';
    mocks.submitInquiry.mockReset();
    mocks.submitInquiry.mockResolvedValue(undefined);
  });

  it('exposes required semantics, visible asterisks, and a required-fields legend on all four required controls', () => {
    const { container } = render(<ContactPage />);

    expect(screen.getByText(/Zorunlu alanlar/)).toBeInTheDocument();

    const nameInput = screen.getByLabelText('Ad soyad');
    const emailInput = screen.getByLabelText('E-posta');
    const messageInput = screen.getByLabelText('Kısaca anlatın');
    const consentCheckbox = screen.getByLabelText('Mesajımın yanıtlanması amacıyla bilgilerimin işlenmesini kabul ediyorum.');

    for (const control of [nameInput, emailInput, messageInput, consentCheckbox]) {
      expect(control).toBeRequired();
      expect(control).toHaveAttribute('aria-required', 'true');
    }

    const labelAsterisks = container.querySelectorAll('label .form-field__required[aria-hidden="true"]');
    expect(labelAsterisks).toHaveLength(4);
    for (const marker of labelAsterisks) {
      expect(marker.textContent).toBe('*');
    }
  });

  it('renders and focuses FormErrorSummary on empty submit and jumps focus to invalid fields', async () => {
    const user = userEvent.setup();
    const { container } = render(<ContactPage />);

    await user.click(screen.getByRole('button', { name: 'Mesajı güvenli gönder' }));

    const summary = await screen.findByRole('alert');
    expect(summary).toHaveAttribute('tabindex', '-1');
    expect(summary).toHaveTextContent('4 alan düzeltilmeli');
    await waitFor(() => expect(summary).toHaveFocus());

    // Inline field errors must not duplicate role="alert"
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(container.querySelector('#contact-name-error')).not.toHaveAttribute('role');

    // Verify aria-invalid and aria-describedby composition
    expect(screen.getByLabelText('Ad soyad')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('E-posta')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Kısaca anlatın')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Kısaca anlatın')).toHaveAttribute('aria-describedby', 'contact-message-count contact-message-error');
    expect(screen.getByLabelText('Mesajımın yanıtlanması amacıyla bilgilerimin işlenmesini kabul ediyorum.')).toHaveAttribute('aria-invalid', 'true');

    const links = [
      { label: /Ad soyad:/, targetId: 'contact-name' },
      { label: /E-posta:/, targetId: 'contact-email' },
      { label: /Kısaca anlatın:/, targetId: 'contact-message' },
      { label: /Gizlilik onayı:/, targetId: 'contact-consent' },
    ];

    for (const item of links) {
      const link = screen.getByRole('link', { name: item.label });
      expect(link).toHaveAttribute('href', `#${item.targetId}`);
      await user.click(link);
      expect(document.getElementById(item.targetId)).toHaveFocus();
    }
  });

  it('moves focus to the success heading on valid submit and restores focus to the form on reset', async () => {
    const user = userEvent.setup();
    render(<ContactPage />);

    await user.type(screen.getByLabelText('Ad soyad'), 'Deniz Yılmaz');
    await user.type(screen.getByLabelText('E-posta'), 'deniz@example.com');
    await user.type(
      screen.getByLabelText('Kısaca anlatın'),
      'Yeni bir dijital ürün mimarisi ve tasarım sistemi için görüşmek istiyorum.',
    );
    await user.click(screen.getByLabelText('Mesajımın yanıtlanması amacıyla bilgilerimin işlenmesini kabul ediyorum.'));
    await user.click(screen.getByRole('button', { name: 'Mesajı güvenli gönder' }));

    const successHeading = await screen.findByRole('heading', { name: 'Mesaj ulaştı.' });
    expect(successHeading).toHaveAttribute('tabindex', '-1');
    await waitFor(() => expect(successHeading).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Yeni mesaj gönder' }));
    const restoredNameInput = await screen.findByLabelText('Ad soyad');
    await waitFor(() => expect(restoredNameInput).toHaveFocus());
  });

  it('announces direct email copy via a persistent polite live status region', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const { container } = render(<ContactPage />);

    const statusRegion = container.querySelector('.contact-copy-status');
    expect(statusRegion).toBeInTheDocument();
    expect(statusRegion).toHaveAttribute('role', 'status');
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(statusRegion).toHaveAttribute('aria-atomic', 'true');
    expect(statusRegion).toHaveTextContent('');

    const copyButton = screen.getByRole('button', { name: 'Kopyala' });
    await user.click(copyButton);

    expect(writeText).toHaveBeenCalledWith('info@ackaraca.me');
    await waitFor(() => expect(statusRegion).toHaveTextContent('Kopyalandı'));
    expect(screen.getByRole('button', { name: 'Kopyala' })).toBeInTheDocument();
  });
});
