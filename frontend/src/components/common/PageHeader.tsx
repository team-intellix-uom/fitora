import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

export interface PageHeaderProps {
  title: string;
  /** Small text above the title, e.g. "Module 7 · Billing · Member 4". */
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Primary page actions (buttons), right-aligned on desktop. */
  actions?: ReactNode;
  className?: string;
}

/**
 * Every page starts with exactly one PageHeader — it renders the page's only <h1>.
 * No Figma frame exists for it; type comes from the 3:2 scale (Fitora/Heading on tablet+,
 * Fitora/Section on mobile, Fitora/Body for the description) and spacing from space tokens.
 */
export function PageHeader({ title, eyebrow, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-caption font-medium uppercase tracking-wide text-muted">
            {eyebrow}
          </p>
        )}
        <h1 className="text-section font-bold text-carbon-900 sm:text-heading">{title}</h1>
        {description && <p className="mt-1 text-body text-muted">{description}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
          {actions}
        </div>
      )}
    </header>
  );
}
