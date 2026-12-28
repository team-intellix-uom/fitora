import { ArrowLeft, Archive, Camera, Eraser, UserX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { Forbidden, PageHeader } from '@/components/common';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { toApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/utils/date';

import { canManageMembers } from '../access';
import { useMemberQuery } from '../api';
import { ChangePhotoDrawer } from '../components/edit/ChangePhotoDrawer';
import { MemberAvatar } from '../components/MemberAvatar';
import { ProfileActions } from '../components/ProfileActions';
import { ProfileTabs } from '../components/ProfileTabs';
import { WarningBanner } from '../components/WarningBanner';
import {
  MEMBER_STATUS_BADGE,
  PORTAL_ACCESS_LABEL,
  isReadOnlyMember,
  memberFullName,
} from '../display';
import { getMemberProfileTabs } from '../profileTabs';
import type { Member } from '../types';

const TAB_PARAM = 'tab';

export default function MemberProfilePage() {
  const { memberId = '' } = useParams();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const member = useMemberQuery(memberId);

  const tabs = getMemberProfileTabs(user?.role);
  const firstTabId = tabs[0]?.id ?? '';
  const requested = params.get(TAB_PARAM);
  const activeId = tabs.some((t) => t.id === requested) ? (requested ?? firstTabId) : firstTabId;

  function selectTab(id: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id === firstTabId) next.delete(TAB_PARAM);
        else next.set(TAB_PARAM, id);
        return next;
      },
      { replace: true },
    );
  }

  const backLink = (
    <Link
      to={ROUTES.app.members}
      className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-carbon-900"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      All members
    </Link>
  );

  if (member.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading member">
        {backLink}
        <Skeleton className="mb-4 h-8 w-64" />
        <Skeleton className="mb-4 h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (member.isError) {
    const error = toApiError(member.error);
    if (error.status === 403) return <Forbidden />;
    return (
      <>
        {backLink}
        <PageHeader title={error.status === 404 ? 'Member not found' : 'Member unavailable'} />
        <EmptyState
          icon={UserX}
          title={
            error.status === 404
              ? 'This member does not exist in your gym'
              : 'The member could not be loaded'
          }
          description={
            error.status === 404
              ? 'They may have been removed, or the link is wrong.'
              : 'Check your connection and try again.'
          }
          action={
            error.status === 404 ? undefined : (
              <Button variant="secondary" onClick={() => void member.refetch()}>
                Try again
              </Button>
            )
          }
        />
      </>
    );
  }

  const m = member.data;
  const canManage = canManageMembers(user?.role);

  return (
    <>
      {backLink}
      <PageHeader
        title={memberFullName(m)}
        eyebrow={m.memberNumber}
        description={m.preferredName ? `Prefers to be called ${m.preferredName}` : undefined}
        actions={canManage ? <ProfileActions member={m} /> : undefined}
      />

      <ProfileHeader member={m} canEditPhoto={canManage && !isReadOnlyMember(m)} />

      {m.status === 'ARCHIVED' && (
        <div
          role="note"
          className="mb-4 flex gap-3 rounded-xl border border-border bg-carbon-50 p-4 text-sm"
        >
          <Archive aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
          <p className="text-carbon-800">
            <span className="font-medium">Archived on {formatDate(m.archivedAt)}.</span>{' '}
            {m.archiveReason && <>Reason: {m.archiveReason}. </>}
            Their record is read-only until they are restored.
          </p>
        </div>
      )}

      {m.status === 'ERASED' && (
        <div
          role="note"
          className="mb-4 flex gap-3 rounded-xl border border-border bg-carbon-50 p-4 text-sm"
        >
          <Eraser aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
          <p className="text-carbon-800">
            <span className="font-medium">Personal data erased on {formatDate(m.erasedAt)}.</span>{' '}
            Only the member number and history are kept. This can&apos;t be undone.
          </p>
        </div>
      )}

      <WarningBanner warnings={m.healthWarnings} className="mb-4" />

      <ProfileTabs memberId={m.id} tabs={tabs} activeId={activeId} onSelect={selectTab} />
    </>
  );
}

function ProfileHeader({ member, canEditPhoto }: { member: Member; canEditPhoto: boolean }) {
  const status = MEMBER_STATUS_BADGE[member.status];
  const [photoOpen, setPhotoOpen] = useState(false);
  return (
    <Card className="mb-4 flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0 self-start">
        <MemberAvatar member={member} className="h-20 w-20 text-xl" />
        {canEditPhoto && (
          <>
            <button
              type="button"
              aria-label={member.photoUrl ? 'Change photo' : 'Add photo'}
              title={member.photoUrl ? 'Change photo' : 'Add photo'}
              onClick={() => setPhotoOpen(true)}
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-carbon-700 shadow-card hover:bg-carbon-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <Camera aria-hidden="true" className="h-4 w-4" />
            </button>
            <ChangePhotoDrawer
              member={member}
              open={photoOpen}
              onClose={() => setPhotoOpen(false)}
            />
          </>
        )}
      </div>
      <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 text-sm md:grid-cols-3 xl:grid-cols-6">
        <HeaderFact term="Status">
          <Badge variant={status.variant}>{status.label}</Badge>
        </HeaderFact>
        <HeaderFact term="Member number">
          <span className="font-mono">{member.memberNumber}</span>
        </HeaderFact>
        <HeaderFact term="Home branch">{member.homeBranchName}</HeaderFact>
        <HeaderFact term="Trainer">{member.assignedTrainerName ?? 'Not assigned'}</HeaderFact>
        <HeaderFact term="Member since">{formatDate(member.joinedOn)}</HeaderFact>
        <HeaderFact term="Portal">{PORTAL_ACCESS_LABEL[member.portalAccess]}</HeaderFact>
      </dl>
    </Card>
  );
}

function HeaderFact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs uppercase tracking-wide text-muted">{term}</dt>
      <dd className="mt-0.5 font-medium text-carbon-900">{children}</dd>
    </div>
  );
}
