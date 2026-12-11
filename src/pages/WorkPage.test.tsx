import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Router } from 'wouter';
import { AppPreferencesProvider } from '../context/AppPreferences';
import { ContentProvider } from '../context/Content';
import WorkPage from './WorkPage';

const renderWorkPage = () => render(
  <Router ssrPath="/work">
    <AppPreferencesProvider routeLocale="en">
      <ContentProvider>
        <WorkPage />
      </ContentProvider>
    </AppPreferencesProvider>
  </Router>,
);

describe('WorkPage filter transitions', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('plays exit flip, swaps filter, and plays enter flip when motion is enabled', () => {
    vi.useFakeTimers();
    const { container } = renderWorkPage();

    const initialGrid = container.querySelector('.project-grid--archive');
    expect(initialGrid).toHaveAttribute('data-filter-phase', 'idle');
    const initialCount = container.querySelectorAll('.project-grid__flip').length;
    expect(initialCount).toBeGreaterThan(1);

    fireEvent.click(screen.getByRole('button', { name: 'Software' }));

    // Phase 1: outgoing cards flip out while still showing the previous filter's cards
    const exitingGrid = container.querySelector('.project-grid--archive');
    expect(exitingGrid).toHaveAttribute('data-filter-phase', 'exiting');
    const exitingCards = container.querySelectorAll('.project-grid__flip--exit');
    expect(exitingCards.length).toBe(initialCount);
    expect((exitingCards[0] as HTMLElement).style.getPropertyValue('--flip-delay')).toBe('0ms');
    expect((exitingCards[1] as HTMLElement).style.getPropertyValue('--flip-delay')).toBe('25ms');

    // Advance past exit duration (220ms + min(count-1, 8) * 25ms <= 420ms)
    act(() => {
      vi.advanceTimersByTime(450);
    });

    // Phase 2: swapped to Software cards flipping in
    const enteringGrid = container.querySelector('.project-grid--archive');
    expect(enteringGrid).toHaveAttribute('data-filter-phase', 'entering');
    const enteringCards = container.querySelectorAll('.project-grid__flip--enter');
    expect(enteringCards.length).toBeGreaterThan(0);
    expect(enteringCards.length).toBeLessThan(initialCount);
    expect((enteringCards[0] as HTMLElement).style.getPropertyValue('--flip-delay')).toBe('0ms');

    // Advance past enter duration (380ms + min(count-1, 8) * 45ms <= 740ms)
    act(() => {
      vi.advanceTimersByTime(800);
    });

    expect(container.querySelector('.project-grid--archive')).toHaveAttribute('data-filter-phase', 'idle');
  });

  it('cancels stale exit timers on rapid filter switches and lands on the latest filter', () => {
    vi.useFakeTimers();
    const { container } = renderWorkPage();

    fireEvent.click(screen.getByRole('button', { name: 'Software' }));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Hybrid' }));

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.getByRole('button', { name: 'Hybrid' })).toHaveAttribute('aria-pressed', 'true');
    const enteringGrid = container.querySelector('.project-grid--archive');
    expect(enteringGrid).toHaveAttribute('data-filter-phase', 'entering');
  });

  it('swaps filtered cards immediately when motion is disabled', () => {
    window.localStorage.setItem('ack.motion', 'off');
    const { container } = renderWorkPage();

    const initialCount = container.querySelectorAll('.project-grid__flip').length;
    fireEvent.click(screen.getByRole('button', { name: 'Software' }));

    const grid = container.querySelector('.project-grid--archive');
    expect(grid).toHaveAttribute('data-filter-phase', 'idle');
    expect(container.querySelectorAll('.project-grid__flip--exit')).toHaveLength(0);
    expect(container.querySelectorAll('.project-grid__flip--enter')).toHaveLength(0);
    expect(container.querySelectorAll('.project-grid__flip').length).toBeLessThan(initialCount);
  });
});
