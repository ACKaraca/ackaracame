import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PropsWithChildren } from 'react';
import clsx from 'clsx';
import { useAppPreferences } from '../../context/AppPreferences';

export interface RevealProps {
  delay?: number;
  className?: string;
  as?: 'div' | 'section' | 'header' | 'li' | 'article';
}

const subscribeNoop = () => () => undefined;
const hasIntersectionObserver = () => typeof IntersectionObserver !== 'undefined';

export const Reveal = ({ children, delay = 0, className, as = 'div' }: PropsWithChildren<RevealProps>) => {
  const { motionEnabled } = useAppPreferences();
  const canObserve = useSyncExternalStore(subscribeNoop, hasIntersectionObserver, () => false);
  const [revealed, setRevealed] = useState(false);
  const ref = useRef<HTMLElement | null>(null);

  const shouldAnimate = motionEnabled && canObserve;
  const isVisible = !shouldAnimate || revealed;

  // Content prerendered visible and already on screen stays visible instead of hiding after hydration.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !shouldAnimate || revealed) return;
    const rect = element.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < window.innerHeight) setRevealed(true);
  }, [shouldAnimate, revealed]);

  useEffect(() => {
    const element = ref.current;
    if (!element || !shouldAnimate || revealed) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [shouldAnimate, revealed]);

  const setRef = (node: HTMLElement | null) => {
    ref.current = node;
  };

  const style = delay > 0 ? ({ '--reveal-delay': `${delay}s` } as CSSProperties) : undefined;
  const Tag = as;

  return (
    <Tag
      ref={setRef}
      className={clsx('reveal', isVisible ? 'reveal--visible' : 'reveal--hidden', className)}
      style={style}
    >
      {children}
    </Tag>
  );
};
