import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, FormField, Input, Modal, toast } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, toApiError } from '@/lib/api/errors';
import { ROLE_LABEL, STAFF_ROLES, useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';

import { useInviteStaffUserMutation, useUpdateStaffUserMutation } from '../api';
import { SRI_LANKAN_PHONE, normalizeSriLankanPhone } from '../staffDisplay';
import { STAFF_ERROR, type StaffUser } from '../types';

import { Select } from './Select';

const schema = z
  .object({
    fullName: z.string().trim().min(1, 'Name is required').max(100, 'Keep it under 100 characters'),
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    phone: z
      .string()
      .trim()
      .transform((value) => (value ? normalizeSriLankanPhone(value) : ''))
      .refine((value) => !value || SRI_LANKAN_PHONE.test(value), {
        message: 'Enter a Sri Lankan mobile number, e.g. 077 123 4567',
      }),
    role: z.enum(STAFF_ROLES),
    branchIds: z.array(z.string()),
  })
  .refine((values) => values.role === 'OWNER' || values.branchIds.length > 0, {
    path: ['branchIds'],
    message: 'Choose at least one branch',
  });

type FormInput = z.input<typeof schema>;
type Values = z.output<typeof schema>;

interface StaffUserFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Edit this user; omit to invite a new one. */
  staffUser?: StaffUser | null;
}

export function StaffUserFormModal({ open, onClose, staffUser }: StaffUserFormModalProps) {
  // Remount per user so the form starts from that user's values.
  return open ? (
    <StaffUserForm key={staffUser?.id ?? 'new'} onClose={onClose} staffUser={staffUser ?? null} />
  ) : null;
}

function StaffUserForm({
  onClose,
  staffUser,
}: {
  onClose: () => void;
  staffUser: StaffUser | null;
}) {
  const isEdit = staffUser !== null;
  const { user: me } = useAuth();
  const { branches } = useBranch();
  const invite = useInviteStaffUserMutation();
  const update = useUpdateStaffUserMutation();
  const formId = useId();
  const isSelf = isEdit && staffUser.id === me?.id;

  const form = useForm<FormInput, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: staffUser?.fullName ?? '',
      email: staffUser?.email ?? '',
      phone: staffUser?.phone ?? '',
      role: staffUser?.role ?? 'RECEPTIONIST',
      branchIds: staffUser?.branchIds ?? [],
    },
  });
  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = form;
  const role = watch('role');

  function onError(error: unknown) {
    if (applyFieldErrors(form, error)) return;
    const { code } = toApiError(error);
    if (code === STAFF_ERROR.EMAIL_ALREADY_EXISTS) {
      setError(
        'email',
        { message: 'A staff user with this email already exists' },
        { shouldFocus: true },
      );
    } else {
      toast.error(getErrorMessage(error));
    }
  }

  const onSubmit = handleSubmit(({ fullName, email, phone, role: nextRole, branchIds }) => {
    const body = {
      fullName,
      phone: phone || undefined,
      role: nextRole,
      // Owners always cover every branch.
      branchIds: nextRole === 'OWNER' ? [] : branchIds,
    };
    if (isEdit) {
      update.mutate(
        { id: staffUser.id, ...body },
        {
          onSuccess: (saved) => {
            toast.success(`${saved.fullName} updated`);
            onClose();
          },
          onError,
        },
      );
    } else {
      invite.mutate(
        { ...body, email },
        {
          onSuccess: (saved) => {
            toast.success(`Invitation sent to ${saved.email}`);
            onClose();
          },
          onError,
        },
      );
    }
  });

  const pending = invite.isPending || update.isPending;

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? `Edit ${staffUser.fullName}` : 'Invite staff user'}
      description={
        isEdit
          ? undefined
          : 'They will get an email with a link to set their password. The link is valid for 7 days.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {isEdit ? 'Save changes' : 'Send invitation'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => void onSubmit(e)}
        noValidate
        className="flex flex-col gap-4"
      >
        <FormField label="Full name" error={errors.fullName?.message} required>
          <Input autoComplete="off" {...register('fullName')} />
        </FormField>
        <FormField
          label="Email"
          error={errors.email?.message}
          hint={isEdit ? 'Email cannot be changed.' : undefined}
          required
        >
          <Input type="email" autoComplete="off" readOnly={isEdit} {...register('email')} />
        </FormField>
        <FormField label="Mobile number" error={errors.phone?.message} hint="e.g. 077 123 4567">
          <Input type="tel" autoComplete="off" {...register('phone')} />
        </FormField>
        {isSelf ? (
          // Not a disabled select: RHF drops disabled fields' values on submit.
          <p className="text-sm">
            <span className="font-medium text-carbon-900">Role:</span> {ROLE_LABEL[role]}
            <span className="block text-xs text-muted">You can&apos;t change your own role.</span>
          </p>
        ) : (
          <FormField label="Role" error={errors.role?.message} required>
            <Select {...register('role')}>
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </FormField>
        )}

        {role === 'OWNER' ? (
          <p className="text-sm text-muted">Owners have access to every branch.</p>
        ) : (
          <Controller
            control={control}
            name="branchIds"
            render={({ field }) => (
              <fieldset
                className="flex flex-col gap-2"
                aria-describedby={errors.branchIds ? `${formId}-branches-error` : undefined}
              >
                <legend className="mb-1 text-sm font-medium text-carbon-900">
                  Branches <span className="text-danger">*</span>
                </legend>
                {branches.map((branch) => (
                  <label key={branch.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-border text-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary/30"
                      checked={field.value.includes(branch.id)}
                      onChange={(e) =>
                        field.onChange(
                          e.target.checked
                            ? [...field.value, branch.id]
                            : field.value.filter((id) => id !== branch.id),
                        )
                      }
                      onBlur={field.onBlur}
                    />
                    {branch.name}
                  </label>
                ))}
                {errors.branchIds && (
                  <p
                    id={`${formId}-branches-error`}
                    role="alert"
                    className="text-xs font-medium text-danger"
                  >
                    {errors.branchIds.message}
                  </p>
                )}
              </fieldset>
            )}
          />
        )}
      </form>
    </Modal>
  );
}
