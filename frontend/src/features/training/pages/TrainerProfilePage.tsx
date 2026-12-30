import { ArrowLeft, Lock, UserX } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  SkeletonCard,
  buttonVariants,
} from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';

import { useTrainerAvailabilityQuery, useTrainerLeaveQuery, useTrainerQuery } from '../api';
import { AssignedMembers } from '../components/AssignedMembers';
import { LeaveList } from '../components/LeaveList';
import { QualificationList } from '../components/QualificationList';
import { TrainerStatusBadges } from '../components/TrainerStatusBadges';
import { WeeklyAvailability } from '../components/WeeklyAvailability';
import { todayBusinessDate } from '../lib/time';
import { featureMeta } from '../meta';
import { TRAINING_PATHS } from '../paths';
import type { Trainer } from '../types';

const EYEBROW = `Module ${featureMeta.module} · ${featureMeta.name}`;

/** A card whose body has its own loading and error states. */
function SectionCard({
  title,
  loading,
  error,
  onRetry,
  children,
}: {
  title: string;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  children: ReactNode;
}) {
  if (loading) return <SkeletonCard title={title} />;
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-danger">{getErrorMessage(error)}</span>
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Try again
              </Button>
            )}
          </div>
        ) : (
          children
        )}
      </CardBody>
    </Card>
  );
}

function BackLink() {
  return (
    <Link to={TRAINING_PATHS.trainers} className={buttonVariants({ variant: 'secondary' })}>
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      All trainers
    </Link>
  );
}

function Profile({ trainer, canSeeList }: { trainer: Trainer; canSeeList: boolean }) {
  const today = todayBusinessDate();
  const availability = useTrainerAvailabilityQuery(trainer.userId);
  const leave = useTrainerLeaveQuery(trainer.userId, today);
  const onLeaveToday = leave.data?.some((l) => l.fromDate <= today && today <= l.toDate);
  const branchNames = Object.fromEntries(
    trainer.branchIds.map((id, i) => [id, trainer.branchNames[i] ?? 'Unknown branch']),
  );

  return (
    <>
      <PageHeader
        title={trainer.name}
        eyebrow={EYEBROW}
        description={<TrainerStatusBadges active={trainer.active} onLeaveToday={onLeaveToday} />}
        actions={canSeeList ? <BackLink /> : undefined}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="About" />
            <CardBody className="flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <Avatar name={trainer.name} src={trainer.photoUrl} size="lg" decorative />
                <dl className="grid gap-1 text-sm">
                  <div className="flex gap-2">
                    <dt className="text-muted">Phone</dt>
                    <dd>{trainer.phone ?? '—'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-muted">Email</dt>
                    <dd className="break-all">{trainer.email ?? '—'}</dd>
                  </div>
                </dl>
              </div>
              <p className="text-sm text-carbon-900">{trainer.bio ?? 'No bio yet.'}</p>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-carbon-900">Specialisations</h3>
                {trainer.specialisations.length ? (
                  <ul className="flex flex-wrap gap-1" aria-label="Specialisations">
                    {trainer.specialisations.map((s) => (
                      <li key={s}>
                        <Badge>{s}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">None listed.</p>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-carbon-900">Branches</h3>
                <p className="text-sm">{trainer.branchNames.join(', ')}</p>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Qualifications" />
            <CardBody>
              <QualificationList qualifications={trainer.qualifications} />
            </CardBody>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <SectionCard
            title="Weekly availability"
            loading={availability.isPending}
            error={availability.error}
            onRetry={() => void availability.refetch()}
          >
            <WeeklyAvailability slots={availability.data?.slots ?? []} branchNames={branchNames} />
          </SectionCard>
          <SectionCard
            title="Leave"
            loading={leave.isPending}
            error={leave.error}
            onRetry={() => void leave.refetch()}
          >
            <LeaveList leave={leave.data ?? []} />
          </SectionCard>
        </div>
      </div>
      <div className="mt-4">
        <AssignedMembers trainerId={trainer.userId} />
      </div>
    </>
  );
}

/** /app/trainers/:trainerId, and /app/trainers/me for the signed-in trainer. */
export default function TrainerProfilePage() {
  const { user } = useAuth();
  const params = useParams<{ trainerId: string }>();
  const trainerId = params.trainerId ?? user?.id;
  const query = useTrainerQuery(trainerId);
  const canSeeList = user?.role === 'OWNER' || user?.role === 'RECEPTIONIST';

  if (query.isPending) {
    return (
      <>
        <PageHeader title="Trainer" eyebrow={EYEBROW} />
        <div className="grid gap-4 lg:grid-cols-2">
          <SkeletonCard title="Loading trainer…" rows={5} />
          <SkeletonCard title="Loading availability…" rows={5} />
        </div>
      </>
    );
  }

  if (query.isError) {
    const status = isApiError(query.error) ? query.error.status : 0;
    const back = canSeeList ? <BackLink /> : undefined;
    return (
      <>
        <PageHeader title="Trainer" eyebrow={EYEBROW} />
        {status === 404 ? (
          <EmptyState
            icon={UserX}
            title="Trainer not found"
            description="This trainer profile does not exist or was removed."
            action={back}
          />
        ) : status === 403 ? (
          <EmptyState
            icon={Lock}
            title="You can't open this profile"
            description="Trainers can only open their own profile."
            action={back}
          />
        ) : (
          <EmptyState
            icon={UserX}
            title="Couldn't load this trainer"
            description={getErrorMessage(query.error)}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                Try again
              </Button>
            }
          />
        )}
      </>
    );
  }

  return <Profile trainer={query.data} canSeeList={canSeeList} />;
}
