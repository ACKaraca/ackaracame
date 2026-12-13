import { useId, type ReactNode } from 'react';

export interface StudioFieldControlProps {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

interface StudioFieldProps {
  label: string;
  error?: string;
  helpText?: string;
  helpId?: string;
  className?: string;
  children: (controlProps: StudioFieldControlProps) => ReactNode;
}

export const StudioField = ({
  label,
  error,
  helpText,
  helpId,
  className,
  children,
}: StudioFieldProps) => {
  const inputId = useId();
  const resolvedHelpId = helpText ? (helpId ?? `${inputId}-help`) : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [resolvedHelpId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div
      className={`studio-field${error ? ' studio-field--invalid' : ''}${className ? ` ${className}` : ''}`}
    >
      <label htmlFor={inputId}>{label}</label>
      {children({
        id: inputId,
        ...(error ? { 'aria-invalid': true as const } : {}),
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
      })}
      {helpText ? <small id={resolvedHelpId}>{helpText}</small> : null}
      {error ? (
        <p id={errorId} className="studio-field__error">
          {error}
        </p>
      ) : null}
    </div>
  );
};
