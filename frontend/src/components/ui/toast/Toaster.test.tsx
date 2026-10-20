import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { toast } from '@/lib/toast/toastStore';

import { Toaster } from './Toaster';

describe('Toaster', () => {
  it('shows a toast without an action as before', () => {
    render(<Toaster />);
    act(() => {
      toast.success('Member saved', { title: 'Saved' });
    });
    const item = screen.getByRole('status');
    expect(item).toHaveTextContent('Saved');
    expect(item).toHaveTextContent('Member saved');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders the action as a link that dismisses the toast', async () => {
    render(<Toaster />);
    act(() => {
      toast.success('Payment recorded', {
        action: { label: 'Download receipt', href: '#receipt' },
      });
    });
    const link = screen.getByRole('link', { name: 'Download receipt' });
    expect(link).toHaveAttribute('href', '#receipt');

    await userEvent.click(link);
    expect(screen.queryByText('Payment recorded')).not.toBeInTheDocument();
  });

  it('still dismisses from the close button', async () => {
    render(<Toaster />);
    act(() => {
      toast.error('Could not save');
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save');

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
