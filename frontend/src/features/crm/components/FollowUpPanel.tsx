import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, CheckCircle2, MessageSquarePlus } from 'lucide-react';
import { forwardRef, useId, useState, type ComponentProps, type FormEvent } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Modal,
  Select,
  Spinner,
  toast,
} from '@/components/ui';
import { formatDateTime } from '@/lib/utils/date';

import {
  useCancelFollowUpMutation,
  useCompleteFollowUpMutation,
  useCreateFollowUpMutation,
  useFollowUpsQuery,
  useRescheduleFollowUpMutation,
} from '../api';
import { CHANNEL_LABEL, FOLLOW_UP_STATUS_LABEL, OUTCOME_LABEL, isOpenStatus } from '../display';
import { colomboLocalToIso, isoToColomboLocal } from '../fieldRules';
import { showServerErrors } from '../formErrors';
import {
  completeSchema,
  emptyCompletion,
  emptyFollowUp,
  followUpSchema,
  toCompleteRequest,
  toFollowUpRequest,
  type CompleteFormInput,
  type FollowUpFormInput,
} from '../schemas';
import { FOLLOW_UP_CHANNELS, FOLLOW_UP_OUTCOMES, type FollowUp, type Lead } from '../types';

import { Textarea } from './Textarea';

type Dialog =
  | { kind: 'new'; action: 'SCHEDULE' | 'LOG' }
  | { kind: 'complete' | 'reschedule' | 'cancel'; followUp: FollowUp }
  | null;

/** The lead's follow-ups: scheduled ones first, then history. Writes need an open lead. */
export function FollowUpPanel({ lead }: { lead: Lead }) {
  const followUps = useFollowUpsQuery(lead.id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const cancel = useCancelFollowUpMutation(lead.id);
  const open = isOpenStatus(lead.status);
  const close = () => setDialog(null);

  return (
    <Card>
      <CardHeader
        title="Follow-ups"
        description={open ? undefined : 'This lead is closed, so follow-ups are read-only.'}
        actions={
          open && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setDialog({ kind: 'new', action: 'LOG' })}
              >
                <MessageSquarePlus aria-hidden="true" className="h-4 w-4" />
                Log contact
              </Button>
              <Button size="sm" onClick={() => setDialog({ kind: 'new', action: 'SCHEDULE' })}>
                <CalendarClock aria-hidden="true" className="h-4 w-4" />
                Schedule
              </Button>
            </div>
          )
        }
      />
      <CardBody>
        {followUps.isPending ? (
          <Spinner />
        ) : !followUps.data?.length ? (
          <EmptyState
            icon={CalendarClock}
            title="No follow-ups yet"
            description={open ? 'Schedule a call or log a contact you already made.' : undefined}
          />
        ) : (
          <ul aria-label="Follow-ups" className="divide-y divide-border">
            {followUps.data.map((f) => (
              <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-carbon-900">
                    {CHANNEL_LABEL[f.channel]}
                    <span className="font-normal text-muted">
                      {f.status === 'SCHEDULED'
                        ? `due ${formatDateTime(f.dueAt)}`
                        : f.status === 'DONE'
                          ? formatDateTime(f.completedAt)
                          : `was due ${formatDateTime(f.dueAt)}`}
                    </span>
                    {f.overdue ? (
                      <Badge variant="expired">Overdue</Badge>
                    ) : (
                      <Badge variant={f.status === 'SCHEDULED' ? 'pending' : 'neutral'}>
                        {f.outcome ? OUTCOME_LABEL[f.outcome] : FOLLOW_UP_STATUS_LABEL[f.status]}
                      </Badge>
                    )}
                  </p>
                  {f.notes && <p className="mt-1 whitespace-pre-line text-muted">{f.notes}</p>}
                </div>
                {open && f.status === 'SCHEDULED' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setDialog({ kind: 'complete', followUp: f })}>
                      <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                      Done
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setDialog({ kind: 'reschedule', followUp: f })}
                    >
                      Reschedule
                    </Button>
                    <Button
                      size="sm"
                      variant="tertiary"
                      onClick={() => setDialog({ kind: 'cancel', followUp: f })}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>

      {dialog?.kind === 'new' && <NewFollowUpModal lead={lead} action={dialog.action} onClose={close} />}
      {dialog?.kind === 'complete' && (
        <CompleteModal lead={lead} followUp={dialog.followUp} onClose={close} />
      )}
      {dialog?.kind === 'reschedule' && (
        <RescheduleModal lead={lead} followUp={dialog.followUp} onClose={close} />
      )}
      <ConfirmDialog
        open={dialog?.kind === 'cancel'}
        title="Cancel this follow-up?"
        description="It stays in the history as cancelled."
        confirmLabel="Cancel follow-up"
        cancelLabel="Keep it"
        destructive
        loading={cancel.isPending}
        onCancel={close}
        onConfirm={() =>
          dialog?.kind === 'cancel' &&
          cancel.mutate(dialog.followUp.id, {
            onSuccess: () => {
              toast.success('Follow-up cancelled');
              close();
            },
          })
        }
      />
    </Card>
  );
}

const ChannelSelect = forwardRef<HTMLSelectElement, ComponentProps<typeof Select>>(
  function ChannelSelect(props, ref) {
  return (
    <Select ref={ref} {...props}>
      {FOLLOW_UP_CHANNELS.map((c) => (
        <option key={c} value={c}>
          {CHANNEL_LABEL[c]}
        </option>
      ))}
    </Select>
  );
});

const OutcomeSelect = forwardRef<HTMLSelectElement, ComponentProps<typeof Select>>(
  function OutcomeSelect(props, ref) {
  return (
    <Select ref={ref} {...props}>
      <option value="">Choose…</option>
      {FOLLOW_UP_OUTCOMES.map((o) => (
        <option key={o} value={o}>
          {OUTCOME_LABEL[o]}
        </option>
      ))}
    </Select>
  );
});

interface ModalProps {
  lead: Lead;
  onClose: () => void;
}

function Footer({ formId, pending, label, onClose }: { formId: string; pending: boolean; label: string; onClose: () => void }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose} disabled={pending}>
        Close
      </Button>
      <Button type="submit" form={formId} loading={pending}>
        {label}
      </Button>
    </>
  );
}

function NewFollowUpModal({ lead, action, onClose }: ModalProps & { action: 'SCHEDULE' | 'LOG' }) {
  const formId = useId();
  type Values = Parameters<typeof toFollowUpRequest>[0];
  const form = useForm<FollowUpFormInput, unknown, Values>({
    resolver: zodResolver(followUpSchema) as Resolver<FollowUpFormInput, unknown, Values>,
    defaultValues: emptyFollowUp(action),
  });
  const create = useCreateFollowUpMutation(lead.id);
  const { errors } = form.formState;
  const schedule = action === 'SCHEDULE';

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(toFollowUpRequest(values), {
      onSuccess: () => {
        toast.success(schedule ? 'Follow-up scheduled' : 'Contact logged');
        onClose();
      },
      onError: (error) => showServerErrors(form, error),
    }),
  );

  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title={schedule ? 'Schedule a follow-up' : 'Log a contact'}
      description={lead.fullName}
      footer={
        <Footer
          formId={formId}
          pending={create.isPending}
          label={schedule ? 'Schedule' : 'Log'}
          onClose={onClose}
        />
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="space-y-4">
        <FormField label="How" required error={errors.channel?.message}>
          <ChannelSelect {...form.register('channel')} />
        </FormField>
        {schedule ? (
          <FormField label="When" required error={errors.dueAt?.message}>
            <Input type="datetime-local" {...form.register('dueAt')} />
          </FormField>
        ) : (
          <FormField label="Outcome" required error={errors.outcome?.message}>
            <OutcomeSelect {...form.register('outcome')} />
          </FormField>
        )}
        <FormField label="Notes" error={errors.notes?.message}>
          <Textarea {...form.register('notes')} />
        </FormField>
      </form>
    </Modal>
  );
}

