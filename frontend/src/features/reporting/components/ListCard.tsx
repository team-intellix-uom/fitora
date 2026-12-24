import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

export interface ListCardItem {
  id: string;
  primary: ReactNode;
  secondary?: ReactNode;
  /** Right-hand text, e.g. an amount or a due date. */
  meta?: ReactNode;
  /** Makes the row a link. */
  to?: string;
}

export interface ListCardProps {
  title: string;
  subtitle?: ReactNode;
  items: ListCardItem[] | undefined;
  loading?: boolean;
  skeletonRows?: number;
  emptyMessage?: string;
  /** Link in the header, e.g. { label: 'View all', to: '/app/leads' }. */
  action?: { label: string; to: string };
  className?: string;
}

/** A short list on a dashboard (expiring memberships, overdue invoices…). */
export function ListCard({
  title,
  subtitle,
  items,
  loading = false,
  skeletonRows = 4,
  emptyMessage = 'Nothing here right now.',
  action,
  className,
}: ListCardProps) {
  return (
    <Card role="region" aria-label={title} className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader
        title={title}
        description={subtitle}
        actions={
          action && (
            <Link
              to={action.to}
              className="rounded text-body font-medium text-brand-primary hover:text-brand-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900"
            >
              {action.label}
            </Link>
          )
        }
      />
      <CardBody className="flex-1 py-2">
        {loading ? (
          <div role="status" aria-busy="true">
            <span className="sr-only">Loading {title}</span>
            {Array.from({ length: skeletonRows }, (_, i) => (
              <div key={i} className="flex flex-col gap-2 py-3" data-testid="list-skeleton">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            ))}
          </div>
        ) : !items?.length ? (
          <p className="py-6 text-center text-body text-muted">{emptyMessage}</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id}>
                <Row item={item} />
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function Row({ item }: { item: ListCardItem }) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-medium text-carbon-900">{item.primary}</span>
        {item.secondary && (
          <span className="block truncate text-caption text-muted">{item.secondary}</span>
        )}
      </span>
      {item.meta && <span className="shrink-0 text-body text-carbon-700">{item.meta}</span>}
    </>
  );

  if (!item.to) return <div className="flex items-center gap-3 py-3">{content}</div>;
  return (
    <Link
      to={item.to}
      className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-carbon-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900"
    >
      {content}
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted" />
    </Link>
  );
}
