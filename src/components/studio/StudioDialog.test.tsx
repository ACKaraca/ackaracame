import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
});
