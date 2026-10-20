import { HeartPulse } from 'lucide-react';

import { cn } from '@/lib/utils/cn';

import { SEVERITY_LABEL } from '../display';
import type { HealthWarning, Severity } from '../types';

const RANK: Record<Severity, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

export interface WarningBannerProps {
  /** All of the member's warnings; only active ones are shown. */
  warnings: readonly HealthWarning[];
  className?: string;
}

/**
 * Health warnings staff must see before working with a member (profile header,
 * and e.g. check-in). Renders nothing when there are no active warnings.
 * Colour follows the highest severity; the severity is always also in the text.
 */
export function WarningBanner({ warnings, className }: WarningBannerProps) {
  const active = warnings
    .filter((w) => w.active)
    .sort((a, b) => RANK[b.severity] - RANK[a.severity]);
  const highest = active[0];
  if (!highest) return null;
  const high = highest.severity === 'HIGH';

  return (
    <section
      role="note"
      aria-label="Health warnings"
      className={cn(
        'flex gap-3 rounded-xl border p-4',
        high ? 'border-danger bg-danger-subtle' : 'border-warning bg-warning-subtle',
        className,
      )}
    >
      <HeartPulse
        aria-hidden="true"
        className={cn('mt-0.5 h-5 w-5 shrink-0', high ? 'text-danger' : 'text-warning')}
      />
      <div className="min-w-0">
        <p className={cn('text-sm font-semibold', high ? 'text-danger' : 'text-warning')}>
          {active.length === 1 ? 'Health warning' : `${active.length} health warnings`}
        </p>
        <ul className="mt-1 flex flex-col gap-1 text-sm text-carbon-900">
          {active.map((w) => (
            <li key={w.id}>
              <span className="font-medium">{w.condition}</span>{' '}
              <span className="text-carbon-700">({SEVERITY_LABEL[w.severity]} severity)</span>
              {w.notes && <span className="text-carbon-700"> — {w.notes}</span>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
