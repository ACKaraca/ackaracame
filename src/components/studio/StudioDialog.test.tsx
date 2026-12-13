import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { StudioDialog } from './StudioDialog';

const StudioDialogHarness = () => {
  const [open, setOpen] = useState(false);

  return (
    <div className="studio-shell">
      <aside id="studio-navigation" data-testid="studio-sidebar">
        <button type="button">Sidebar Action</button>
      </aside>
      <div className="studio-workspace">
        <main id="studio-main">
          <div data-testid="inbox-content">
            <button type="button" onClick={() => setOpen(true)}>Open Dialog</button>
          </div>
          <StudioDialog
            open={open}
            title="Confirm Action"
            description="Review the item before continuing."
            onClose={() => setOpen(false)}
            closeLabel="Close dialog"
            actions={<button type="button">Confirm</button>}
          />
        </main>
      </div>
    </div>
  );
};

const DialogHarness = ({ onClose }: { onClose?: () => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Diyaloğu aç
      </button>
      <StudioDialog
        open={open}
        title="Onay penceresi"
        description="İşlemi onaylamak istiyor musunuz?"
        onClose={() => {
          onClose?.();
          setOpen(false);
        }}
        actions={
          <button type="button" onClick={() => setOpen(false)}>
            Tamam
          </button>
        }
      >
        <input aria-label="Not" type="text" />
      </StudioDialog>
    </div>
  );
};

describe('StudioDialog', () => {
  it('moves focus into the dialog, marks background siblings inert without inerting ancestors, traps Tab, and restores focus', async () => {
    render(<StudioDialogHarness />);

    const openButton = screen.getByRole('button', { name: 'Open Dialog' });
    openButton.focus();
    fireEvent.click(openButton);

    const dialog = screen.getByRole('dialog', { name: 'Confirm Action' });
    const closeButton = screen.getByRole('button', { name: 'Close dialog' });
    const confirmButton = screen.getByRole('button', { name: 'Confirm' });

    await waitFor(() => expect(closeButton).toHaveFocus());

    // Background siblings across ancestor chain are marked inert, while the dialog itself is NOT inert.
    expect(screen.getByTestId('studio-sidebar')).toHaveAttribute('inert');
    expect(screen.getByTestId('inbox-content')).toHaveAttribute('inert');
    expect(dialog.closest('[inert]')).toBeNull();

    // Tab wraps within the dialog.
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(confirmButton).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeButton).toHaveFocus();

    // Escape closes the dialog, clears inert, and restores focus to the trigger.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('studio-sidebar')).not.toHaveAttribute('inert');
    expect(screen.getByTestId('inbox-content')).not.toHaveAttribute('inert');
    expect(openButton).toHaveFocus();
  });

  it('opens a native modal dialog, dismisses via Escape or cancel event, and restores focus to the opener', () => {
    const showModalSpy = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const closeSpy = vi.spyOn(HTMLDialogElement.prototype, 'close');

    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Diyaloğu aç' });
    opener.focus();
    expect(document.activeElement).toBe(opener);

    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Onay penceresi' });
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(showModalSpy).toHaveBeenCalledTimes(1);

    const input = screen.getByLabelText('Not');
    input.focus();
    expect(document.activeElement).toBe(input);

    // Dismissing via Escape from a nested descendant closes and restores focus to opener
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(closeSpy).toHaveBeenCalled();
    expect(document.activeElement).toBe(opener);

    // Reopen and dismiss via native cancel event
    fireEvent.click(opener);
    const reopened = screen.getByRole('dialog', { name: 'Onay penceresi' });
    fireEvent(reopened, new Event('cancel', { bubbles: false, cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(opener);

    showModalSpy.mockRestore();
    closeSpy.mockRestore();
  });

  it('dismisses on backdrop mousedown but ignores clicks inside the dialog panel', () => {
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Diyaloğu aç' }));

    const dialog = screen.getByRole('dialog', { name: 'Onay penceresi' });
    fireEvent.mouseDown(screen.getByText('İşlemi onaylamak istiyor musunuz?'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.mouseDown(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('captures the opener before native showModal() shifts focus inside the dialog', () => {
    const originalShowModal = HTMLDialogElement.prototype.showModal;
    const showModalSpy = vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (this: HTMLDialogElement) {
      originalShowModal.call(this);
      this.querySelector<HTMLElement>('button')?.focus();
    });

    try {
      render(<DialogHarness />);
      const opener = screen.getByRole('button', { name: 'Diyaloğu aç' });
      opener.focus();
      expect(opener).toHaveFocus();

      fireEvent.click(opener);
      expect(screen.getByRole('button', { name: 'Kapat' })).toHaveFocus();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    } finally {
      showModalSpy.mockRestore();
    }
  });
});
