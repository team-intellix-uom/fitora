import { Spinner } from '@/components/ui/Spinner';

export function FullPageLoader({ label = 'Loading fitora' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-page text-brand-primary">
      <Spinner size="lg" label={label} />
    </div>
  );
}

/** Lighter variant for lazy route chunks inside an already-rendered layout. */
export function RouteLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-brand-primary">
      <Spinner size="md" label="Loading page" />
    </div>
  );
}
