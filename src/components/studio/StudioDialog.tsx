import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { useOverlayFocus } from '../../hooks/useOverlayFocus';

interface StudioDialogProps {
  open: boolean;
  title: string;
  description?: string;
  children?: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  danger?: boolean;
}

export const StudioDialog = ({
  open,
  title,
  description,
  children,
  actions,
  onClose,
  closeLabel = 'Kapat',
  danger = false,
}: StudioDialogProps) => {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const escapeHandledRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useOverlayFocus({
    open,
    containerRef: dialogRef,
    onDismiss: () => {
      escapeHandledRef.current = true;
      onCloseRef.current();
      queueMicrotask(() => {
        escapeHandledRef.current = false;
      });
    },
    isolateSiblings: true,
  });

  useEffect(() => {
    if (!open) return undefined;
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    escapeHandledRef.current = false;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }

    return () => {
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    if (escapeHandledRef.current) return;
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className={`studio-dialog${danger ? ' studio-dialog--danger' : ''}`}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={handleCancel}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="studio-dialog__panel">
        <div className="studio-dialog__header">
          <div>
            <p className="studio-kicker">Content studio</p>
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" className="studio-icon-button" onClick={onClose} aria-label={closeLabel}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {description ? <p id={descriptionId} className="studio-dialog__description">{description}</p> : null}
        {children ? <div className="studio-dialog__content">{children}</div> : null}
        {actions ? <div className="studio-dialog__actions">{actions}</div> : null}
      </div>
    </dialog>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  pending?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmDialog = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Vazgeç',
  pending = false,
  danger = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) => (
  <StudioDialog
    open={open}
    title={title}
    description={description}
    onClose={pending ? () => undefined : onClose}
    danger={danger}
    actions={
      <>
        <button type="button" className="studio-button studio-button--ghost" onClick={onClose} disabled={pending}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`studio-button${danger ? ' studio-button--danger' : ' studio-button--primary'}`}
          onClick={onConfirm}
          disabled={pending}
        >
          {pending ? 'İşleniyor…' : confirmLabel}
        </button>
      </>
    }
  />
);
