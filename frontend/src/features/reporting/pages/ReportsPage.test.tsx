import { screen, within } from '@testing-library/react';

import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { renderApp, renderWithProviders } from '@/test/render';

import ReportsPage from './ReportsPage';

const EXPECTED = [
  ['Outstanding balances', '/app/billing/reports/outstanding'],
  ['Daily collection', '/app/billing/reports/daily-collection'],
  ['Revenue', '/app/billing/reports/revenue'],
  ['Payment methods', '/app/billing/reports/payment-methods'],
] as const;

describe('ReportsPage', () => {
  it('links to each billing report', () => {
    renderWithProviders(<ReportsPage />, { user: 'FINANCE' });
    const list = screen.getByRole('list', { name: 'Reports' });
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(EXPECTED.length);
    EXPECTED.forEach(([title, href], i) => {
      expect(links[i]).toHaveAccessibleName(expect.stringContaining(title) as string);
      expect(links[i]).toHaveAttribute('href', href);
    });
  });

  it.each(['OWNER', 'FINANCE'] as const)(
    'opens a real report page from the index as %s',
    async (role) => {
      const user = createMockUser(role);
      tokenStore.set(`mock.${user.id}`);
      const { user: events } = renderApp({ route: '/app/reports', user });

      const list = await screen.findByRole('list', { name: 'Reports' });
      await events.click(within(list).getByRole('link', { name: /^Payment methods/ }));

      // The billing page is lazy-loaded; the first import can take a while.
      expect(
        await screen.findByRole(
          'heading',
          { level: 1, name: 'Payment methods' },
          { timeout: 5000 },
        ),
      ).toBeInTheDocument();
    },
  );
});
