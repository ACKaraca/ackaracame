import type { ReactNode } from 'react';
import { Check, Clock } from 'lucide-react';
import type { AiProvider } from '../../domain/learning';

export interface AbSideResult<T> {
  slot: 'A' | 'B';
  provider: AiProvider;
  model: string;
  latencyMs: number;
  data?: T;
  error?: string;
}

export interface AbComparison<T> {
  a: AbSideResult<T>;
  b: AbSideResult<T>;
  selectedSlot?: 'A' | 'B';
}

interface AbComparisonGridProps<T> {
  comparison: AbComparison<T>;
  onSelect: (side: AbSideResult<T>) => void;
  selectLabel?: string;
  renderContent: (data: T, side: AbSideResult<T>) => ReactNode;
}

const providerLabel = (provider: AiProvider) =>
  provider === 'claude' ? 'Claude' : 'Gemini';

export const AbComparisonGrid = <T,>({
  comparison,
  onSelect,
  selectLabel = 'Bu Çıktıyı Aktif Seç',
  renderContent,
}: AbComparisonGridProps<T>) => {
  const sides = [comparison.a, comparison.b] as const;

  return (
    <div className="learning-ab-grid" role="region" aria-label="A/B Model Karşılaştırması">
      {sides.map((side) => {
        const isSelected = comparison.selectedSlot === side.slot;
        const slotClass = side.slot === 'A' ? 'learning-ab-card--a' : 'learning-ab-card--b';
        const pillClass = side.slot === 'A' ? 'learning-pill--accent' : 'learning-pill--signal';
        return (
          <article key={side.slot} className={`learning-ab-card ${slotClass}`}>
            <header className="learning-ab-card__head">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                <span className={`learning-pill ${pillClass}`}>
                  Model {side.slot} · {providerLabel(side.provider)}
                </span>
                <span className="learning-pill">{side.model}</span>
                <span className="learning-pill">
                  <Clock size={12} /> {(side.latencyMs / 1000).toFixed(2)}s
                </span>
              </div>

              {side.data ? (
                <button
                  type="button"
                  className={`learning-btn learning-btn--sm${isSelected ? ' learning-btn--signal' : ''}`}
                  onClick={() => onSelect(side)}
                >
                  <Check size={14} /> {isSelected ? 'Aktif Seçildi' : selectLabel}
                </button>
              ) : null}
            </header>

            {side.error ? (
              <div className="learning-notice learning-notice--error" role="alert">
                {side.error}
              </div>
            ) : side.data ? (
              <div style={{ display: 'grid', gap: '0.65rem' }}>
                {renderContent(side.data, side)}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
};
