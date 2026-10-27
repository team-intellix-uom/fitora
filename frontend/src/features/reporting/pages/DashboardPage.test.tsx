import { screen } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import DashboardPage from './DashboardPage';

describe('DashboardPage', () => {
  it('shows the owner dashboard to an OWNER, and the placeholder to other roles', async () => {
    const { unmount } = renderWithProviders(<DashboardPage />, { user: 'OWNER' });
    expect(await screen.findByRole('list', { name: 'Key figures' })).toBeInTheDocument();
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<DashboardPage />, { user: 'FINANCE' });
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.queryByLabelText('Date range')).not.toBeInTheDocument();
  });
});
