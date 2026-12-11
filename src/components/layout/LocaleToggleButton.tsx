import type { ButtonHTMLAttributes } from 'react';
import { useAppPreferences, type Locale } from '../../context/AppPreferences';
import { uiCopy } from '../../lib/uiCopy';

export type LocaleToggleButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'onClick' | 'lang' | 'children'>;

// The visible code stays in the accessible name (WCAG 2.5.3); the action is spelled out for screen readers.
export const LocaleToggleButton = (props: LocaleToggleButtonProps) => {
  const { locale, setLocale } = useAppPreferences();
  const targetLocale: Locale = locale === 'tr' ? 'en' : 'tr';
  const toggleCopy = uiCopy[targetLocale].localeToggle;

  return (
    <button {...props} type="button" lang={targetLocale} onClick={() => setLocale(targetLocale)}>
      <span>{toggleCopy.label}</span>{' '}
      <span className="sr-only">{`— ${toggleCopy.ariaLabel}`}</span>
    </button>
  );
};
