import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, FormField, Modal, toast, WarningBanner } from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';

import { useBookMemberMutation } from '../api';
import { ELIGIBILITY_LABEL, ELIGIBILITY_MESSAGE, isEligibilityCode } from '../labels';
import { formatDay } from '../lib/dates';
import { CLASSES_ERROR_CODES, type ClassSession } from '../types';

import { MemberPicker } from './MemberPicker';

const bookingSchema = z.object({
  member: z
    .object({ id: z.string(), memberNumber: z.string(), fullName: z.string() })
    .nullable()
    .refine((m): boolean => m !== null, 'Choose a member'),
});
type BookingFormValues = z.infer<typeof bookingSchema>;

export interface BookMemberDialogProps {
  session: ClassSession;
  onClose: () => void;
}

/** Book a member, or put them on the waitlist when the class is full. Mount it to open it. */
export function BookMemberDialog({ session, onClose }: BookMemberDialogProps) {
  const formId = useId();
  const book = useBookMemberMutation();
  const [failure, setFailure] = useState<{ title: string; message: string } | null>(null);
  const { control, handleSubmit, setError } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingSchema),
    defaultValues: { member: null },
  });
  const full = session.spotsLeft === 0;

  function showError(error: unknown) {
    const code = isApiError(error) ? error.code : undefined;
    if (isEligibilityCode(code))
      setFailure({ title: ELIGIBILITY_LABEL[code], message: ELIGIBILITY_MESSAGE[code] });
    else if (code === CLASSES_ERROR_CODES.alreadyBooked)
      setError('member', { message: getErrorMessage(error) });
    else setFailure({ title: 'Could not book the member', message: getErrorMessage(error) });
  }

  const onSubmit = handleSubmit(({ member }) => {
    if (!member) return;
    setFailure(null);
    book.mutate(
      { sessionId: session.id, memberId: member.id },
      {
        onSuccess: (booking) => {
          // The answer decides: the last spot may have gone while the dialog was open.
          toast.success(
            booking.status === 'WAITLISTED'
              ? `${booking.member.fullName} is number ${booking.waitlistPosition} on the waitlist`
              : `${booking.member.fullName} booked`,
          );
          onClose();
        },
        onError: showError,
      },
    );
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Book member"
      description={`${session.classType.name} · ${formatDay(session.date)}, ${session.startTime}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={book.isPending}>
            {full ? 'Add to waitlist' : 'Book'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {full && (
          <WarningBanner title="This class is full">
            The member joins the waitlist as number {session.waitlistCount + 1}.
          </WarningBanner>
        )}
        {failure && (
          <WarningBanner variant="danger" title={failure.title}>
            {failure.message}
          </WarningBanner>
        )}
        <Controller
          control={control}
          name="member"
          render={({ field, fieldState }) => (
            <FormField label="Member" required error={fieldState.error?.message}>
              <MemberPicker
                ref={field.ref}
                value={field.value}
                onChange={(member) => {
                  field.onChange(member);
                  setFailure(null); // it was about the previous member
                }}
              />
            </FormField>
          )}
        />
      </form>
    </Modal>
  );
}
