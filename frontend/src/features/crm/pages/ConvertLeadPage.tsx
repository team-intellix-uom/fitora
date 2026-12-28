import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Plus, Trash2, UserX } from 'lucide-react';
import type { ReactNode } from 'react';
import { useFieldArray, useForm, type Resolver } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  FormField,
  Input,
  Select,
  Spinner,
  buttonVariants,
  toast,
} from '@/components/ui';
import { memberProfilePath } from '@/features/members';
import { toApiError } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';

import { useConvertLeadMutation, useLeadQuery } from '../api';
import { GENDER_LABEL, ID_TYPE_LABEL } from '../display';
import { todayInColombo } from '../fieldRules';
import { showServerErrors } from '../formErrors';
import { leadPath } from '../paths';
import {
  convertDefaults,
  convertSchema,
  toConvertRequest,
  type ConvertFormInput,
  type ConvertFormValues,
} from '../schemas';
import { GENDERS, ID_TYPES, type Lead } from '../types';

export default function ConvertLeadPage() {
  const { leadId } = useParams<{ leadId: string }>();
  const lead = useLeadQuery(leadId);

  if (lead.isPending) return <Spinner />;
  // Any lead but a converted one (a lost lead who comes back can join).
  if (lead.isError || lead.data.status === 'CONVERTED') {
    return (
      <EmptyState
        icon={UserX}
        title={lead.isError ? 'Lead not found' : 'This lead is already a member'}
        description={
          lead.isError ? 'It may have been deleted, or it belongs to another gym.' : undefined
        }
        action={
          lead.data?.convertedMember ? (
            <Link
              to={memberProfilePath(lead.data.convertedMember.id)}
              className={buttonVariants()}
            >
              Open member {lead.data.convertedMember.memberNumber}
            </Link>
          ) : (
            <Link
              to={lead.data ? leadPath(lead.data.id) : ROUTES.app.leads}
              className={buttonVariants({ variant: 'secondary' })}
            >
              Back
            </Link>
          )
        }
      />
    );
  }
  return <ConvertForm lead={lead.data} />;
}

