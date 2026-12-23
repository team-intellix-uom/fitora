import { ArrowLeft, UserCheck, UserX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Spinner,
  buttonVariants,
  toast,
} from '@/components/ui';
import { memberProfilePath } from '@/features/members';
import { toApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/utils/date';

import { useDeleteLeadMutation, useLeadQuery } from '../api';
import { FollowUpPanel } from '../components/FollowUpPanel';
import { LeadFormModal } from '../components/LeadFormModal';
import { LeadStatusBadge } from '../components/LeadStatusBadge';
import { StatusDialog } from '../components/StatusDialog';
import { LEAD_SOURCE_LABEL } from '../display';
import { formatPhone } from '../fieldRules';
import { leadConvertPath } from '../paths';
import type { Lead } from '../types';

type Dialog = 'edit' | 'status' | 'delete' | null;

export default function LeadDetailPage() {
  const { leadId } = useParams<{ leadId: string }>();
  const lead = useLeadQuery(leadId);

  if (lead.isPending) return <Spinner />;
  if (lead.isError) {
    const notFound = toApiError(lead.error).status === 404;
    return (
      <EmptyState
        icon={UserX}
        title={notFound ? 'Lead not found' : 'Could not load this lead'}
        description={
          notFound ? 'It may have been deleted, or it belongs to another gym.' : undefined
        }
        action={
          <Link to={ROUTES.app.leads} className={buttonVariants({ variant: 'secondary' })}>
            Back to leads
          </Link>
        }
      />
    );
  }
  return <LeadDetail lead={lead.data} />;
}

function LeadDetail({ lead }: { lead: Lead }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const remove = useDeleteLeadMutation(lead.id);
  const converted = lead.status === 'CONVERTED';
  const close = () => setDialog(null);

  return (
    <>
      <Link
        to={ROUTES.app.leads}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-carbon-900"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Leads
      </Link>
      <PageHeader
        title={lead.fullName}
        description={<LeadStatusBadge status={lead.status} />}
        actions={
          <div className="flex flex-wrap gap-2">
            {!converted && (
              <>
                <Button variant="secondary" onClick={() => setDialog('edit')}>
                  Edit
                </Button>
                <Button variant="secondary" onClick={() => setDialog('status')}>
                  Change status
                </Button>
              </>
            )}
            {user?.role === 'OWNER' && !converted && (
              <Button variant="destructive" onClick={() => setDialog('delete')}>
                Delete
              </Button>
            )}
            {!converted && (
              <Link to={leadConvertPath(lead.id)} className={buttonVariants()}>
                <UserCheck aria-hidden="true" className="h-4 w-4" />
                Convert to member
              </Link>
            )}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card>
          <CardHeader title="Details" />
          <CardBody>
            <dl className="space-y-3 text-sm">
              <Row label="Phone">{formatPhone(lead.phone)}</Row>
              <Row label="Email">{lead.email}</Row>
              <Row label="Source">
                {LEAD_SOURCE_LABEL[lead.source]}
                {lead.sourceDetail && ` · ${lead.sourceDetail}`}
              </Row>
              <Row label="Interested in">{lead.interest}</Row>
              <Row label="Branch">{lead.branchName}</Row>
              <Row label="Added">{formatDate(lead.createdAt)}</Row>
              <Row label="Last contact">
                {lead.lastContactedAt && formatDateTime(lead.lastContactedAt)}
              </Row>
              {lead.status === 'LOST' && <Row label="Lost because">{lead.lostReason}</Row>}
              {lead.convertedMember && (
                <Row label="Member">
                  <Link
                    to={memberProfilePath(lead.convertedMember.id)}
                    className="font-medium text-brand-primary hover:underline"
                  >
                    {lead.convertedMember.memberNumber}
                  </Link>
                  {lead.convertedAt && ` since ${formatDate(lead.convertedAt)}`}
                </Row>
              )}
              <Row label="Notes">
                {lead.notes && <span className="whitespace-pre-line">{lead.notes}</span>}
              </Row>
            </dl>
          </CardBody>
        </Card>

        <FollowUpPanel lead={lead} />
      </div>

      <LeadFormModal open={dialog === 'edit'} lead={lead} onClose={close} />
      <StatusDialog open={dialog === 'status'} lead={lead} onClose={close} />
      <ConfirmDialog
        open={dialog === 'delete'}
        title={`Delete ${lead.fullName}?`}
        description="The lead and its follow-ups are removed for good. To keep the history, mark it Lost instead."
        confirmLabel="Delete lead"
        destructive
        loading={remove.isPending}
        onCancel={close}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => {
              toast.success('Lead deleted');
              navigate(ROUTES.app.leads, { replace: true });
            },
          })
        }
      />
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-carbon-900">{children || '—'}</dd>
    </div>
  );
}
