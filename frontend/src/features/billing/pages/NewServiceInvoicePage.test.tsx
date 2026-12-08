import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { allowSlowRenders, signInAs } from '../testUtils';

allowSlowRenders();

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('NewServiceInvoicePage', () => {
  it('creates a service invoice and opens it', async () => {
    const { user, router } = renderApp({
      route: '/app/billing/invoices/new',
      user: signInAs('RECEPTIONIST'),
    });
    await screen.findByRole('heading', { level: 1, name: 'New service invoice' });

    await user.type(screen.getByLabelText(/^Member/), 'Sanduni');
    fireEvent.mouseDown(await screen.findByRole('option', { name: /Sanduni Ekanayake/ }));

    const line = within(screen.getByRole('group', { name: 'Line 1' }));
    await user.type(line.getByLabelText(/^Description/), 'Locker rental (Oct)');
    fireEvent.change(line.getByLabelText(/^Unit price/), { target: { value: '2500' } });
    await user.click(screen.getByRole('button', { name: 'Create invoice' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/^\/app\/billing\/invoices\/[0-9a-f-]{36}$/),
    );
    expect(await screen.findByText('Invoice created')).toBeInTheDocument();
    expect(await screen.findByText('Locker rental (Oct)')).toBeInTheDocument();
    expect(screen.getByText('Issued')).toBeInTheDocument();
  });

  it('goes back to the list on cancel', async () => {
    const { user, router } = renderApp({ route: '/app/billing/invoices/new', user: 'FINANCE' });
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/billing/invoices'));
  });

  it('opens the invoice list from /app/billing', async () => {
    const { router } = renderApp({ route: '/app/billing', user: 'OWNER' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/billing/invoices'));
  });
});
