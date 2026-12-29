import { ChevronLeft, ChevronRight, DoorOpen, LogOut } from 'lucide-react';
import { useState } from 'react';

import { Badge, Button, Card, CardHeader, EmptyState, Skeleton, toast } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import { useCheckOutMutation, useTodayQuery } from '../api';
import { formatTime } from '../dates';
import type { Visit, VisitStatus } from '../types';

import { MemberAvatar } from './MemberAvatar';

const PAGE_SIZE = 10;

const FILTERS: { value: VisitStatus | undefined; label: string }[] = [
  { value: 'IN', label: 'In the gym' },
  { value: undefined, label: 'All today' },
];

interface TodayCheckInsProps {
  onCheckedOut?: () => void;
}

export function TodayCheckIns({ onCheckedOut }: TodayCheckInsProps) {
  const [status, setStatus] = useState<VisitStatus | undefined>('IN');
  const [page, setPage] = useState(0);
  const today = useTodayQuery({ status, page, size: PAGE_SIZE });
  const checkOut = useCheckOutMutation();

  function onCheckOut(visit: Visit) {
    checkOut.mutate(visit.id, {
      onSuccess: () => {
        toast.success(`${visit.member.fullName} checked out`);
        onCheckedOut?.();
      },
    });
  }

  const data = today.data;

  return (
    <Card>
      <CardHeader
        title="Today's check-ins"
        actions={
          <div role="group" aria-label="Show" className="flex gap-1 rounded-lg bg-carbon-50 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.label}
                type="button"
                aria-pressed={status === f.value}
                onClick={() => {
                  setStatus(f.value);
                  setPage(0);
                }}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium',
                  status === f.value ? 'bg-surface text-carbon-900 shadow-card' : 'text-muted',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        }
      />

      {today.isPending ? (
        <div
          className="flex flex-col gap-2 p-5"
          aria-busy="true"
          aria-label="Loading today's check-ins"
        >
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : today.isError ? (
        <div className="p-5">
          <p role="alert" className="text-sm text-danger">
            Couldn't load today's check-ins.{' '}
            <button type="button" className="underline" onClick={() => void today.refetch()}>
              Try again
            </button>
          </p>
        </div>
      ) : !data || data.content.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={DoorOpen}
            title={status === 'IN' ? 'Nobody is checked in' : 'No check-ins yet today'}
          />
        </div>
      ) : (
        <>
          <ul aria-label="Today's check-ins" className="divide-y divide-border">
            {data.content.map((visit) => (
              <li key={visit.id} className="flex items-center gap-3 px-5 py-3">
                <MemberAvatar member={visit.member} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-carbon-900">{visit.member.fullName}</p>
                  <p className="text-xs text-muted">
                    {visit.member.memberNumber} · in {formatTime(visit.checkedInAt)}
                  </p>
                </div>
                {visit.checkedOutAt ? (
                  <Badge variant="neutral">{`Left ${formatTime(visit.checkedOutAt)}`}</Badge>
                ) : (
                  <Button
                    variant="secondary"
                    size="md"
                    leftIcon={<LogOut aria-hidden="true" className="h-4 w-4" />}
                    aria-label={`Check out ${visit.member.fullName}`}
                    loading={checkOut.isPending && checkOut.variables === visit.id}
                    onClick={() => onCheckOut(visit)}
                  >
                    Check out
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {data.totalPages > 1 && (
            <nav
              aria-label="Today's check-ins pages"
              className="flex items-center justify-between gap-2 border-t border-border px-5 py-3 text-sm text-muted"
            >
              <span>
                Page {data.page + 1} of {data.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="Previous page"
                  disabled={data.page === 0}
                  onClick={() => setPage(data.page - 1)}
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="Next page"
                  disabled={data.page + 1 >= data.totalPages}
                  onClick={() => setPage(data.page + 1)}
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </Card>
  );
}
