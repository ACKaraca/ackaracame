import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { StudioDialog } from './StudioDialog';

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
});
