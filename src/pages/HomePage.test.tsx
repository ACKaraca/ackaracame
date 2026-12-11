import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { Router } from 'wouter';
import { AppPreferencesProvider } from '../context/AppPreferences';
import { ContentProvider } from '../context/Content';
import HomePage from './HomePage';

interface MockSceneCallbacks {
  onSelect: (index: number) => void;
  onDismiss: () => void;
}

const sceneMockState = vi.hoisted(() => ({
  webglEnabled: true,
  callbacks: null as MockSceneCallbacks | null,
  focus: vi.fn(),
  flyTo: vi.fn(),
  setProgress: vi.fn(),
  setTheme: vi.fn(),
  setPaused: vi.fn(),
  setReducedMotion: vi.fn(),
  look: vi.fn(),
  dive: vi.fn(() => Promise.resolve()),
  enterBranch: vi.fn(() => Promise.resolve()),
  exitBranch: vi.fn(() => Promise.resolve()),
  dispose: vi.fn(),
}));

vi.mock('../components/corridor/CorridorScene', () => ({
  createCorridorScene: (options: MockSceneCallbacks) => {
    sceneMockState.callbacks = options;
    return {
      focus: sceneMockState.focus,
      flyTo: sceneMockState.flyTo,
      setProgress: sceneMockState.setProgress,
      setTheme: sceneMockState.setTheme,
      setPaused: sceneMockState.setPaused,
      setReducedMotion: sceneMockState.setReducedMotion,
      look: sceneMockState.look,
      dive: sceneMockState.dive,
      enterBranch: sceneMockState.enterBranch,
      exitBranch: sceneMockState.exitBranch,
      dispose: sceneMockState.dispose,
    };
  },
}));

const renderHomePage = () => render(
  <Router base="/en">
    <AppPreferencesProvider routeLocale="en">
      <ContentProvider>
        <HomePage />
      </ContentProvider>
    </AppPreferencesProvider>
  </Router>,
);

const scrollPastIntro = () => {
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 4000 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 800 });
  fireEvent.scroll(window);
};

