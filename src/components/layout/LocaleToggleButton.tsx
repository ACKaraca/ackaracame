import { useAppPreferences } from '../../context/AppPreferences';

export interface LocaleToggleButtonProps {
  className?: string;
}

export const LocaleToggleButton = ({ className }: LocaleToggleButtonProps) => {
  const { locale, setLocale } = useAppPreferences();
  const nextLocale = locale === 'tr' ? 'en' : 'tr';
  const visibleLabel = locale === 'tr' ? 'EN' : 'TR';
  const actionContext = locale === 'tr' ? 'Switch to English' : 'Türkçeye geç';

  return (
    <button
      type="button"
      className={className}
      onClick={() => setLocale(nextLocale)}
    >
      <span>{visibleLabel}</span>{' '}
      <span className="sr-only">{`— ${actionContext}`}</span>
    </button>
  );
};
