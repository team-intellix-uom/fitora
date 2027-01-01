import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { MOCK_PT_PACKAGES } from '../mocks';
import { signInAs } from '../testUtils';
import type { PtPackage } from '../types';

const ROUTE = '/app/trainers/packages';

async function renderPackages(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('heading', { level: 1, name: 'PT packages' });
  return result;
}

/** Package names in card order (each card is an article labelled by its name). */
const cardNames = () =>
  screen
    .queryAllByRole('article')
    .map((a) => document.getElementById(a.getAttribute('aria-labelledby') ?? '')?.textContent);
const waitForCards = (expected: string[]) => waitFor(() => expect(cardNames()).toEqual(expected));
const card = (name: string) => within(screen.getByRole('article', { name }));

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('PT packages list', () => {
  it('lists the active packages by default with the total and how often each sold', async () => {
    await renderPackages();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    expect(screen.getByText('3 packages')).toBeInTheDocument();
    const intensive = card('PT Intensive 20');
    expect(intensive.getByText('LKR 43,050.00')).toBeInTheDocument();
    expect(intensive.getByText('20 sessions × 45 min')).toBeInTheDocument();
    expect(intensive.getByText('LKR 2,152.50')).toBeInTheDocument();
    expect(intensive.getByText('1 time')).toBeInTheDocument();
    expect(card('PT Standard 10').getByText('2 times')).toBeInTheDocument();
  });

  it('filters by status and search, keeping them in the URL', async () => {
    const { user, router } = await renderPackages();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    await user.selectOptions(screen.getByLabelText('Status'), 'archived');
    await waitForCards(['Summer Shred PT 8']);
    expect(router.state.location.search).toBe('?status=archived');

    await user.selectOptions(screen.getByLabelText('Status'), 'all');
    await user.type(screen.getByRole('searchbox', { name: 'Search packages' }), 'shred');
    await waitForCards(['Summer Shred PT 8']);
    expect(router.state.location.search).toBe('?status=all&search=shred');
  });

  it('shows an empty state with a way back when nothing matches', async () => {
    const { user } = await renderPackages();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    await user.type(screen.getByRole('searchbox', { name: 'Search packages' }), 'zumba');
    expect(await screen.findByText('No packages match')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
  });

  it('pages through the packages', async () => {
    let requested: string | null = null;
    server.use(
      http.get(apiUrl('/pt-packages'), ({ request }) => {
        const url = new URL(request.url);
        requested = url.searchParams.get('page');
        const page = Number(requested ?? 0);
        return HttpResponse.json({
          content: [{ ...pkgStub, id: `p-${page}`, name: `Package page ${page + 1}` }],
          page,
          size: 12,
          totalElements: 30,
          totalPages: 3,
        });
      }),
    );
    const { user, router } = await renderPackages();
    await waitForCards(['Package page 1']);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitForCards(['Package page 2']);
    expect(requested).toBe('1');
    expect(router.state.location.search).toBe('?page=1');
  });

  it('shows an error with a retry', async () => {
    server.use(
      http.get(apiUrl('/pt-packages'), () =>
        HttpResponse.json({ status: 500, detail: 'Packages are unavailable' }, { status: 500 }),
      ),
    );
    renderApp({ route: ROUTE, user: signInAs('OWNER') });
    expect(await screen.findByText('Packages are unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('invites the owner to create the first package', async () => {
    server.use(
      http.get(apiUrl('/pt-packages'), () =>
        HttpResponse.json({ content: [], page: 0, size: 12, totalElements: 0, totalPages: 0 }),
      ),
    );
    await renderPackages();
    expect(await screen.findByText('No PT packages yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'New package' })).toHaveLength(2);
  });
});

const pkgStub: PtPackage = {
  id: 'stub',
  name: 'Stub',
  description: null,
  sessionCount: 5,
  validityDays: 30,
  sessionDurationMinutes: 60,
  price: 10000,
  taxRatePercent: 0,
  active: true,
  soldCount: 0,
  createdAt: '2026-09-01T04:30:00.000Z',
  updatedAt: '2026-09-01T04:30:00.000Z',
};

describe('Managing PT packages (OWNER)', () => {
  const drawer = () => within(screen.getByRole('dialog'));

  it('creates a package and shows it in the list', async () => {
    const { user } = await renderPackages();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    await user.click(screen.getByRole('button', { name: 'New package' }));
    await user.type(drawer().getByLabelText(/^Name/), 'PT Trial 3');
    await user.clear(drawer().getByLabelText(/^Sessions/));
    await user.type(drawer().getByLabelText(/^Sessions/), '3');
    await user.type(drawer().getByLabelText(/^Price/), '9000');
    await user.clear(drawer().getByLabelText(/^Tax rate/));
    await user.type(drawer().getByLabelText(/^Tax rate/), '10');
    expect(
      drawer().getByText('Total incl. tax LKR 9,900.00 · LKR 3,300.00 per session'),
    ).toBeInTheDocument();
    await user.click(drawer().getByRole('button', { name: 'Create package' }));

    expect(await screen.findByText('PT Trial 3 created')).toBeInTheDocument();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5', 'PT Trial 3']);
  });

  it('puts a taken name on the name field', async () => {
    const { user } = await renderPackages();
    await user.click(screen.getByRole('button', { name: 'New package' }));
    await user.type(drawer().getByLabelText(/^Name/), 'pt standard 10');
    await user.type(drawer().getByLabelText(/^Price/), '1000');
    await user.click(drawer().getByRole('button', { name: 'Create package' }));
    expect(
      await drawer().findByText('A package with this name already exists'),
    ).toBeInTheDocument();
  });

  it('edits a package', async () => {
    const { user } = await renderPackages();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    await user.click(card('PT Standard 10').getByRole('button', { name: 'Edit PT Standard 10' }));
    const price = drawer().getByLabelText(/^Price/);
    await user.clear(price);
    await user.type(price, '24000');
    await user.click(drawer().getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('PT Standard 10 saved')).toBeInTheDocument();
    await waitFor(() =>
      expect(card('PT Standard 10').getByText('LKR 24,000.00')).toBeInTheDocument(),
    );
  });

  it('archives a package after confirming', async () => {
    const { user } = await renderPackages();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    await user.click(card('PT Starter 5').getByRole('button', { name: 'Archive PT Starter 5' }));
    const dialog = within(
      await screen.findByRole('alertdialog', { name: 'Archive PT Starter 5?' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Archive package' }));
    expect(await screen.findByText('PT Starter 5 archived')).toBeInTheDocument();
    await waitForCards(['PT Intensive 20', 'PT Standard 10']);
  });

  it('deletes a package that was never sold, and offers no delete once sold', async () => {
    const { user } = await renderPackages(`${ROUTE}?status=all`);
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5', 'Summer Shred PT 8']);
    expect(
      card('PT Standard 10').queryByRole('button', { name: /Delete/ }),
    ).not.toBeInTheDocument();
    await user.click(
      card('Summer Shred PT 8').getByRole('button', { name: 'Delete Summer Shred PT 8' }),
    );
    const dialog = within(
      await screen.findByRole('alertdialog', { name: 'Delete Summer Shred PT 8?' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Delete package' }));
    expect(await screen.findByText('Summer Shred PT 8 deleted')).toBeInTheDocument();
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
  });

  it('explains when a package was sold in the meantime', async () => {
    server.use(
      http.delete(apiUrl(`/pt-packages/${MOCK_PT_PACKAGES.summerShred8}`), () =>
        HttpResponse.json(
          { status: 409, code: 'PACKAGE_IN_USE', detail: 'This package has been sold' },
          { status: 409 },
        ),
      ),
    );
    const { user } = await renderPackages(`${ROUTE}?status=archived`);
    await waitForCards(['Summer Shred PT 8']);
    await user.click(screen.getByRole('button', { name: 'Delete Summer Shred PT 8' }));
    await user.click(await screen.findByRole('button', { name: 'Delete package' }));
    expect(
      await screen.findByText(
        "Summer Shred PT 8 has been sold, so it can't be deleted. Archive it instead.",
      ),
    ).toBeInTheDocument();
  });
});

describe('PT packages by role', () => {
  it('lets reception sell but not manage', async () => {
    await renderPackages(ROUTE, 'RECEPTIONIST');
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    expect(screen.getByRole('link', { name: 'Sell PT package' })).toHaveAttribute(
      'href',
      '/app/trainers/packages/sell',
    );
    expect(card('PT Starter 5').getByRole('link', { name: 'Sell PT Starter 5' })).toHaveAttribute(
      'href',
      `/app/trainers/packages/sell?packageId=${MOCK_PT_PACKAGES.starter5}`,
    );
    expect(screen.queryByRole('button', { name: 'New package' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^(Edit|Archive|Delete) / }),
    ).not.toBeInTheDocument();
  });

  it('is read-only for finance', async () => {
    await renderPackages(ROUTE, 'FINANCE');
    await waitForCards(['PT Intensive 20', 'PT Standard 10', 'PT Starter 5']);
    expect(screen.queryByRole('link', { name: /Sell/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /New package|Edit|Archive/ }),
    ).not.toBeInTheDocument();
  });

  it('turns trainers away', async () => {
    renderApp({ route: ROUTE, user: signInAs('TRAINER') });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