describe('HomePage corridor overlays and accessibility', () => {
  beforeEach(() => {
    sceneMockState.webglEnabled = true;
    sceneMockState.callbacks = null;
    vi.clearAllMocks();

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => (
      sceneMockState.webglEnabled ? ({} as RenderingContext) : null
    ));
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 4000 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes the active entry title as the accessible name of .corridor-title and announces status in a dedicated role="status" region', async () => {
    const { container } = renderHomePage();
    await waitFor(() => expect(sceneMockState.callbacks).not.toBeNull());

    // At start, intro is active and info HUD is inert.
    expect(container.querySelector('.corridor-intro')).not.toHaveAttribute('inert');
    expect(container.querySelector('.corridor-hud--info')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-hud--info')).not.toHaveAttribute('aria-live');

    // Scroll past intro so .corridor-hud--info becomes active.
    scrollPastIntro();

    await waitFor(() => {
      expect(container.querySelector('.corridor-intro')).toHaveAttribute('inert');
      expect(container.querySelector('.corridor-hud--info')).not.toHaveAttribute('inert');
    });

    // KineticTitle word span has no aria-label and is aria-hidden="true".
    const titleWord = container.querySelector('.corridor-title__word');
    expect(titleWord).not.toBeNull();
    expect(titleWord).not.toHaveAttribute('aria-label');
    expect(titleWord).toHaveAttribute('aria-hidden', 'true');

    // .corridor-title button has a programmatic accessible name matching the active entry.
    const infoHud = container.querySelector<HTMLElement>('.corridor-hud--info')!;
    const titleButton = container.querySelector<HTMLButtonElement>('.corridor-title');
    expect(titleButton).not.toBeNull();
    const accessibleTitle = titleButton!.querySelector('.sr-only')!.textContent!;
    expect(within(infoHud).getByRole('button', { name: accessibleTitle })).toBe(titleButton);

    // Dedicated role="status" element announces active entry without wrapping interactive buttons.
    const status = screen.getByRole('status');
    expect(status).toHaveClass('sr-only');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status.textContent).toContain(accessibleTitle);
    expect(within(status).queryAllByRole('button')).toHaveLength(0);
  });

  it('manages focus, inert background, Tab trap, goNext trigger preservation, and focus restoration for .corridor-detail', async () => {
    const { container } = renderHomePage();
    await waitFor(() => expect(sceneMockState.callbacks).not.toBeNull());

    scrollPastIntro();
    await waitFor(() => expect(container.querySelector('.corridor-hud--info')).not.toHaveAttribute('inert'));

    const titleButton = container.querySelector<HTMLButtonElement>('.corridor-title')!;
    titleButton.focus();
    fireEvent.click(titleButton);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.tagName).toBe('ASIDE');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const closeButton = within(dialog).getByRole('button', { name: 'Close' });
    expect(closeButton).not.toHaveAttribute('autofocus');
    await waitFor(() => expect(closeButton).toHaveFocus());

    // All background corridor containers are inert while .corridor-detail is open.
    expect(container.querySelector('.corridor-a11y-nav')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-hud--top')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-intro')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-hud--info')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-scrubber')).toHaveAttribute('inert');

    // Shift+Tab from first control wraps to last control inside .corridor-detail.
    const nextButton = within(dialog).getByRole('button', { name: /Next piece/i });
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(nextButton).toHaveFocus();

    // Navigating via goNext moves focus into the new panel while preserving the original trigger.
    fireEvent.click(nextButton);
    await waitFor(() => {
      const updatedClose = screen.getByRole('button', { name: 'Close' });
      expect(updatedClose).toHaveFocus();
    });

    // Escape closes .corridor-detail, clears inert, and restores focus to .corridor-title.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(container.querySelector('.corridor-hud--top')).not.toHaveAttribute('inert');
    expect(container.querySelector('.corridor-hud--info')).not.toHaveAttribute('inert');
    expect(titleButton).toHaveFocus();

    // Opening from the 3D canvas (no focused trigger) falls back to .corridor-title on close.
    titleButton.blur();
    act(() => {
      sceneMockState.callbacks!.onSelect(0);
    });
    const canvasDialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(canvasDialog).getByRole('button', { name: 'Close' })).toHaveFocus());

    fireEvent.click(within(canvasDialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(titleButton).toHaveFocus();
  });

  it('applies modal dialog semantics, inert background, and Tab trap to #corridor-index in 3D mode', async () => {
    const { container } = renderHomePage();
    await waitFor(() => expect(sceneMockState.callbacks).not.toBeNull());

    const indexButton = screen.getByRole('button', { name: /Index/i });
    indexButton.focus();
    fireEvent.click(indexButton);

    const dialog = screen.getByRole('dialog', { name: 'Everything in the corridor' });
    expect(dialog).toHaveAttribute('id', 'corridor-index');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('navigation', { name: 'Everything in the corridor' })).toBeInTheDocument();

    const indexLinks = within(dialog).getAllByRole('link');
    await waitFor(() => expect(indexLinks[0]).toHaveFocus());

    // Background controls (including LocaleToggleButton) are inert while the Index toggle stays reachable.
    const localeToggle = container.querySelector<HTMLButtonElement>('.corridor-hud__actions button[lang]');
    expect(localeToggle).not.toBeNull();
    expect(localeToggle).toHaveAttribute('inert');
    expect(indexButton.closest('[inert]')).toBeNull();
    expect(container.querySelector('.corridor-a11y-nav')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-brand')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-intro')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-hud--info')).toHaveAttribute('inert');
    expect(container.querySelector('.corridor-scrubber')).toHaveAttribute('inert');

    // Shift+Tab from Index button wraps to the last link inside #corridor-index.
    indexButton.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(indexLinks[indexLinks.length - 1]).toHaveFocus();

    // Tab from the last link wraps back to the Index button.
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(indexButton).toHaveFocus();

    // Escape closes #corridor-index and restores focus to Index button.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(container.querySelector('.corridor-a11y-nav')).not.toHaveAttribute('inert');
    expect(localeToggle).not.toHaveAttribute('inert');
    expect(indexButton).toHaveFocus();

    // Selecting an entry from #corridor-index suppresses restoring focus to Index and opens .corridor-detail.
    fireEvent.click(indexButton);
    const reopenedDialog = screen.getByRole('dialog', { name: 'Everything in the corridor' });
    const firstEntryLink = within(reopenedDialog).getAllByRole('link')[0]!;
    await waitFor(() => expect(firstEntryLink).toHaveFocus());

    fireEvent.click(firstEntryLink);
    expect(indexButton).not.toHaveFocus();
    const detailDialog = await screen.findByRole('dialog', {}, { timeout: 3000 });
    expect(detailDialog).toHaveClass('corridor-detail');
    await waitFor(() => expect(within(detailDialog).getByRole('button', { name: 'Close' })).toHaveFocus());
  });

  it('keeps #corridor-index as non-modal page content in WebGL fallback mode', async () => {
    sceneMockState.webglEnabled = false;
    const { container } = renderHomePage();

    await waitFor(() => expect(container.querySelector('.corridor--fallback')).not.toBeNull());

    const indexEl = container.querySelector('#corridor-index');
    expect(indexEl).not.toBeNull();
    expect(indexEl).not.toHaveAttribute('hidden');
    expect(indexEl).not.toHaveAttribute('role', 'dialog');
    expect(indexEl).not.toHaveAttribute('aria-modal');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(container.querySelector('.corridor-a11y-nav')).not.toHaveAttribute('inert');
  });
});
