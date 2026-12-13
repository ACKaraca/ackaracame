import { useEffect, useId, useRef } from 'react';
import clsx from 'clsx';

export interface FormErrorSummaryItem {
  fieldId: string;
  label: string;
  message: string;
}

export interface FormErrorSummaryProps {
  title: string;
  errors: FormErrorSummaryItem[];
  focusKey?: number;
  className?: string;
  id?: string;
}

export function FormErrorSummary({
  title,
  errors,
  focusKey = 0,
  className,
  id,
}: FormErrorSummaryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const headingId = id ? `${id}-title` : `${generatedId}-title`;

  useEffect(() => {
    if (focusKey > 0 && errors.length > 0) {
      containerRef.current?.focus();
    }
  }, [focusKey, errors.length]);

  if (errors.length === 0) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      id={id}
      role="alert"
      aria-labelledby={headingId}
      tabIndex={-1}
      className={clsx('form-error-summary', className)}
    >
      <h2 id={headingId} className="form-error-summary__title">
        {title}
      </h2>
      <ul className="form-error-summary__list">
        {errors.map((item) => (
          <li key={item.fieldId}>
            <a
              href={`#${item.fieldId}`}
              className="form-error-summary__link"
              onClick={(event) => {
                const target = document.getElementById(item.fieldId);
                if (target) {
                  event.preventDefault();
                  target.focus();
                }
              }}
            >
              {item.label}: {item.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
