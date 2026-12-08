import { Button, Skeleton } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';

export function ReportSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

export function ReportError({
  what,
  error,
  onRetry,
}: {
  what: string;
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p className="text-sm text-danger">
        Could not load the {what}. {getErrorMessage(error)}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export interface Stat {
  label: string;
  value: string;
  hint?: string;
}

/** A row of headline numbers, as a description list (label -> value). */
export function StatList({ label, stats }: { label: string; stats: Stat[] }) {
  return (
    <dl aria-label={label} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {stats.map((s) => (
        <div key={s.label} className="rounded-xl border border-border bg-surface p-4">
          <dt className="text-xs font-medium uppercase text-muted">{s.label}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-carbon-900">{s.value}</dd>
          {s.hint && <dd className="text-xs text-muted">{s.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}
