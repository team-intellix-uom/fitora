import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

import { Wordmark } from './Wordmark';

/** Title block of an auth card (AuthLayout pages have no PageHeader). */
export function AuthHeading({
  id,
  title,
  description,
  srOnlyTitle = false,
}: {
  /** Set it to label a form with `aria-labelledby`. */
  id?: string;
  title: string;
  description?: ReactNode;
  /** Keep the title for screen readers only; the brand row carries the card. */
  srOnlyTitle?: boolean;
}) {
  return (
    <div className="flex flex-col items-center text-center">
      {/* Phones only: from lg the BrandPanel shows the logo. */}
      <Wordmark className="mb-4 lg:hidden" />
      <h1
        id={id}
        className={cn('font-display text-2xl font-semibold text-white', srOnlyTitle && 'sr-only')}
      >
        {title}
      </h1>
      {description && <p className="mt-1 text-sm text-carbon-300">{description}</p>}
    </div>
  );
}
