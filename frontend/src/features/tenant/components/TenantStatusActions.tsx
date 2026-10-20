import { useId, useState } from 'react';

import { Button, ConfirmDialog, toast } from '@/components/ui';
import { hasFieldErrors } from '@/lib/api/errors';

import { useChangeTenantStatusMutation } from '../api';
import { STATUS_ACTIONS, STATUS_ACTION_COPY, needsReason } from '../display';
import { REASON_MAX, statusReasonSchema } from '../schemas';
import type { TenantDetail, TenantStatusAction } from '../types';

import { Textarea } from './Textarea';

/** Suspend / Activate / Cancel for one tenant, each behind a ConfirmDialog. */
export function TenantStatusActions({ tenant }: { tenant: TenantDetail }) {
  const change = useChangeTenantStatusMutation(tenant.id);
  const [action, setAction] = useState<TenantStatusAction | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const reasonId = useId();

  const actions = STATUS_ACTIONS[tenant.status];
  if (actions.length === 0) return null;

  const open = (next: TenantStatusAction) => {
    setAction(next);
    setReason('');
    setReasonError(undefined);
  };
  const close = () => setAction(null);

  const confirm = () => {
    if (!action) return;
    let body: { action: TenantStatusAction; reason?: string } = { action };
    if (needsReason(action)) {
      const parsed = statusReasonSchema.safeParse(reason);
      if (!parsed.success) {
        setReasonError(parsed.error.issues[0]?.message);
        return;
      }
      body = { action, reason: parsed.data };
    }
    change.mutate(body, {
      onSuccess: () => {
        toast.success(STATUS_ACTION_COPY[action].done);
        close();
      },
      onError: (error) => {
        if (hasFieldErrors(error)) setReasonError(error.fieldErrors[0]?.message);
        else close();
      },
    });
  };

  const copy = action ? STATUS_ACTION_COPY[action] : null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button
            key={a}
            variant={STATUS_ACTION_COPY[a].destructive ? 'secondary' : 'primary'}
            onClick={() => open(a)}
          >
            {STATUS_ACTION_COPY[a].label}
          </Button>
        ))}
      </div>

      <ConfirmDialog
        open={!!action}
        title={copy?.title ?? ''}
        description={
          action && copy ? (
            <>
              <span className="block">
                <strong className="font-medium text-carbon-900">{tenant.name}</strong>:{' '}
                {copy.description}
              </span>
              {needsReason(action) && (
                <span className="mt-4 flex flex-col gap-1.5">
                  <label htmlFor={reasonId} className="text-sm font-medium text-carbon-900">
                    Reason <span className="text-danger">*</span>
                  </label>
                  <Textarea
                    id={reasonId}
                    value={reason}
                    maxLength={REASON_MAX}
                    invalid={!!reasonError}
                    aria-describedby={reasonError ? `${reasonId}-error` : undefined}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setReasonError(undefined);
                    }}
                  />
                  {reasonError && (
                    <span
                      id={`${reasonId}-error`}
                      role="alert"
                      className="text-xs font-medium text-danger"
                    >
                      {reasonError}
                    </span>
                  )}
                </span>
              )}
            </>
          ) : undefined
        }
        confirmLabel={copy?.label ?? 'Confirm'}
        cancelLabel="Keep as is"
        destructive={copy?.destructive}
        loading={change.isPending}
        onConfirm={confirm}
        onCancel={close}
      />
    </>
  );
}
