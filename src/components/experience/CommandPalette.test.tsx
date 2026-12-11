import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CommandPalette } from './CommandPalette';

const projects = [
  {
    slug: 'ic-mimarlik',
    title: 'İç Mimarlık',
    description: 'Antalya iç mekân araştırması',
    category: 'Mimari',
    tags: ['tasarım'],
  },
  {
    slug: 'mailcrush',
    title: 'MailCrush',
    description: 'E-posta özetleme ürünü',
    category: 'Product',
  },
] as const;

const navigationItems = [
  { id: 'home', label: 'Ana sayfa', href: '/', keywords: ['başlangıç'] },
  { id: 'about', label: 'Hakkımda', href: '/about', description: 'Profil ve deneyim' },
] as const;

describe('CommandPalette', () => {
  it('opens with Cmd/Ctrl+K, focuses the combobox, and normalizes Turkish search text', async () => {
    const user = userEvent.setup();
    render(<CommandPalette navigationItems={navigationItems} projects={projects} />);

    fireEvent.keyDown(document, { key: 'k', metaKey: true });

    expect(screen.getByRole('dialog', { name: 'Site içinde hızlı arama' })).toBeInTheDocument();
    const input = screen.getByRole('combobox', { name: 'Proje veya sayfa ara' });
    expect(input).toHaveFocus();

    await user.type(input, 'ic mimarlik');
    expect(screen.getByRole('option', { name: /İç Mimarlık/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /MailCrush/i })).not.toBeInTheDocument();
  });

  it('supports arrow-key selection and Enter navigation', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <CommandPalette
        navigationItems={[navigationItems[0]]}
        onNavigate={onNavigate}
        projects={[projects[1]]}
      />,
    );

    fireEvent.keyDown(document, { ctrlKey: true, key: 'k' });
    const input = screen.getByRole('combobox', { name: 'Proje veya sayfa ara' });
    await user.keyboard('{ArrowDown}{Enter}');

    expect(onNavigate).toHaveBeenCalledWith(
      '/projects/mailcrush',
      expect.objectContaining({ kind: 'project', label: 'MailCrush' }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(input).not.toBeInTheDocument();
  });

  it('traps focus while open, closes on Escape, and restores the previous focus', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <button type="button">Outside</button>
        <CommandPalette navigationItems={navigationItems} projects={projects} />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'Hızlı arama' });
    await user.click(trigger);
    const input = screen.getByRole('combobox', { name: 'Proje veya sayfa ara' });
    expect(input).toHaveFocus();

    screen.getByRole('button', { name: 'Outside' }).focus();
    expect(input).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('neutralizes unsafe CMS navigation URLs', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <CommandPalette
        navigationItems={[{ label: 'Unsafe', href: 'javascript:alert(1)' }]}
        onNavigate={onNavigate}
        projects={[]}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Hızlı arama' }));
    const result = screen.getByRole('option', { name: /Unsafe/i });
    expect(result).toHaveAttribute('href', '#');
    await user.click(result);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('closes without navigating when pressing Enter on the Close button', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <CommandPalette
        navigationItems={navigationItems}
        onNavigate={onNavigate}
        projects={projects}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Hızlı arama' }));
    const closeButton = screen.getByRole('button', { name: /Aramayı kapat/ });
    closeButton.focus();
    expect(closeButton).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(onNavigate).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('marks non-inert body siblings inert while open and preserves pre-existing inert state', async () => {
    const user = userEvent.setup();
    const preExistingInert = document.createElement('div');
    preExistingInert.setAttribute('inert', '');
    document.body.appendChild(preExistingInert);

    try {
      const { container } = render(
        <CommandPalette navigationItems={navigationItems} projects={projects} />,
      );

      expect(container).not.toHaveAttribute('inert');
      expect(preExistingInert).toHaveAttribute('inert');

      await user.click(screen.getByRole('button', { name: 'Hızlı arama' }));
      const backdrop = document.querySelector('.experience-command-palette-backdrop');
      expect(backdrop).not.toBeNull();
      expect(backdrop).not.toHaveAttribute('inert');
      expect(container).toHaveAttribute('inert');
      expect(preExistingInert).toHaveAttribute('inert');

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(container).not.toHaveAttribute('inert');
      expect(preExistingInert).toHaveAttribute('inert');
    } finally {
      preExistingInert.remove();
    }
  });

  it('scrolls the active option into view during arrow-key navigation', async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;

    try {
      render(<CommandPalette navigationItems={navigationItems} projects={projects} />);
      await user.click(screen.getByRole('button', { name: 'Hızlı arama' }));

      scrollIntoView.mockClear();
      await user.keyboard('{ArrowDown}');

      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
      const activeOption = document.querySelector('[data-result-index="1"]');
      expect(scrollIntoView.mock.instances.at(-1)).toBe(activeOption);
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('updates combobox aria-expanded, aria-controls, and persistent live status on empty results', async () => {
    const user = userEvent.setup();
    render(
      <CommandPalette
        labels={{ resultsCount: (count) => `${count} matching results` }}
        navigationItems={navigationItems}
        projects={projects}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Hızlı arama' }));
    const input = screen.getByRole('combobox', { name: 'Proje veya sayfa ara' });
    const listbox = screen.getByRole('listbox');
    const status = screen.getByRole('status');

    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toHaveTextContent('4 matching results');

    await user.type(input, 'zzznomatch');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-controls');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Eşleşen bir sonuç bulunamadı.');

    await user.clear(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
    expect(screen.getByRole('status')).toHaveTextContent('4 matching results');
  });

  it('keeps options out of the Tab order, uses presentation group titles, and names the trigger button', async () => {
    const user = userEvent.setup();
    render(<CommandPalette navigationItems={navigationItems} projects={projects} />);

    const trigger = screen.getByRole('button', { name: 'Hızlı arama' });
    expect(trigger).toHaveAttribute('aria-label', 'Hızlı arama');

    await user.click(trigger);
    const input = screen.getByRole('combobox', { name: 'Proje veya sayfa ara' });
    const closeButton = screen.getByRole('button', { name: /Aramayı kapat/ });
    const options = screen.getAllByRole('option');

    expect(options.length).toBeGreaterThan(0);
    options.forEach((option) => {
      expect(option).toHaveAttribute('tabindex', '-1');
    });

    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelectorAll('h2')).toHaveLength(0);
    const groupTitles = dialog.querySelectorAll('.experience-command-palette-group-title');
    expect(groupTitles).toHaveLength(2);
    groupTitles.forEach((title) => {
      expect(title).toHaveAttribute('role', 'presentation');
    });

    expect(input).toHaveFocus();
    await user.tab();
    expect(closeButton).toHaveFocus();
    await user.tab();
    expect(input).toHaveFocus();
    await user.tab({ shift: true });
    expect(closeButton).toHaveFocus();
  });

  it('includes visible Esc text at the start of the close button accessible name and closes on click', async () => {
    const user = userEvent.setup();
    render(
      <CommandPalette
        defaultOpen
        labels={{ close: 'Close search' }}
        navigationItems={navigationItems}
        projects={projects}
      />,
    );

    const closeButton = screen.getByRole('button', { name: /^Esc\b/i });
    expect(closeButton).not.toHaveAttribute('aria-label');
    expect(closeButton).toHaveAccessibleName('Esc — Close search');

    await user.click(closeButton);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
