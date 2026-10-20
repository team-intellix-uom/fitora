import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { FormProvider, useForm, type Resolver } from 'react-hook-form';

import { Button, toast } from '@/components/ui';
import { applyFieldErrors } from '@/lib/api/errors';

import { useReplaceEmergencyContactsMutation, useReplaceHealthWarningsMutation } from '../../api';
import {
  contactsDefaults,
  emergencyContactsSchema,
  healthWarningsSchema,
  warningsDefaults,
  type EmergencyContactsInput,
  type EmergencyContactsValues,
  type HealthWarningsInput,
  type HealthWarningsValues,
} from '../../memberEdit';
import { toEmergencyContactsRequest, toHealthWarningsRequest } from '../../registration';
import type { Member } from '../../types';
import { Drawer } from '../Drawer';
import { EmergencyContactsStep } from '../registration/EmergencyContactsStep';
import { HealthWarningsStep } from '../registration/HealthWarningsStep';

interface EditDrawerProps {
  member: Member;
  open: boolean;
  onClose: () => void;
}

function DrawerFooter({
  formId,
  saving,
  label,
  onClose,
}: {
  formId: string;
  saving: boolean;
  label: string;
  onClose: () => void;
}) {
  return (
    <>
      <Button variant="secondary" onClick={onClose} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" form={formId} loading={saving}>
        {label}
      </Button>
    </>
  );
}

// ---------------------------------------------------------------------------
// Emergency contacts (PUT /members/{id}/emergency-contacts)
// ---------------------------------------------------------------------------

export function EditEmergencyContactsDrawer({ member, open, onClose }: EditDrawerProps) {
  return open ? <ContactsForm member={member} onClose={onClose} /> : null;
}

function ContactsForm({ member, onClose }: Omit<EditDrawerProps, 'open'>) {
  const formId = useId();
  const form = useForm<EmergencyContactsInput, unknown, EmergencyContactsValues>({
    resolver: zodResolver(emergencyContactsSchema),
    defaultValues: contactsDefaults(member),
  });
  const save = useReplaceEmergencyContactsMutation(member.id);

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(toEmergencyContactsRequest(values.emergencyContacts), {
      onSuccess: () => {
        toast.success('Emergency contacts saved');
        onClose();
      },
      onError: (err) => applyFieldErrors(form, err),
    }),
  );

  return (
    <Drawer
      open
      onClose={onClose}
      title="Emergency contacts"
      description="At least one person to call in an emergency."
      footer={
        <DrawerFooter
          formId={formId}
          saving={save.isPending}
          label="Save contacts"
          onClose={onClose}
        />
      }
    >
      <FormProvider {...form}>
        <form
          id={formId}
          noValidate
          aria-label="Emergency contacts"
          onSubmit={(e) => void onSubmit(e)}
        >
          <EmergencyContactsStep />
        </form>
      </FormProvider>
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Health warnings (PUT /members/{id}/health-warnings)
// ---------------------------------------------------------------------------

export function EditHealthWarningsDrawer({ member, open, onClose }: EditDrawerProps) {
  return open ? <WarningsForm member={member} onClose={onClose} /> : null;
}

function WarningsForm({ member, onClose }: Omit<EditDrawerProps, 'open'>) {
  const formId = useId();
  const form = useForm<HealthWarningsInput, unknown, HealthWarningsValues>({
    resolver: zodResolver(healthWarningsSchema) as Resolver<
      HealthWarningsInput,
      unknown,
      HealthWarningsValues
    >,
    defaultValues: warningsDefaults(member),
  });
  const save = useReplaceHealthWarningsMutation(member.id);

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(toHealthWarningsRequest(values.healthWarnings), {
      onSuccess: () => {
        toast.success('Health warnings saved');
        onClose();
      },
      onError: (err) => applyFieldErrors(form, err),
    }),
  );

  return (
    <Drawer
      open
      onClose={onClose}
      title="Health warnings"
      description="Untick “Still active” when a condition no longer applies; it stays as history."
      footer={
        <DrawerFooter
          formId={formId}
          saving={save.isPending}
          label="Save warnings"
          onClose={onClose}
        />
      }
    >
      <FormProvider {...form}>
        <form
          id={formId}
          noValidate
          aria-label="Health warnings"
          onSubmit={(e) => void onSubmit(e)}
        >
          <HealthWarningsStep editing />
        </form>
      </FormProvider>
    </Drawer>
  );
}
