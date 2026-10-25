import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';

import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
  it('toggles with Space and by clicking its label', async () => {
    const user = userEvent.setup();
    render(<Checkbox label="Enable reminders" description="Sent by SMS" />);
    const box = screen.getByRole('checkbox', { name: 'Enable reminders' });
    expect(box).toHaveAccessibleDescription('Sent by SMS');

    await user.tab();
    expect(box).toHaveFocus();
    await user.keyboard(' ');
    expect(box).toBeChecked();

    await user.click(screen.getByText('Enable reminders'));
    expect(box).not.toBeChecked();
  });

  it('sets the DOM indeterminate state', () => {
    const { rerender } = render(<Checkbox aria-label="Select all" indeterminate />);
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all' });
    expect(box.indeterminate).toBe(true);
    rerender(<Checkbox aria-label="Select all" indeterminate={false} />);
    expect(box.indeterminate).toBe(false);
  });

  it('does not toggle when disabled', async () => {
    const user = userEvent.setup();
    render(<Checkbox label="Locked" disabled />);
    await user.click(screen.getByRole('checkbox', { name: 'Locked' }));
    expect(screen.getByRole('checkbox', { name: 'Locked' })).not.toBeChecked();
  });

  it('works with register()', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Form() {
      const { register, handleSubmit } = useForm({ defaultValues: { reminders: false } });
      return (
        <form
          onSubmit={(e) =>
            void handleSubmit((v) => {
              onSubmit(v);
            })(e)
          }
        >
          <Checkbox label="Enable reminders" {...register('reminders')} />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<Form />);
    await user.click(screen.getByRole('checkbox', { name: 'Enable reminders' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({ reminders: true });
  });
});
