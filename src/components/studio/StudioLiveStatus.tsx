import type { ReactNode } from 'react';

export type StudioLiveTone = 'pending' | 'success' | 'failed';

interface StudioLiveStatusProps {
  tone: StudioLiveTone;
  assertive?: boolean;
  icon: ReactNode;
  eyebrow?: string;
  title: string;
  body: ReactNode;
  action?: ReactNode;
  className?: string;
}

export const StudioLiveStatus = ({
  tone,
  assertive = tone === 'failed',
  icon,
  eyebrow,
  title,
  body,
  action,
  className,
}: StudioLiveStatusProps) => (
  <aside
    className={`studio-rebuild-notice studio-rebuild-notice--${tone}${className ? ` ${className}` : ''}`}
  >
    {icon}
    <div
      role={assertive ? 'alert' : 'status'}
      aria-live={assertive ? 'assertive' : 'polite'}
    >
      {eyebrow ? <small>{eyebrow}</small> : null}
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
    {action ?? null}
  </aside>
);
