import { CalendarClock, CalendarPlus, CalendarX, Clock, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Button,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Select,
  type DataTableColumn,
  type RowAction,
} from '@/components/ui';
import { memberProfilePath } from '@/features/members';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { formatNumber } from '@/lib/utils/format';

import { useMemberRefQuery, usePtSessionsQuery, useTrainersQuery } from '../api';
import { BookSessionModal, BOOKING_TRAINERS_SIZE } from '../components/BookSessionModal';
import { CancelSessionDialog } from '../components/CancelSessionDialog';
import { MemberPicker } from '../components/MemberPicker';
import { RescheduleSessionDialog } from '../components/RescheduleSessionDialog';
import { SessionStatusBadge } from '../components/SessionStatusBadge';
import { SESSION_STATUS_LABEL, sessionWhen } from '../labels';
import { todayBusinessDate } from '../lib/time';
import { featureMeta } from '../meta';
import { TRAINING_PATHS } from '../paths';
import { sessionPermissions } from '../permissions';
import {
  PT_SESSION_STATUSES,
  type MemberRef,
  type PtSession,
  type PtSessionListParams,
  type PtSessionStatus,
} from '../types';

export const PT_SESSIONS_PAGE_SIZE = 20;

/** Status filter: Booked unless the URL says otherwise; `all` = every status. */
const DEFAULT_STATUS: PtSessionStatus = 'BOOKED';

interface Filters {
  memberId?: string;
  trainerId?: string;
  /** undefined = every status. */
  status?: PtSessionStatus;
  from: string;
  to?: string;
  page: number;
  /** True when anything differs from the defaults (Booked, from today). */
  changed: boolean;
}

function readFilters(sp: URLSearchParams, today: string): Filters {
  const rawStatus = sp.get('status');
  const status =
    rawStatus === 'all'
      ? undefined
      : (PT_SESSION_STATUSES as readonly string[]).includes(rawStatus ?? '')
        ? (rawStatus as PtSessionStatus)
        : DEFAULT_STATUS;
  const page = Number.parseInt(sp.get('page') ?? '0', 10);
  const filters = {
    memberId: sp.get('memberId') || undefined,
    trainerId: sp.get('trainerId') || undefined,
    status,
    from: sp.get('from') || today,
    to: sp.get('to') || undefined,
    page: Number.isFinite(page) && page > 0 ? page : 0,
  };
  return {
    ...filters,
    changed:
      !!filters.memberId ||
      !!filters.trainerId ||
      status !== DEFAULT_STATUS ||
      filters.from !== today ||
      !!filters.to,
  };
}

/** Booked and not started: the only sessions that can still be moved or cancelled. */
const changeable = (s: PtSession) => s.status === 'BOOKED' && new Date(s.startAt) > new Date();

