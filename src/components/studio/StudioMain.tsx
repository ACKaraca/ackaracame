import type { ComponentPropsWithoutRef } from 'react';

type StudioMainProps = Omit<ComponentPropsWithoutRef<'main'>, 'id' | 'tabIndex'>;

export const StudioMain = ({ children, ...props }: StudioMainProps) => (
  <main id="main-content" tabIndex={-1} {...props}>
    {children}
  </main>
);
