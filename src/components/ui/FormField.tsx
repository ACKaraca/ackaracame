import type { ReactNode } from 'react';
import clsx from 'clsx';

export interface FormFieldControlProps {
  id: string;
  required?: boolean;
  'aria-required'?: 'true';
  'aria-labelledby': string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

export interface FormFieldProps {
  id: string;
  label: ReactNode;
  required?: boolean;
  error?: string;
  errorId?: string;
  hint?: ReactNode;
  hintId?: string;
  hintClassName?: string;
  describedBy?: string;
  className?: string;
  layout?: 'stack' | 'checkbox';
  children: (controlProps: FormFieldControlProps) => ReactNode;
}

export function FormField({
  id,
  label,
  required = false,
  error,
  errorId,
  hint,
  hintId,
  hintClassName,
  describedBy,
  className,
  layout = 'stack',
  children,
}: FormFieldProps) {
  const labelId = `${id}-label`;
  const resolvedHintId = hintId ?? `${id}-hint`;
  const resolvedErrorId = errorId ?? `${id}-error`;

  const ariaDescribedBy = [
    describedBy,
    hint ? resolvedHintId : undefined,
    error ? resolvedErrorId : undefined,
  ]
    .filter(Boolean)
    .join(' ') || undefined;

  const controlProps: FormFieldControlProps = {
    id,
    ...(required ? { required: true, 'aria-required': 'true' as const } : {}),
    'aria-labelledby': labelId,
    ...(error ? { 'aria-invalid': true as const } : {}),
    ...(ariaDescribedBy ? { 'aria-describedby': ariaDescribedBy } : {}),
  };

  if (layout === 'checkbox') {
    return (
      <div className={clsx('form-field', 'form-field--checkbox', className)}>
        <label htmlFor={id} className="consent-check">
          {children(controlProps)}
          <span className="form-field__checkbox-text">
            <span id={labelId}>{label}</span>
            {required ? (
              <>
                {' '}
                <span className="form-field__required" aria-hidden="true">*</span>
              </>
            ) : null}
          </span>
        </label>
        {hint ? (
          <small id={resolvedHintId} className={clsx('form-field__hint', hintClassName)}>
            {hint}
          </small>
        ) : null}
        {error ? (
          <p id={resolvedErrorId} className="form-error">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={clsx('form-field', className)}>
      <label htmlFor={id} className="form-field__label">
        <span id={labelId}>{label}</span>
        {required ? (
          <>
            {' '}
            <span className="form-field__required" aria-hidden="true">*</span>
          </>
        ) : null}
      </label>
      {children(controlProps)}
      {hint ? (
        <small id={resolvedHintId} className={clsx('form-field__hint', hintClassName)}>
          {hint}
        </small>
      ) : null}
      {error ? (
        <small id={resolvedErrorId} className="form-field__error">
          {error}
        </small>
      ) : null}
    </div>
  );
}
