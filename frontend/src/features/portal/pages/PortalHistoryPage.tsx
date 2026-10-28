import { History } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/common';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { NotificationBell } from '@/features/notifications';

import { useMyVisitsQuery } from '../api';
import { LoadError } from '../components/LoadError';
import { VisitList } from '../components/VisitList';

const PAGE_SIZE = 10;

function HistorySkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <span className="sr-only">Loading visits</span>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

export default function PortalHistoryPage() {
  const [page, setPage] = useState(0);
  const visits = useMyVisitsQuery({ page, size: PAGE_SIZE });

  return (
    <>
      <PageHeader
        title="History"
        description="Your visits to the gym."
        actions={<NotificationBell />}
      />
      {visits.isPending ? (
        <HistorySkeleton />
      ) : visits.isError ? (
        <LoadError message="We couldn't load your visits." onRetry={() => void visits.refetch()} />
      ) : visits.data.content.length === 0 ? (
        <EmptyState
          icon={History}
          title="No visits yet"
          description="Your check-ins will show up here after your first visit."
        />
      ) : (
        <>
          <VisitList visits={visits.data.content} />
          {visits.data.totalPages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
              <Button
                variant="secondary"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-sm text-muted">
                Page {page + 1} of {visits.data.totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={page + 1 >= visits.data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
