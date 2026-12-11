import type { ReactNode } from 'react';
import clsx from 'clsx';

export interface LiveStatusRegionProps {
  children?: ReactNode;
  className?: string;
  visuallyHidden?: boolean;
  politeness?: 'polite' | 'assertive';
  id?: string;
}

export function LiveStatusRegion({
  children,
  className,
  visuallyHidden = false,
  politeness = 'polite',
  id,
}: LiveStatusRegionProps) {
  return (
    <div
      id={id}
      role="status"
      aria-live={politeness}
      aria-atomic="true"
      className={clsx(visuallyHidden && 'sr-only', className)}
    >
      {children}
    </div>
  );
}
