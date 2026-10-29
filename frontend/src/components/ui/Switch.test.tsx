import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { Switch } from './Switch';

function Toggle({ disabled = false }: { disabled?: boolean }) {
  const [on, setOn] = useState(false);
  return (
    <Switch
      checked={on}
      onCheckedChange={setOn}
      label="Notifications enabled"
      disabled={disabled}
    />
  );
}

describe('Switch', () => {
  it('toggles aria-checked on click, Space and Enter', async () => {
    const user = userEvent.setup();
    render(<Toggle />);
    const control = screen.getByRole('switch', { name: 'Notifications enabled' });
    expect(control).toHaveAttribute('aria-checked', 'false');

    await user.click(control);
    expect(control).toHaveAttribute('aria-checked', 'true');

    await user.keyboard(' ');
    expect(control).toHaveAttribute('aria-checked', 'false');

    await user.keyboard('{Enter}');
    expect(control).toHaveAttribute('aria-checked', 'true');
  });

  it('toggles when its label is clicked', async () => {
    const user = userEvent.setup();
    render(<Toggle />);
    await user.click(screen.getByText('Notifications enabled'));
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  });

  it('does nothing when disabled', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(<Switch checked={false} onCheckedChange={onCheckedChange} aria-label="Sync" disabled />);
    await user.click(screen.getByRole('switch', { name: 'Sync' }));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
