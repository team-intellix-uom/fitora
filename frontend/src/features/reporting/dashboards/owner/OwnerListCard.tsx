import { AlertTriangle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Button, buttonVariants, Card, CardBody, CardFooter, CardHeader, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

export interface OwnerListItem {
  id: string;
  /** Bold first line, e.g. "09:00  Strength & conditioning". */
  title: ReactNode;
  /** Muted second line, e.g. "Jordan Lee · 18 / 24 booked". */
  detail?: ReactNode;
  /** Opens the item in its owning module. */
  to?: string;
}

interface OwnerListCardProps {
  title: string;
  icon: LucideIcon;
  items: OwnerListItem[];
  isLoading?: boolean;
  emptyTitle: string;
  emptyMessage: ReactNode;
  /** Link to the owning module, e.g. { label: 'View schedule', to: ROUTES.app.classes }. */
  action: { label: string; to: string };
  /** Shown instead of the items when the list could not be loaded. */
  error?: { message: string; onRetry: () => void };
  className?: string;
}

/**
 * A short list with a link to the module that owns the data.
 * TODO(M5-4 PR2) replace with shared components (ListCard).
 */
export function OwnerListCard({
  title,
  icon: Icon,
  items,
  isLoading,
  emptyTitle,
  emptyMessage,
  action,
  error,
  className,
}: OwnerListCardProps) {
  return (
    <Card className={cn('flex flex-col', className)} role="region" aria-label={title}>
      <CardHeader title={title} />
      <CardBody className="flex-1 py-0">
        {isLoading ? (
          <div className="divide-y divide-border" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="py-4">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="mt-2 h-3 w-32" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-2 py-8 text-center"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-subtle text-danger">
              <AlertTriangle aria-hidden="true" className="h-5 w-5" />
            </span>
            <p className="text-sm font-medium text-carbon-900">{error.message}</p>
            <Button variant="secondary" size="sm" onClick={error.onRetry}>
              Retry
            </Button>
          </div>
        ) : items.length ? (
          <ul className="divide-y divide-border">
            {items.map((item) => {
              const body = (
                <>
                  <p className="text-sm font-medium text-carbon-900">{item.title}</p>
                  {item.detail && <p className="mt-1 text-xs text-muted">{item.detail}</p>}
                </>
              );
              return (
                <li key={item.id} className="py-4">
                  {item.to ? (
                    <Link to={item.to} className="block rounded hover:text-brand-primary">
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-subtle text-brand-primary">
              <Icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <p className="text-sm font-medium text-carbon-900">{emptyTitle}</p>
            <p className="max-w-xs text-xs text-muted">{emptyMessage}</p>
          </div>
        )}
      </CardBody>
      <CardFooter className="border-t-0 pt-0">
        <Link to={action.to} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
          {action.label}
        </Link>
      </CardFooter>
    </Card>
  );
}
