import { useCallback, useEffect, useRef, useState } from 'react';
import { extractValidationErrors, readableError } from './editorUtils';

export type StudioFieldErrors = Record<string, string>;

export const useStudioValidation = () => {
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<StudioFieldErrors>({});
  const [focusRequestId, setFocusRequestId] = useState(0);

  useEffect(() => {
    if (focusRequestId === 0) return;
    const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    firstInvalid?.focus();
  }, [focusRequestId]);

  const getError = useCallback(
    (path: string, matchPrefix = false): string | undefined => {
      if (fieldErrors[path]) return fieldErrors[path];
      if (!matchPrefix) return undefined;
      const prefix = `${path}.`;
      const matchedKey = Object.keys(fieldErrors).find((key) => key.startsWith(prefix));
      return matchedKey ? fieldErrors[matchedKey] : undefined;
    },
    [fieldErrors],
  );

  const setErrors = useCallback((nextErrors: StudioFieldErrors, focusFirst = true) => {
    setFieldErrors(nextErrors);
    if (focusFirst && Object.keys(nextErrors).length > 0) {
      setFocusRequestId((current) => current + 1);
    }
  }, []);

  const applyZodError = useCallback(
    (error: unknown): string => {
      const extracted = extractValidationErrors(error);
      setErrors(extracted, true);
      return readableError(error);
    },
    [setErrors],
  );

  const setFieldError = useCallback(
    (path: string, message: string) => {
      setErrors({ [path]: message }, true);
    },
    [setErrors],
  );

  const clearFieldError = useCallback((path: string) => {
    setFieldErrors((current) => {
      const prefix = `${path}.`;
      const keys = Object.keys(current);
      if (!keys.some((key) => key === path || key.startsWith(prefix))) return current;
      const next: StudioFieldErrors = {};
      for (const key of keys) {
        if (key !== path && !key.startsWith(prefix)) {
          next[key] = current[key]!;
        }
      }
      return next;
    });
  }, []);

  const clearErrors = useCallback(() => {
    setFieldErrors((current) => (Object.keys(current).length ? {} : current));
  }, []);

  return {
    formRef,
    fieldErrors,
    getError,
    setErrors,
    applyZodError,
    setFieldError,
    clearFieldError,
    clearErrors,
  };
};
