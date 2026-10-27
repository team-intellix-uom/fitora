import { SlidersHorizontal, X } from 'lucide-react';
import { forwardRef, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Button, type ButtonProps } from './Button';
import { useFocusTrap } from './useFocusTrap';

export interface FilterDrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** Filter fields (FormField + Select / Input / Checkbox…). */
  children: ReactNode;
  onApply: () => void;
  onReset: () => void;
  applyLabel?: string;
  resetLabel?: string;
}

/**
 * Figma Filter drawer (32:68, inputs.png): title, fields, then "Apply filters" (primary)
 * above "Reset" (secondary). Slides in from the right; full width on mobile.
 * The close button, overlay and slide animation are derived (not drawn).
 */
export function FilterDrawer({
  open,
  onClose,
  title = 'Filter records',
  children,
  onApply,
  onReset,
  applyLabel = 'Apply filters',
  resetLabel = 'Reset',
}: FilterDrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef, { onEscape: onClose });

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        className="absolute inset-0 animate-fade-in bg-carbon-950/50"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-10 flex h-full w-full animate-slide-in-right flex-col overflow-y-auto bg-surface p-6 shadow-overlay sm:max-w-sm sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-section font-bold text-carbon-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="-mr-1 rounded-md p-1 text-muted hover:bg-carbon-50 hover:text-carbon-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onApply();
          }}
        >
          {children}
          <div className="mt-2 flex flex-col gap-3 sm:items-start">
            <Button type="submit" className="sm:min-w-36">
              {applyLabel}
            </Button>
            <Button variant="secondary" onClick={onReset} className="sm:min-w-36">
              {resetLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export interface FilterButtonProps extends Omit<ButtonProps, 'children' | 'leftIcon'> {
  /** Number of active filters, shown as "Filters (2)". */
  activeCount?: number;
}

/** Toolbar trigger for FilterDrawer. */
export const FilterButton = forwardRef<HTMLButtonElement, FilterButtonProps>(function FilterButton(
  { activeCount = 0, variant = 'secondary', ...rest },
  ref,
) {
  return (
    <Button
      ref={ref}
      variant={variant}
      aria-haspopup="dialog"
      leftIcon={<SlidersHorizontal aria-hidden="true" className="h-4 w-4" />}
      {...rest}
    >
      Filters
      {activeCount > 0 && (
        <span className="rounded-lg bg-brand-subtle px-1.5 text-caption font-semibold text-brand-primary-hover">
          {activeCount}
          <span className="sr-only"> active</span>
        </span>
      )}
    </Button>
  );
});
