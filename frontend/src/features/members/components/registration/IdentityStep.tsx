import { useFormContext, useWatch } from 'react-hook-form';

import { FormField, Input } from '@/components/ui';

import { ID_TYPE_LABEL } from '../../display';
import type { MemberDetailsFields } from '../../registration';
import { ID_TYPES, type IdType } from '../../types';
import { PhotoPicker } from '../PhotoPicker';
import { Select } from '../Select';

const ID_HINT: Record<IdType, string> = {
  NIC: 'Old: 9 digits + V or X (e.g. 941234567V). New: 12 digits.',
  PASSPORT: '6–9 letters or digits, e.g. N1234567.',
  DRIVING_LICENCE: 'A letter and 7 digits, e.g. B1234567.',
};

/** ID type and number; shared by the wizard and the "Edit details" drawer. */
export function IdFields() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<MemberDetailsFields>();
  const idType = useWatch({ control, name: 'idType' });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="ID type" error={errors.idType?.message} required>
        <Select {...register('idType')}>
          {ID_TYPES.map((t) => (
            <option key={t} value={t}>
              {ID_TYPE_LABEL[t]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        label="ID number"
        hint={idType in ID_HINT ? ID_HINT[idType as IdType] : undefined}
        error={errors.idNumber?.message}
        required
      >
        <Input autoComplete="off" className="uppercase" {...register('idNumber')} />
      </FormField>
    </div>
  );
}

interface IdentityStepProps {
  photo: File | null;
  onPhotoChange: (file: File | null) => void;
}

export function IdentityStep({ photo, onPhotoChange }: IdentityStepProps) {
  return (
    <div className="flex flex-col gap-6">
      <IdFields />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-carbon-900">Photo</legend>
        <PhotoPicker value={photo} onChange={onPhotoChange} />
      </fieldset>
    </div>
  );
}
