import type { ReactNode } from 'react';

/** Title block of an auth card (AuthLayout pages have no PageHeader). */
export function AuthHeading({
  id,
  title,
  description,
}: {
  /** Set it to label a form with `aria-labelledby`. */
  id?: string;
  title: string;
  description?: ReactNode;
}) {
  return (
    <div className="text-center">
      <h1 id={id} className="font-display text-2xl font-semibold text-carbon-900">
        {title}
      </h1>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
  );
}
