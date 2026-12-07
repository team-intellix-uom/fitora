import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  /** Usually a <Button>. */
  action?: ReactNode;
  className?: string;
}

/**
 * Figma empty-state.png: left-aligned title + muted description on a white surface.
 * Radius 12, the icon chip and the action slot are derived (not drawn).
 */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-2 rounded-xl border border-border bg-surface p-6',
        className,
      )}
    >
      {Icon && (
        <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
      )}
      <h3 className="text-section font-semibold text-carbon-900">{title}</h3>
      {description && <p className="max-w-prose text-body text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
