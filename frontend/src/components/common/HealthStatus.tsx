import { useHealthQuery } from '@/lib/api/health';
import { cn } from '@/lib/utils/cn';

/** Calls GET /api/v1/health and reports whether the backend is reachable. */
export function HealthStatus({ className }: { className?: string }) {
  const { isPending, isSuccess } = useHealthQuery();

  const [text, dot] = isPending
    ? ['Checking backend…', 'bg-carbon-400']
    : isSuccess
      ? ['Backend connected', 'bg-success']
      : ['Backend not reachable', 'bg-danger'];

  return (
    <span
      role="status"
      className={cn('inline-flex items-center gap-2 text-xs font-medium', className)}
    >
      <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', dot)} />
      {text}
    </span>
  );
}
