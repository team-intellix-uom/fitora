import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Modal, Select, toast } from '@/components/ui';
import { applyFieldErrors } from '@/lib/api/errors';

import { useChangeTenantPlanMutation } from '../api';
import { PLAN_LABEL } from '../display';
import { changePlanSchema, type ChangePlanForm } from '../schemas';
import { PLAN_CODES, type TenantDetail } from '../types';

import { Textarea } from './Textarea';

interface ChangePlanDialogProps {
  gym: TenantDetail;
  open: boolean;
  onClose: () => void;
}

/**
 * PATCH /platform/tenants/{id}/plan (FR-TEN-08): a new plan and a reason, kept in the gym's
 * status history. The status and subscription dates stay as they are.
 */
export function ChangePlanDialog({ open, ...rest }: ChangePlanDialogProps) {
  // Remount on open so the form starts from the gym's current plan.
  return open ? <PlanForm {...rest} /> : null;
}

function PlanForm({ gym, onClose }: Omit<ChangePlanDialogProps, 'open'>) {
  const formId = useId();
  const change = useChangeTenantPlanMutation(gym.id);
  const form = useForm<ChangePlanForm>({
    resolver: zodResolver(changePlanSchema),
    defaultValues: { plan: gym.plan, reason: '' },
  });
  // The same plan again would be a no-op, so there is nothing to save until it differs.
  const unchanged = form.watch('plan') === gym.plan;

  const onSubmit = form.handleSubmit((values) =>
    change.mutate(values, {
      onSuccess: (saved) => {
        toast.success(`${saved.name} is now on the ${PLAN_LABEL[saved.plan]} plan`);
        onClose();
      },
      onError: (error) => {
        // Field errors stay inline; otherwise (e.g. 422 TENANT_CANCELLED) the global handler
        // has shown a toast already, and the page reloads the gym.
        if (!applyFieldErrors(form, error)) onClose();
      },
    }),
  );

  return (
    <Modal
      open
      onClose={change.isPending ? () => undefined : onClose}
      title={`Change plan of ${gym.name}`}
      description={`Currently on ${PLAN_LABEL[gym.plan]}. The status and subscription dates stay as they are.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={change.isPending}>
            Go back
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={change.isPending}
            disabled={unchanged}
          >
            Change plan
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="space-y-4">
        <FormField
          label="New plan"
          required
          hint={unchanged ? 'Choose a different plan.' : undefined}
          error={form.formState.errors.plan?.message}
        >
          <Select {...form.register('plan')}>
            {PLAN_CODES.map((plan) => (
              <option key={plan} value={plan}>
                {plan === gym.plan ? `${PLAN_LABEL[plan]} (current)` : PLAN_LABEL[plan]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Reason"
          required
          hint="Kept in the gym's status history."
          error={form.formState.errors.reason?.message}
        >
          <Textarea {...form.register('reason')} />
        </FormField>
      </form>
    </Modal>
  );
}
