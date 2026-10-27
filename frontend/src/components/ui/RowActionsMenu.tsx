import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils/cn';

export interface RowAction {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  /**
   * Red text. The menu does NOT confirm — open a ConfirmDialog from `onSelect`
   * for anything irreversible.
   */
  destructive?: boolean;
  disabled?: boolean;
}

interface RowActionsMenuProps {
  actions: RowAction[];
  /** Accessible name of the trigger, e.g. "Actions for Sarah Johnson". */
  label: string;
}

/**
 * "More actions" menu button (WAI-ARIA menu button). The list is portalled with fixed
 * positioning so the table's horizontal scroll container cannot clip it.
 * Keyboard: Enter/Space/↓ open on the first item, ↑ opens on the last; ↑/↓/Home/End move;
 * Esc closes and returns focus to the trigger; Tab closes.
 */
export function RowActionsMenu({ actions, label }: RowActionsMenuProps) {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<false | 'first' | 'last'>(false);
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);

  const items = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ??
        [],
    );

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setPosition({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const list = items();
    (open === 'last' ? list[list.length - 1] : list[0])?.focus();

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        close(false);
      }
    }
    function onViewportChange() {
      close(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open]);

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen('first');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen('last');
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    const move = (next: HTMLButtonElement | undefined) => {
      event.preventDefault();
      next?.focus();
    };
    switch (event.key) {
      case 'ArrowDown':
        return move(list[(index + 1) % list.length]);
      case 'ArrowUp':
        return move(list[(index - 1 + list.length) % list.length]);
      case 'Home':
        return move(list[0]);
      case 'End':
        return move(list[list.length - 1]);
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        return close(true);
      case 'Tab':
        return close(true);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(open)}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : setOpen('first'))}
        onKeyDown={onTriggerKeyDown}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-carbon-50 hover:text-carbon-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
      >
        <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            tabIndex={-1}
            aria-label={label}
            onKeyDown={onMenuKeyDown}
            style={position ? { top: position.top, right: position.right } : undefined}
            className="fixed z-50 min-w-40 animate-fade-in rounded-lg border border-border bg-surface p-1 shadow-overlay"
          >
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={action.disabled}
                onClick={() => {
                  close(true);
                  action.onSelect();
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-body',
                  'hover:bg-carbon-50 focus-visible:bg-carbon-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  action.destructive ? 'text-danger' : 'text-carbon-900',
                )}
              >
                {action.icon && <action.icon aria-hidden="true" className="h-4 w-4" />}
                {action.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
