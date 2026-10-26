import { useFormContext } from 'react-hook-form';

import { FormField, Input } from '@/components/ui';
import type { Branch } from '@/lib/branch';

import { GENDER_LABEL } from '../../display';
import { todayInColombo } from '../../fieldRules';
import type { MemberDetailsFields } from '../../registration';
import { GENDERS } from '../../types';
import { Select } from '../Select';

export function PersonalStep({ branches }: { branches: Branch[] }) {
  const {
    register,
    formState: { errors },
  } = useFormContext<MemberDetailsFields>();
  const today = todayInColombo();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="First name" error={errors.firstName?.message} required>
        <Input autoComplete="off" {...register('firstName')} />
      </FormField>
      <FormField label="Last name" error={errors.lastName?.message} required>
        <Input autoComplete="off" {...register('lastName')} />
      </FormField>
      <FormField
        label="Preferred name"
        hint="What the member likes to be called, if different."
        error={errors.preferredName?.message}
      >
        <Input autoComplete="off" {...register('preferredName')} />
      </FormField>
      <FormField label="Gender" error={errors.gender?.message} required>
        <Select {...register('gender')}>
          <option value="">Choose…</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>
              {GENDER_LABEL[g]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="Date of birth" error={errors.dateOfBirth?.message} required>
        <Input type="date" max={today} {...register('dateOfBirth')} />
      </FormField>
      <FormField label="Home branch" error={errors.homeBranchId?.message} required>
        <Select {...register('homeBranchId')}>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="Joined on" hint="Defaults to today." error={errors.joinedOn?.message}>
        <Input type="date" max={today} {...register('joinedOn')} />
      </FormField>
    </div>
  );
}