function ConvertForm({ lead }: { lead: Lead }) {
  const navigate = useNavigate();
  const { branches } = useBranch();
  const form = useForm<ConvertFormInput, unknown, ConvertFormValues>({
    resolver: zodResolver(convertSchema) as Resolver<ConvertFormInput, unknown, ConvertFormValues>,
    defaultValues: convertDefaults(lead),
  });
  const contacts = useFieldArray({ control: form.control, name: 'emergencyContacts' });
  const convert = useConvertLeadMutation(lead.id);
  const { errors } = form.formState;
  const idClash = errors.idNumber?.type === 'server' && form.getValues('idNumber');
  const branchOptions = branches.some((b) => b.id === lead.branchId)
    ? branches
    : [{ id: lead.branchId, name: lead.branchName ?? 'Lead branch' }, ...branches];

  const onSubmit = form.handleSubmit((values) =>
    convert.mutate(toConvertRequest(values), {
      onSuccess: ({ member }) => {
        toast.success(`${member.fullName} is now member ${member.memberNumber}`);
        navigate(memberProfilePath(member.id), { replace: true });
      },
      onError: (error) => {
        if (toApiError(error).code === 'LEAD_ALREADY_CONVERTED') {
          toast.error('This lead was already converted.');
          navigate(leadPath(lead.id), { replace: true });
          return;
        }
        showServerErrors(form, error);
      },
    }),
  );

  return (
    <>
      <Link
        to={leadPath(lead.id)}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-carbon-900"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {lead.fullName}
      </Link>
      <PageHeader
        title="Convert to member"
        description="Filled in from the lead. Add what a member record needs, then register."
      />

      <form noValidate onSubmit={onSubmit} aria-label="Convert to member" className="space-y-6">
        <Section title="Personal">
          <FormField label="First name" required error={errors.firstName?.message}>
            <Input {...form.register('firstName')} />
          </FormField>
          <FormField label="Last name" required error={errors.lastName?.message}>
            <Input {...form.register('lastName')} />
          </FormField>
          <FormField label="Preferred name" error={errors.preferredName?.message}>
            <Input {...form.register('preferredName')} />
          </FormField>
          <FormField label="Gender" required error={errors.gender?.message}>
            <Select {...form.register('gender')}>
              <option value="">Choose…</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {GENDER_LABEL[g]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Date of birth" required error={errors.dateOfBirth?.message}>
            <Input type="date" max={todayInColombo()} {...form.register('dateOfBirth')} />
          </FormField>
        </Section>

        <Section title="Contact">
          <FormField label="Phone" required error={errors.phone?.message}>
            <Input type="tel" {...form.register('phone')} />
          </FormField>
          <FormField label="Email" error={errors.email?.message}>
            <Input type="email" {...form.register('email')} />
          </FormField>
          <FormField label="Address" required error={errors.address?.line1?.message}>
            <Input {...form.register('address.line1')} />
          </FormField>
          <FormField label="Address line 2" error={errors.address?.line2?.message}>
            <Input {...form.register('address.line2')} />
          </FormField>
          <FormField label="City" required error={errors.address?.city?.message}>
            <Input {...form.register('address.city')} />
          </FormField>
          <FormField label="Postal code" error={errors.address?.postalCode?.message}>
            <Input {...form.register('address.postalCode')} />
          </FormField>
        </Section>

        <Section title="Identity and membership">
          <FormField label="ID type" required error={errors.idType?.message}>
            <Select {...form.register('idType')}>
              {ID_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ID_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="space-y-1">
            <FormField label="ID number" required error={errors.idNumber?.message}>
              <Input autoComplete="off" {...form.register('idNumber')} />
            </FormField>
            {idClash && (
              <Link
                className="text-xs underline"
                to={`${ROUTES.app.members}?search=${encodeURIComponent(String(idClash))}&status=ALL`}
              >
                Find the existing member
              </Link>
            )}
          </div>
          <FormField label="Home branch" required error={errors.homeBranchId?.message}>
            <Select {...form.register('homeBranchId')}>
              {branchOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Joined on" error={errors.joinedOn?.message}>
            <Input type="date" max={todayInColombo()} {...form.register('joinedOn')} />
          </FormField>
        </Section>

        <Card>
          <CardHeader
            title="Emergency contacts"
            description={errors.emergencyContacts?.root?.message ?? errors.emergencyContacts?.message}
            actions={
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  contacts.append({ name: '', relationship: '', phone: '', alternatePhone: '' })
                }
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Add contact
              </Button>
            }
          />
          <CardBody className="space-y-6">
            {contacts.fields.map((field, i) => {
              const e = errors.emergencyContacts?.[i];
              return (
                <fieldset key={field.id} className="grid gap-4 sm:grid-cols-2">
                  <legend className="sr-only">Emergency contact {i + 1}</legend>
                  <FormField label="Name" required error={e?.name?.message}>
                    <Input {...form.register(`emergencyContacts.${i}.name`)} />
                  </FormField>
                  <FormField label="Relationship" required error={e?.relationship?.message}>
                    <Input {...form.register(`emergencyContacts.${i}.relationship`)} />
                  </FormField>
                  <FormField label="Phone" required error={e?.phone?.message}>
                    <Input type="tel" {...form.register(`emergencyContacts.${i}.phone`)} />
                  </FormField>
                  <FormField label="Other phone" error={e?.alternatePhone?.message}>
                    <Input type="tel" {...form.register(`emergencyContacts.${i}.alternatePhone`)} />
                  </FormField>
                  {contacts.fields.length > 1 && (
                    <div className="sm:col-span-2">
                      <Button size="sm" variant="tertiary" onClick={() => contacts.remove(i)}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                        Remove contact {i + 1}
                      </Button>
                    </div>
                  )}
                </fieldset>
              );
            })}
          </CardBody>
        </Card>

        <div className="flex justify-end gap-2">
          <Link to={leadPath(lead.id)} className={buttonVariants({ variant: 'secondary' })}>
            Cancel
          </Link>
          <Button type="submit" loading={convert.isPending}>
            Register member
          </Button>
        </div>
      </form>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody className="grid gap-4 sm:grid-cols-2">{children}</CardBody>
    </Card>
  );
}
