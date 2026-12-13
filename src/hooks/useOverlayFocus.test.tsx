import { useRef, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { useOverlayFocus } from './useOverlayFocus';

interface HarnessProps {
  initialOpen?: boolean;
  includeExtraToggle?: boolean;
  useFallback?: boolean;
  suppressRestore?: boolean;
  isolateSiblings?: boolean;
  onDismissSpy?: () => void;
}

const OverlayHarness = ({
  initialOpen = false,
  includeExtraToggle = false,
  useFallback = false,
  suppressRestore = false,
  isolateSiblings = false,
  onDismissSpy,
}: HarnessProps) => {
  const [open, setOpen] = useState(initialOpen);
  const [panelId, setPanelId] = useState('panel-1');
  const [showTrigger, setShowTrigger] = useState(true);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const fallbackRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useOverlayFocus({
    open,
    containerRef: overlayRef,
    extraFocusRefs: includeExtraToggle ? [toggleRef] : undefined,
    inertTargets: isolateSiblings ? undefined : [bgRef, '#selector-bg'],
    isolateSiblings,
    onDismiss: () => {
      onDismissSpy?.();
      setOpen(false);
    },
    fallbackFocusRef: useFallback ? fallbackRef : undefined,
    restoreFocus: () => !suppressRestore,
    focusKey: panelId,
  });

  return (
    <div>
      <div ref={bgRef} data-testid="ref-bg">
        <button type="button">Background Ref Control</button>
      </div>
      <div id="selector-bg" data-testid="selector-bg">
        <button type="button">Background Selector Control</button>
      </div>
      <button ref={fallbackRef} type="button">Fallback Target</button>
      {showTrigger ? (
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
        >
          Toggle Overlay
        </button>
      ) : null}
      <button type="button" onClick={() => setShowTrigger(false)}>Remove Trigger</button>
      {open ? (
        <div ref={overlayRef} role="dialog" aria-modal="true" aria-label="Test overlay">
          <button type="button" onClick={() => setOpen(false)}>Close ({panelId})</button>
          <button type="button" onClick={() => setPanelId('panel-2')}>Next Panel</button>
        </div>
      ) : null}
    </div>
  );
};

describe('useOverlayFocus', () => {
  it('moves focus into the overlay, marks background inert, traps Tab/Shift+Tab, and restores focus on Escape', async () => {
    const onDismiss = vi.fn();
    render(<OverlayHarness onDismissSpy={onDismiss} />);

    const trigger = screen.getByRole('button', { name: 'Toggle Overlay' });
    trigger.focus();
    fireEvent.click(trigger);

    const closeButton = screen.getByRole('button', { name: 'Close (panel-1)' });
    const nextButton = screen.getByRole('button', { name: 'Next Panel' });

    await waitFor(() => expect(closeButton).toHaveFocus());
    expect(screen.getByTestId('ref-bg')).toHaveAttribute('inert');
    expect(screen.getByTestId('selector-bg')).toHaveAttribute('inert');

    // Shift+Tab on first wraps to last.
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(nextButton).toHaveFocus();

    // Tab on last wraps to first.
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeButton).toHaveFocus();

    // Escape dismisses, removes inert, and restores focus to trigger.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('ref-bg')).not.toHaveAttribute('inert');
    expect(screen.getByTestId('selector-bg')).not.toHaveAttribute('inert');
    expect(trigger).toHaveFocus();
  });

  it('includes extraFocusRefs in the Tab cycle without marking them inert', async () => {
    render(<OverlayHarness includeExtraToggle isolateSiblings />);

    const toggle = screen.getByRole('button', { name: 'Toggle Overlay' });
    toggle.focus();
    fireEvent.click(toggle);

    const closeButton = screen.getByRole('button', { name: 'Close (panel-1)' });
    const nextButton = screen.getByRole('button', { name: 'Next Panel' });

    await waitFor(() => expect(closeButton).toHaveFocus());
    expect(toggle).not.toHaveAttribute('inert');
    expect(screen.getByTestId('ref-bg')).toHaveAttribute('inert');

    // Shift+Tab from toggle (first in cycle) wraps to last inside overlay.
    toggle.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(nextButton).toHaveFocus();

    // Tab from last inside overlay wraps back to toggle.
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(toggle).toHaveFocus();
  });

  it('falls back to fallbackFocusRef when trigger is disconnected or document.body', async () => {
    render(<OverlayHarness useFallback />);

    // Open with document.body focused (simulating a non-focusable trigger like a WebGL canvas).
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Overlay' }));

    const closeButton = screen.getByRole('button', { name: 'Close (panel-1)' });
    await waitFor(() => expect(closeButton).toHaveFocus());

    fireEvent.click(closeButton);
    expect(screen.getByRole('button', { name: 'Fallback Target' })).toHaveFocus();
  });

  it('preserves the original trigger across focusKey changes and suppresses restore when requested', async () => {
    const { rerender } = render(<OverlayHarness />);

    const trigger = screen.getByRole('button', { name: 'Toggle Overlay' });
    trigger.focus();
    fireEvent.click(trigger);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Close (panel-1)' })).toHaveFocus());

    fireEvent.click(screen.getByRole('button', { name: 'Next Panel' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close (panel-2)' })).toHaveFocus());

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveFocus();

    // Now test suppressRestore.
    rerender(<OverlayHarness suppressRestore />);
    trigger.focus();
    fireEvent.click(trigger);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close (panel-2)' })).toHaveFocus());

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).not.toHaveFocus();
  });

  it('cancels pending requestAnimationFrame when rapidly opened and closed', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    render(<OverlayHarness />);

    const trigger = screen.getByRole('button', { name: 'Toggle Overlay' });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(cancelSpy).toHaveBeenCalled();
    cancelSpy.mockRestore();
  });
});
