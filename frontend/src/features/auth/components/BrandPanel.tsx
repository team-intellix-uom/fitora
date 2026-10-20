import { CheckCircle2 } from 'lucide-react';

import { Logo } from '@/components/common';

const BENEFITS = [
  'Members, memberships and billing in one place',
  'Fast front-desk check-ins for every branch',
  'The right access for owners, staff, trainers and members',
] as const;

/** Left column of the auth layout on large screens. */
export function BrandPanel() {
  return (
    <aside className="hidden flex-col justify-between bg-brand-subtle p-10 lg:flex xl:p-16">
      <Logo className="h-10" />
      <div className="max-w-md">
        <p className="font-display text-3xl font-semibold leading-tight text-carbon-900 xl:text-4xl">
          Run your gym, not your spreadsheets.
        </p>
        <ul className="mt-8 flex flex-col gap-4">
          {BENEFITS.map((benefit) => (
            <li key={benefit} className="flex items-start gap-3 text-carbon-800">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary" aria-hidden />
              <span>{benefit}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-muted">© {new Date().getFullYear()} Fitora</p>
    </aside>
  );
}
