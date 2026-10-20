import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { FormProvider, useForm, type Resolver } from 'react-hook-form';

import { Button, FormField, toast } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, toApiError } from '@/lib/api/errors';

import { useUpdateMemberMutation } from '../../api';
import { MEMBER_STATUS_BADGE } from '../../display';
import {
  detailsDefaults,
  memberDetailsSchema,
  toUpdateRequest,
  type MemberDetailsInput,
  type MemberDetailsValues,
} from '../../memberEdit';
import type { Member } from '../../types';
import { useAllowedBranches } from '../../useAllowedBranches';
import { Drawer } from '../Drawer';
import { ContactFields } from '../registration/ContactStep';
import { IdFields } from '../registration/IdentityStep';
import { PersonalStep } from '../registration/PersonalStep';
import { Select } from '../Select';

/** Error codes without fieldErrors that still belong to one field. */
const SERVER_FIELD_ERRORS: Record<string, ['idNumber' | 'email', string]> = {
  ID_NUMBER_ALREADY_EXISTS: ['idNumber', 'Another member is already registered with this ID.'],
  EMAIL_ALREADY_EXISTS: ['email', 'An account already uses this email.'],
  EMAIL_REQUIRED_FOR_PORTAL: ['email', 'This member has portal access, so an email is required.'],
};

interface EditDrawerProps {
  member: Member;
  open: boolean;
  onClose: () => void;
}

/** Personal, contact and ID details plus active/inactive (PUT /members/{id}). */
export function EditDetailsDrawer({ member, open, onClose }: EditDrawerProps) {
  // Remount on open so the form starts from the member's current values.
  return open ? <DetailsForm member={member} onClose={onClose} /> : null;
}

function DetailsForm({ member, onClose }: Omit<EditDrawerProps, 'open'>) {
  const formId = useId();
  const { branches } = useAllowedBranches();
  // The member's own branch stays selectable even if the editor can't pick it.
  const branchOptions = branches.some((b) => b.id === member.homeBranchId)
    ? branches
    : [{ id: member.homeBranchId, name: member.homeBranchName }, ...branches];
  const hasPortal = member.portalAccess !== 'NONE';

  const form = useForm<MemberDetailsInput, unknown, MemberDetailsValues>({
    // @hookform/resolvers 3.x types the resolver by the schema's input only.
    resolver: zodResolver(memberDetailsSchema(hasPortal)) as Resolver<
      MemberDetailsInput,
      unknown,
      MemberDetailsValues
    >,
    defaultValues: detailsDefaults(member),
  });
  const update = useUpdateMemberMutation(member.id);

  function showServerError(error: unknown) {
    const err = toApiError(error);
    const known = SERVER_FIELD_ERRORS[err.code];
    if (known) {
      const [field, message] = known;
      form.setError(field, { type: 'server', message }, { shouldFocus: true });
    } else if (!applyFieldErrors(form, err)) {
      toast.error(getErrorMessage(err));
    }
  }

  const onSubmit = form.handleSubmit((values) =>
    update.mutate(toUpdateRequest(values, member), {
      onSuccess: () => {
        toast.success('Details saved');
        onClose();
      },
      onError: showServerError,
    }),
  );

  return (
    <Drawer
      open
      onClose={onClose}
      title="Edit details"
      description={`${member.firstName} ${member.lastName} · ${member.memberNumber}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={update.isPending}>
            Save details
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id={formId}
          noValidate
          aria-label="Member details"
          className="flex flex-col gap-6"
          onSubmit={(e) => void onSubmit(e)}
        >
          <PersonalStep branches={branchOptions} />
          <ContactFields
            emailRequired={hasPortal}
            emailHint={hasPortal ? 'Used to sign in to the member portal.' : 'Optional.'}
          />
          <IdFields />
          <FormField
            label="Status"
            hint="Archiving is a separate action on the profile."
            error={form.formState.errors.status?.message}
            required
          >
            <Select {...form.register('status')}>
              <option value="ACTIVE">{MEMBER_STATUS_BADGE.ACTIVE.label}</option>
              <option value="INACTIVE">{MEMBER_STATUS_BADGE.INACTIVE.label}</option>
            </Select>
          </FormField>
        </form>
      </FormProvider>
    </Drawer>
  );
}
