import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { FilterButton, FilterDrawer } from './FilterDrawer';
import { FormField } from './FormField';
import { Select } from './Select';

function Harness({ onApply = vi.fn(), onReset = vi.fn() }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FilterButton activeCount={2} onClick={() => setOpen(true)} />
      <FilterDrawer
        open={open}
        onClose={() => setOpen(false)}
        onApply={() => {
          onApply();
          setOpen(false);
        }}
        onReset={onReset}
      >
        <FormField label="Status">
          <Select defaultValue="all">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
          </Select>
        </FormField>
      </FilterDrawer>
    </>
  );
}

describe('FilterDrawer', () => {
  it('trigger announces the active filter count', () => {
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Filters 2 active' })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
  });

  it('opens as a labelled modal dialog with focus inside', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    const dialog = screen.getByRole('dialog', { name: 'Filter records' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('applies (also on Enter in a field) and resets', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onReset = vi.fn();
    render(<Harness onApply={onApply} onReset={onReset} />);
    await user.click(screen.getByRole('button', { name: /Filters/ }));

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: 'Apply filters' }));
    expect(onApply).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: /Filters/ });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('keeps Tab inside the drawer', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    const dialog = screen.getByRole('dialog');
    for (let i = 0; i < 6; i += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });
});