/** /app/trainers/sessions: PT sessions at the selected branch, for the front desk. */
export default function PtSessionsPage() {
  const today = todayBusinessDate();
  const { user } = useAuth();
  const { canBook, canReschedule, canCancel } = sessionPermissions(user);
  const { selectedBranch } = useBranch();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams, today);

  const params: PtSessionListParams = {
    branchId: selectedBranch?.id,
    memberId: filters.memberId,
    trainerId: filters.trainerId,
    status: filters.status,
    from: filters.from,
    to: filters.to,
    page: filters.page,
    size: PT_SESSIONS_PAGE_SIZE,
  };
  // Branch-scoped: wait until a branch is selected.
  const query = usePtSessionsQuery(params, !!selectedBranch);
  const trainers = useTrainersQuery({
    branchId: selectedBranch?.id,
    size: BOOKING_TRAINERS_SIZE,
  });

  // The picked member shows at once; a member from the URL is looked up.
  const [picked, setPicked] = useState<MemberRef | null>(null);
  const memberFromUrl = useMemberRefQuery(
    filters.memberId && picked?.id !== filters.memberId ? filters.memberId : null,
  );
  const member =
    picked?.id === filters.memberId
      ? picked
      : filters.memberId
        ? (memberFromUrl.data ?? null)
        : null;

  const [booking, setBooking] = useState(false);
  const [rescheduling, setRescheduling] = useState<PtSession | null>(null);
  const [cancelling, setCancelling] = useState<PtSession | null>(null);

  const update = (changes: Record<string, string | null>) =>
    setSearchParams(
      (sp) => {
        const next = new URLSearchParams(sp);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );

  function clear() {
    setPicked(null);
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  const columns: DataTableColumn<PtSession>[] = [
    {
      id: 'when',
      header: 'When',
      cell: (s) => <span className="whitespace-nowrap">{sessionWhen(s.startAt, s.endAt)}</span>,
    },
    {
      id: 'member',
      header: 'Member',
      cell: (s) => (
        <Link
          to={memberProfilePath(s.member.id)}
          className="font-medium text-brand-primary-hover hover:underline"
        >
          {s.member.fullName}
        </Link>
      ),
    },
    {
      id: 'trainer',
      header: 'Trainer',
      cell: (s) => (
        <Link to={TRAINING_PATHS.profile(s.trainerId)} className="hover:underline">
          {s.trainerName}
        </Link>
      ),
    },
    { id: 'package', header: 'Package', hideBelow: 'md', cell: (s) => s.packageName },
    { id: 'status', header: 'Status', cell: (s) => <SessionStatusBadge status={s.status} /> },
  ];

  const rowActions = (s: PtSession): RowAction[] =>
    changeable(s)
      ? [
          ...(canReschedule
            ? [{ label: 'Reschedule', icon: Clock, onSelect: () => setRescheduling(s) }]
            : []),
          ...(canCancel
            ? [
                {
                  label: 'Cancel session',
                  icon: CalendarX,
                  destructive: true,
                  onSelect: () => setCancelling(s),
                },
              ]
            : []),
        ]
      : [];

  const total = query.data?.totalElements;

  return (
    <>
      <PageHeader
        title="PT sessions"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description={`Personal training at ${selectedBranch?.name ?? 'the selected branch'}: book, move or cancel sessions.`}
        actions={
          canBook && (
            <Button
              leftIcon={<CalendarPlus aria-hidden="true" className="h-4 w-4" />}
              onClick={() => setBooking(true)}
              disabled={!selectedBranch}
            >
              Book PT session
            </Button>
          )
        }
      />
      <section aria-label="Session list" className="flex flex-col gap-4">
        <p className="text-sm text-muted" aria-live="polite">
          {!selectedBranch
            ? 'Choose a branch in the top bar.'
            : total === undefined
              ? 'Loading…'
              : `${formatNumber(total)} session${total === 1 ? '' : 's'}`}
        </p>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1.5fr)_1fr_1fr_auto_auto_auto] lg:items-end">
          <FormField label="Member">
            <MemberPicker
              value={member}
              placeholder={
                filters.memberId && !member ? 'Loading member…' : 'Search name or member number'
              }
              onChange={(m) => {
                setPicked(m);
                update({ memberId: m?.id ?? null });
              }}
            />
          </FormField>
          <FormField label="Trainer">
            <Select
              value={filters.trainerId ?? ''}
              onChange={(e) => update({ trainerId: e.target.value || null })}
            >
              <option value="">All trainers</option>
              {trainers.data?.content.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Status">
            <Select
              value={filters.status ?? 'all'}
              onChange={(e) =>
                update({ status: e.target.value === DEFAULT_STATUS ? null : e.target.value })
              }
            >
              {PT_SESSION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {SESSION_STATUS_LABEL[s]}
                </option>
              ))}
              <option value="all">All statuses</option>
            </Select>
          </FormField>
          <FormField label="From">
            <Input
              type="date"
              value={filters.from}
              onChange={(e) =>
                update({ from: e.target.value && e.target.value !== today ? e.target.value : null })
              }
            />
          </FormField>
          <FormField label="To">
            <Input
              type="date"
              value={filters.to ?? ''}
              min={filters.from}
              onChange={(e) => update({ to: e.target.value || null })}
            />
          </FormField>
          {filters.changed && (
            <Button variant="tertiary" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          caption="PT sessions"
          columns={columns}
          rows={query.data?.content}
          getRowId={(s) => s.id}
          getRowLabel={(s) => `${s.member.fullName}, ${sessionWhen(s.startAt, s.endAt)}`}
          rowActions={rowActions}
          loading={!selectedBranch || query.isPending}
          error={query.isError ? getErrorMessage(query.error) : undefined}
          onRetry={() => void query.refetch()}
          emptyState={
            filters.changed ? (
              <EmptyState
                icon={SearchX}
                title="No sessions match"
                description="Try another member, trainer, status or dates."
                action={
                  <Button variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={CalendarClock}
                title="No booked sessions ahead"
                description="Sessions booked at this branch from today appear here."
                action={
                  canBook ? (
                    <Button onClick={() => setBooking(true)}>Book PT session</Button>
                  ) : undefined
                }
              />
            )
          }
          pagination={
            query.data
              ? {
                  page: query.data.page,
                  size: query.data.size,
                  totalElements: query.data.totalElements,
                  onPageChange: (page) => update({ page: page ? String(page) : null }),
                }
              : undefined
          }
        />
      </section>

      {canBook && (
        <BookSessionModal open={booking} onClose={() => setBooking(false)} member={member} />
      )}
      <RescheduleSessionDialog session={rescheduling} onClose={() => setRescheduling(null)} />
      <CancelSessionDialog session={cancelling} onClose={() => setCancelling(null)} />
    </>
  );
}