function CompleteModal({ lead, followUp, onClose }: ModalProps & { followUp: FollowUp }) {
  const formId = useId();
  type Values = Parameters<typeof toCompleteRequest>[0];
  const form = useForm<CompleteFormInput, unknown, Values>({
    resolver: zodResolver(completeSchema) as Resolver<CompleteFormInput, unknown, Values>,
    defaultValues: emptyCompletion(),
  });
  const complete = useCompleteFollowUpMutation(lead.id);
  const { errors } = form.formState;
  const scheduleNext = form.watch('scheduleNext');

  const onSubmit = form.handleSubmit((values) =>
    complete.mutate(
      { followUpId: followUp.id, body: toCompleteRequest(values) },
      {
        onSuccess: (result) => {
          toast.success(result.next ? 'Done, next follow-up scheduled' : 'Follow-up done');
          onClose();
        },
        onError: (error) =>
          showServerErrors(form, error, { 'next.channel': 'nextChannel', 'next.dueAt': 'nextDueAt' }),
      },
    ),
  );

  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title="Follow-up done"
      description={`${CHANNEL_LABEL[followUp.channel]} with ${lead.fullName}`}
      footer={<Footer formId={formId} pending={complete.isPending} label="Save" onClose={onClose} />}
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="space-y-4">
        <FormField label="Outcome" required error={errors.outcome?.message}>
          <OutcomeSelect {...form.register('outcome')} />
        </FormField>
        <FormField label="Notes" error={errors.notes?.message}>
          <Textarea {...form.register('notes')} />
        </FormField>
        <Checkbox label="Schedule the next follow-up" {...form.register('scheduleNext')} />
        {scheduleNext && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="How" required error={errors.nextChannel?.message}>
              <ChannelSelect {...form.register('nextChannel')} />
            </FormField>
            <FormField label="When" required error={errors.nextDueAt?.message}>
              <Input type="datetime-local" {...form.register('nextDueAt')} />
            </FormField>
          </div>
        )}
      </form>
    </Modal>
  );
}

function RescheduleModal({ lead, followUp, onClose }: ModalProps & { followUp: FollowUp }) {
  const formId = useId();
  const [dueAt, setDueAt] = useState(followUp.dueAt ? isoToColomboLocal(followUp.dueAt) : '');
  const [error, setError] = useState<string>();
  const reschedule = useRescheduleFollowUpMutation(lead.id);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dueAt) {
      setError('Choose a date and time');
      return;
    }
    reschedule.mutate(
      { followUpId: followUp.id, body: { dueAt: colomboLocalToIso(dueAt) } },
      {
        onSuccess: () => {
          toast.success('Follow-up moved');
          onClose();
        },
        onError: (err) =>
          showServerErrors({ setError: (_field, e) => setError(e.message) }, err),
      },
    );
  }

  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title="Reschedule"
      description={`${CHANNEL_LABEL[followUp.channel]} with ${lead.fullName}`}
      footer={<Footer formId={formId} pending={reschedule.isPending} label="Move" onClose={onClose} />}
    >
      <form id={formId} noValidate onSubmit={onSubmit}>
        <FormField label="New date and time" required error={error}>
          <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
