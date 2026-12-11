import { useAppPreferences, type Locale } from '../../context/AppPreferences';
import { uiCopy } from '../../lib/uiCopy';

interface LocaleToggleButtonProps {
  className?: string;
}

export const LocaleToggleButton = ({ className }: LocaleToggleButtonProps) => {
  const { locale, setLocale } = useAppPreferences();
  const targetLocale: Locale = locale === 'tr' ? 'en' : 'tr';
  const toggleCopy = uiCopy[targetLocale].localeToggle;

  return (
    <button
      type="button"
      className={className}
      lang={targetLocale}
      onClick={() => setLocale(targetLocale)}
      aria-label={toggleCopy.ariaLabel}
    >
      {toggleCopy.label}
    </button>
  );
};
