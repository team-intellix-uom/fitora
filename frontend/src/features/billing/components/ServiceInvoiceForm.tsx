import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useController, useFieldArray, useForm, type Resolver } from 'react-hook-form';

import { Button, Card, CardBody, CardHeader, FormField, Input } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';
import { formatLKR } from '@/lib/utils/format';

import { useCreateServiceInvoiceMutation } from '../api';
import { DISCOUNT_TYPE_LABEL } from '../labels';
import { todayBusinessDate } from '../lib/dates';
import { computeLine, computeTotals } from '../lib/money';
import { DISCOUNT_TYPES, type Invoice, type MemberRef } from '../types';

import { InvoiceTotals } from './InvoiceTotals';
import { MemberPicker } from './MemberPicker';
import { NativeSelect } from './NativeSelect';
import {
  defaultServiceInvoiceValues,
  emptyLine,
  MAX_LINES,
  serviceInvoiceSchema,
  toCreateRequest,
  type ServiceInvoiceFormValues,
  type ServiceInvoiceValues,
} from './serviceInvoiceSchema';

// @hookform/resolvers 3 types the resolver as input = output; the schema really maps
// form values (member may be null, numbers may be NaN) to the validated request.
const resolver = zodResolver(serviceInvoiceSchema) as unknown as Resolver<
  ServiceInvoiceFormValues,
  unknown,
  ServiceInvoiceValues
>;

export interface ServiceInvoiceFormProps {
  onCreated: (invoice: Invoice) => void;
  onCancel: () => void;
  /** Pre-selected member (e.g. opened from a member profile). Read once, at mount. */
  defaultMember?: MemberRef | null;
}

/** Ad-hoc service invoice (POST /invoices) with a line editor and live totals. */
export function ServiceInvoiceForm({
  onCreated,
  onCancel,
  defaultMember = null,
}: ServiceInvoiceFormProps) {
  const form = useForm<ServiceInvoiceFormValues, unknown, ServiceInvoiceValues>({
    resolver,
    defaultValues: { ...defaultServiceInvoiceValues(todayBusinessDate()), member: defaultMember },
  });
  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  // useController (not <Controller>) so FormField's id/aria wiring reaches the picker.
  const { field: memberField } = useController({ control, name: 'member' });
  const mutation = useCreateServiceInvoiceMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const lines = watch('lines');
  const totals = computeTotals(lines);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      onCreated(await mutation.mutateAsync(toCreateRequest(values)));
    } catch (error) {
      if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
    }
  });

  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-6">
      {formError && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}

      <Card>
        <CardHeader title="Details" />
        <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormField
            label="Member"
            error={errors.member?.message}
            required
            className="sm:col-span-2"
          >
            <MemberPicker
              ref={memberField.ref}
              value={memberField.value}
              onChange={memberField.onChange}
            />
          </FormField>
          <FormField label="Issue date" error={errors.issueDate?.message} required>
            <Input type="date" {...register('issueDate')} />
          </FormField>
          <FormField label="Due date" error={errors.dueDate?.message} required>
            <Input type="date" {...register('dueDate')} />
          </FormField>
          <FormField
            label="Notes"
            error={errors.notes?.message}
            hint="Optional. Printed on the invoice."
            className="sm:col-span-2 lg:col-span-4"
          >
            <Input {...register('notes')} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Lines"
          description="Tax is charged on the amount after discount."
          actions={
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
              disabled={fields.length >= MAX_LINES}
              onClick={() => append(emptyLine())}
            >
              Add line
            </Button>
          }
        />
        <CardBody className="flex flex-col gap-4">
          {errors.lines?.root?.message && (
            <p role="alert" className="text-sm text-danger">
              {errors.lines.root.message}
            </p>
          )}
          {fields.map((field, i) => {
            const e = errors.lines?.[i];
            const line = lines[i];
            const lineTotal = line ? computeLine(line).lineTotal : 0;
            return (
              <fieldset
                key={field.id}
                className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-6 lg:grid-cols-12"
              >
                <legend className="px-1 text-xs font-medium uppercase text-muted">
                  Line {i + 1}
                </legend>
                <FormField
                  label="Description"
                  error={e?.description?.message}
                  required
                  className="sm:col-span-6 lg:col-span-4"
                >
                  <Input {...register(`lines.${i}.description`)} />
                </FormField>
                <FormField
                  label="Qty"
                  error={e?.quantity?.message}
                  required
                  className="sm:col-span-2 lg:col-span-1"
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    {...register(`lines.${i}.quantity`, { valueAsNumber: true })}
                  />
                </FormField>
                <FormField
                  label="Unit price (LKR)"
                  error={e?.unitPrice?.message}
                  required
                  className="sm:col-span-4 lg:col-span-2"
                >
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    {...register(`lines.${i}.unitPrice`, { valueAsNumber: true })}
                  />
                </FormField>
                <FormField
                  label="Discount type"
                  error={e?.discountType?.message}
                  className="sm:col-span-2 lg:col-span-1"
                >
                  <NativeSelect {...register(`lines.${i}.discountType`)}>
                    {DISCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {DISCOUNT_TYPE_LABEL[t]}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField
                  label="Discount"
                  error={e?.discountValue?.message}
                  className="sm:col-span-2 lg:col-span-2"
                >
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    {...register(`lines.${i}.discountValue`, { valueAsNumber: true })}
                  />
                </FormField>
                <FormField
                  label="Tax %"
                  error={e?.taxRate?.message}
                  className="sm:col-span-2 lg:col-span-1"
                >
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="0.01"
                    {...register(`lines.${i}.taxRate`, { valueAsNumber: true })}
                  />
                </FormField>
                <div className="flex items-end justify-between gap-2 sm:col-span-6 lg:col-span-1 lg:flex-col lg:items-end">
                  <p className="text-sm">
                    <span className="sr-only">Line {i + 1} total: </span>
                    <span data-testid={`line-total-${i}`} className="font-medium tabular-nums">
                      {formatLKR(lineTotal)}
                    </span>
                  </p>
                  <Button
                    variant="tertiary"
                    size="icon"
                    aria-label={`Remove line ${i + 1}`}
                    disabled={fields.length === 1}
                    onClick={() => remove(i)}
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </div>
              </fieldset>
            );
          })}
          <InvoiceTotals
            subtotal={totals.subtotal}
            discountTotal={totals.discountTotal}
            taxTotal={totals.taxTotal}
            total={totals.total}
          />
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          Create invoice
        </Button>
      </div>
    </form>
  );
}
