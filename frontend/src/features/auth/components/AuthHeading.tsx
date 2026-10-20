import type { ReactNode } from 'react';

/** Title block of an auth card (AuthLayout pages have no PageHeader). */
export function AuthHeading({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
  );
}
