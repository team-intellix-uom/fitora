import type { ReactNode } from 'react';

/** One label/value pair inside a detail page's <dl>. */
export function Fact({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium uppercase text-muted">{label}</dt>
      <dd className="mt-1 text-carbon-900">{children}</dd>
    </div>
  );
}
