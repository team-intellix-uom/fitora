import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Button } from './Button';
import { useFocusTrap } from './useFocusTrap';

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button for irreversible actions. */
  destructive?: boolean;
  /** Shows a spinner on the confirm button while the action runs. */
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Figma confirm-dialog.png: large title, muted description, Confirm stacked above Cancel,
 * no dividers or close button. Esc / overlay click cancel (not while loading).
 * Focus starts on Cancel so Enter never triggers a destructive action by accident.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancel = loading ? () => undefined : onCancel;
  useFocusTrap(open, panelRef, { initialFocusRef: cancelRef, onEscape: cancel });

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <div
        aria-hidden="true"
        className="absolute inset-0 animate-fade-in bg-carbon-950/50"
        onClick={cancel}
      />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className="relative z-10 w-full max-w-lg animate-fade-in rounded-xl bg-surface p-6 shadow-overlay sm:p-8"
      >
        <h2 id={titleId} className="text-section font-bold text-carbon-900 sm:text-heading">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="mt-3 text-body text-muted">
            {description}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:items-start">
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            onClick={onConfirm}
            loading={loading}
            className="sm:min-w-36"
          >
            {confirmLabel}
          </Button>
          <Button
            ref={cancelRef}
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
            className="sm:min-w-36"
          >
            {cancelLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
