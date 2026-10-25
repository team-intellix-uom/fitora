import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from './Button';
import { FormField } from './FormField';
import { Select } from './Select';

// Arrow-key navigation inside the open list is native browser behaviour that jsdom
// cannot simulate; these tests cover keyboard focus order, labelling and selection.

function PlanSelect(props: { disabled?: boolean; error?: string }) {
  return (
    <FormField label="Membership plan" error={props.error} required>
      <Select disabled={props.disabled} placeholder="Choose a plan">
        <option value="monthly">Premium monthly</option>
        <option value="annual">Premium annual</option>
      </Select>
    </FormField>
  );
}

describe('Select', () => {
  it('is labelled by FormField and wired for errors', () => {
    render(<PlanSelect error="Pick a plan" />);
    const select = screen.getByRole('combobox', { name: /membership plan/i });
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(select).toHaveAccessibleDescription('Pick a plan');
    expect(select).toHaveClass('border-danger');
  });

  it('starts on the placeholder, which cannot be picked again', () => {
    render(<PlanSelect />);
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Choose a plan' })).toBeDisabled();
  });

  it('is reachable with Tab and changes value from the keyboard-focused control', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <PlanSelect />
      </>,
    );
    await user.tab();
    await user.tab();
    const select = screen.getByRole('combobox');
    expect(select).toHaveFocus();
    await user.selectOptions(select, 'annual');
    expect(select).toHaveValue('annual');
    expect(select).toHaveFocus();
  });

  it('is skipped by Tab when disabled', async () => {
    const user = userEvent.setup();
    render(
      <>
        <PlanSelect disabled />
        <button type="button">After</button>
      </>,
    );
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('works with register() and Zod validation', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const schema = z.object({ plan: z.string().min(1, 'Choose a plan') });
    function Form() {
      const {
        register,
        handleSubmit,
        formState: { errors },
      } = useForm<z.infer<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: { plan: '' },
      });
      return (
        <form
          onSubmit={(e) =>
            void handleSubmit((v) => {
              onSubmit(v);
            })(e)
          }
          noValidate
        >
          <FormField label="Plan" error={errors.plan?.message}>
            <Select {...register('plan')} placeholder="Select…">
              <option value="monthly">Premium monthly</option>
            </Select>
          </FormField>
          <Button type="submit">Save</Button>
        </form>
      );
    }
    render(<Form />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a plan');
    expect(onSubmit).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Plan' }), 'monthly');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({ plan: 'monthly' });
  });

  it('respects an explicit defaultValue over the placeholder', () => {
    render(
      <Select aria-label="Plan" placeholder="Choose" defaultValue="annual">
        <option value="monthly">Monthly</option>
        <option value="annual">Annual</option>
      </Select>,
    );
    expect(screen.getByRole('combobox', { name: 'Plan' })).toHaveValue('annual');
  });
});
