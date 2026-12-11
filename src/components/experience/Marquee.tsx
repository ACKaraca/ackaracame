import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { useAppPreferences } from '../../context/AppPreferences';

interface MarqueeProps {
  items: readonly string[];
}

const copy = {
  tr: {
    region: 'Öne çıkan projeler ve teknolojiler',
    pause: 'Duraklat',
    play: 'Oynat',
    pauseAria: 'Kayan bandı duraklat',
    playAria: 'Kayan bandı oynat',
  },
  en: {
    region: 'Featured projects and technologies',
    pause: 'Pause',
    play: 'Play',
    pauseAria: 'Pause scrolling marquee',
    playAria: 'Play scrolling marquee',
  },
} as const;

export const Marquee = ({ items }: MarqueeProps) => {
  const { locale, motionEnabled } = useAppPreferences();
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = Boolean(prefersReducedMotion) || !motionEnabled;
  const [paused, setPaused] = useState(false);
  const t = copy[locale];

  return (
    <section
      className="marquee"
      aria-label={t.region}
      data-paused={paused ? 'true' : undefined}
      data-reduced-motion={reducedMotion ? 'true' : undefined}
    >
      <div className="marquee__viewport">
        <div className="marquee__track">
          <ul className="marquee__item">
            {items.map((label) => (
              <li key={label}>
                <span>{label}</span>
                <i aria-hidden="true" />
              </li>
            ))}
          </ul>
          {!reducedMotion ? (
            <ul className="marquee__item marquee__item--clone" aria-hidden="true">
              {items.map((label) => (
                <li key={`clone-${label}`}>
                  <span>{label}</span>
                  <i aria-hidden="true" />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      {!reducedMotion ? (
        <div className="marquee__control">
          <div className="shell marquee__control-inner">
            <div className="marquee__control-backdrop">
              <button
                type="button"
                className="marquee__toggle"
                aria-pressed={paused}
                aria-label={paused ? t.playAria : t.pauseAria}
                onClick={() => setPaused((current) => !current)}
              >
                {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
                <span>{paused ? t.play : t.pause}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
