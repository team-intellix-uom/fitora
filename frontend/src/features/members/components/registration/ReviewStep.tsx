import type { ReactNode } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui';
import type { Branch } from '@/lib/branch';
import { formatDate } from '@/lib/utils/date';

import { GENDER_LABEL, ID_TYPE_LABEL, SEVERITY_LABEL } from '../../display';
import { formatPhone, normalizeIdNumber, toE164 } from '../../fieldRules';
import type { RegistrationInput } from '../../registration';
import type { Gender, IdType, Severity } from '../../types';

import { STEPS } from './steps';

const phone = (value: string | undefined) => {
  if (!value) return '—';
  const e164 = toE164(value);
  return e164 ? formatPhone(e164) : value;
};
const orDash = (value: string | null | undefined) => value?.trim() || '—';
const label = <K extends string>(labels: Record<K, string>, value: string) =>
  value in labels ? labels[value as K] : '—';

interface ReviewStepProps {
  branches: Branch[];
  photo: File | null;
  onEdit: (step: number) => void;
}

export function ReviewStep({ branches, photo, onEdit }: ReviewStepProps) {
  const { control } = useFormContext<RegistrationInput>();
  const v = useWatch({ control });
  const address = [v.address?.line1, v.address?.line2, v.address?.city, v.address?.postalCode]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');

  return (
    <div className="flex flex-col gap-4">
      <Section step={0} onEdit={onEdit}>
        <Item term="Name">
          {orDash(`${v.firstName ?? ''} ${v.lastName ?? ''}`)}
          {v.preferredName?.trim() && ` (${v.preferredName.trim()})`}
        </Item>
        <Item term="Gender">{label<Gender>(GENDER_LABEL, v.gender ?? '')}</Item>
        <Item term="Date of birth">{v.dateOfBirth ? formatDate(v.dateOfBirth) : '—'}</Item>
        <Item term="Home branch">{branches.find((b) => b.id === v.homeBranchId)?.name ?? '—'}</Item>
        <Item term="Joined on">{v.joinedOn ? formatDate(v.joinedOn) : 'Today'}</Item>
      </Section>

      <Section step={1} onEdit={onEdit}>
        <Item term="Mobile phone">{phone(v.phone)}</Item>
        <Item term="Email">{orDash(v.email)}</Item>
        <Item term="Address">{address || '—'}</Item>
        <Item term="Portal access">
          {v.createPortalAccess ? `Invitation will be emailed to ${orDash(v.email)}` : 'No'}
        </Item>
      </Section>

      <Section step={2} onEdit={onEdit}>
        {(v.emergencyContacts ?? []).map((c, i) => (
          <Item key={i} term={`${orDash(c?.name)} (${orDash(c?.relationship)})`}>
            {phone(c?.phone)}
            {c?.alternatePhone?.trim() && `, ${phone(c.alternatePhone)}`}
          </Item>
        ))}
      </Section>

      <Section step={3} onEdit={onEdit}>
        {(v.healthWarnings ?? []).length === 0 ? (
          <Item term="Warnings">None</Item>
        ) : (
          (v.healthWarnings ?? []).map((w, i) => (
            <Item
              key={i}
              term={`${orDash(w?.condition)} · ${label<Severity>(SEVERITY_LABEL, w?.severity ?? '')}`}
            >
              {orDash(w?.notes)}
            </Item>
          ))
        )}
      </Section>

      <Section step={4} onEdit={onEdit}>
        <Item term={label<IdType>(ID_TYPE_LABEL, v.idType ?? '')}>
          {v.idNumber ? normalizeIdNumber(v.idNumber) : '—'}
        </Item>
        <Item term="Photo">{photo ? photo.name : 'No photo (it can be added later)'}</Item>
      </Section>
    </div>
  );
}

function Section({
  step,
  onEdit,
  children,
}: {
  step: number;
  onEdit: (step: number) => void;
  children: ReactNode;
}) {
  const title = STEPS[step]?.title ?? '';
  return (
    <section aria-label={title} className="rounded-lg border border-border p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-carbon-900">{title}</h3>
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          aria-label={`Edit ${title.toLowerCase()}`}
          onClick={() => onEdit(step)}
        >
          Edit
        </Button>
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[minmax(0,12rem)_1fr]">
        {children}
      </dl>
    </section>
  );
}

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{term}</dt>
      <dd className="text-carbon-900">{children}</dd>
    </>
  );
}
