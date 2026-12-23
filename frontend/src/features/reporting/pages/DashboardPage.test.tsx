import { screen } from '@testing-library/react';

import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { renderWithProviders } from '@/test/render';

import DashboardPage from './DashboardPage';

describe('DashboardPage', () => {
  it('shows the owner dashboard to an OWNER, and the placeholder to other roles', async () => {
    // The owner dashboard's CRM card needs a token the CRM mocks accept (else 401 → signed out).
    const owner = createMockUser('OWNER');
    tokenStore.set(`mock.${owner.id}`);
    const { unmount } = renderWithProviders(<DashboardPage />, { user: owner });
    expect(await screen.findByRole('list', { name: 'Key figures' })).toBeInTheDocument();
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<DashboardPage />, { user: 'FINANCE' });
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.queryByLabelText('Date range')).not.toBeInTheDocument();
  });
});
