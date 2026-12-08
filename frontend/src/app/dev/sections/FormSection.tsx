import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, FormField, Input, toast } from '@/components/ui';
import { ApiError, applyFieldErrors } from '@/lib/api/errors';

import { Group, Section, State, StateGrid } from './Section';

const demoSchema = z.object({
  name: z.string().min(2, 'At least 2 characters'),
  email: z.string().email('Enter a valid email'),
});
type DemoValues = z.infer<typeof demoSchema>;

function DemoForm() {
  const form = useForm<DemoValues>({
    resolver: zodResolver(demoSchema),
    defaultValues: { name: '', email: '' },
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;

  // Simulates a 422 ProblemDetail from the server to show applyFieldErrors().
  const onSubmit = handleSubmit(() => {
    const serverError = new ApiError({
      status: 422,
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      fieldErrors: [{ field: 'email', message: 'This email is already registered' }],
    });
    if (!applyFieldErrors(form, serverError)) toast.error(serverError.title);
  });

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      noValidate
      className="grid max-w-md gap-4"
      aria-label="Demo form"
    >
      <FormField label="Full name" error={errors.name?.message} hint="As on NIC" required>
        <Input {...register('name')} />
      </FormField>
      <FormField label="Email" error={errors.email?.message} required>
        <Input type="email" {...register('email')} />
      </FormField>
      <div>
        <Button type="submit">Submit (simulates server field error)</Button>
      </div>
    </form>
  );
}

/** Figma inputs.png (field styling from the Filter drawer frame). */
export function FormSection() {
  return (
    <Section id="form">
      <Group title="Input + FormField">
        <StateGrid>
          <State label="Default">
            <FormField label="Full name">
              <Input defaultValue="Ana Carter" />
            </FormField>
          </State>
          <State label="Placeholder">
            <FormField label="Phone">
              <Input placeholder="07X XXX XXXX" />
            </FormField>
          </State>
          <State label="Hint + required">
            <FormField label="NIC" hint="Old or new format" required>
              <Input />
            </FormField>
          </State>
          <State label="Error">
            <FormField label="Email address" error="Enter a valid email">
              <Input type="email" defaultValue="ana@" />
            </FormField>
          </State>
          <State label="Disabled">
            <FormField label="Member ID">
              <Input disabled defaultValue="M-00412" />
            </FormField>
          </State>
          <State label="Read only">
            <FormField label="Branch">
              <Input readOnly value="Colombo" />
            </FormField>
          </State>
        </StateGrid>
      </Group>

      <Group title="Form (RHF + Zod + server field errors)">
        <DemoForm />
      </Group>
    </Section>
  );
}
