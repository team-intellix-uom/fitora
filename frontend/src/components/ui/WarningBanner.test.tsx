import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { WarningBanner } from './WarningBanner';

describe('WarningBanner', () => {
  it('is a polite status with title and body by default', () => {
    render(
      <WarningBanner title="Review required">Check the details before continuing.</WarningBanner>,
    );
    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent('Review required');
    expect(banner).toHaveTextContent('Check the details before continuing.');
    expect(banner).toHaveClass('bg-warning-subtle', 'text-warning');
  });

  it('is an alert for danger', () => {
    render(<WarningBanner variant="danger" title="Payment failed" />);
    expect(screen.getByRole('alert')).toHaveClass('bg-danger-subtle', 'text-danger');
  });

  it('has a dismiss button only when onDismiss is given', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const { rerender } = render(<WarningBanner title="Heads up" />);
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();

    rerender(<WarningBanner title="Heads up" onDismiss={onDismiss} />);
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
