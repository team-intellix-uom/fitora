import { screen, within } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import { stubResizeObserver } from '../testUtils';

import ReportsPreviewPage from './ReportsPreviewPage';

stubResizeObserver();

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ReportsPreviewPage', () => {
  it('shows every shared reporting component with the owner mock data', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true');
    renderWithProviders(<ReportsPreviewPage />, {
      user: 'OWNER',
      route: '/app/reports/preview',
    });

    // DashboardLayout + filters
    expect(
      screen.getByRole('heading', { level: 1, name: 'Reporting components' }),
    ).toBeInTheDocument();
    const filters = screen.getByRole('group', { name: 'Filters' });
    expect(within(filters).getByLabelText('Date range')).toBeInTheDocument();

    // KpiGrid with the owner metrics, including the unavailable one
    const kpis = await screen.findByRole('list', { name: 'Key figures' });
    expect(within(kpis).getByText('Active members')).toBeInTheDocument();
    expect(within(kpis).getByText('Unavailable')).toBeInTheDocument();

    // Chart cards with a summary of revenue_daily
    for (const title of ['Revenue per day (line)', 'Revenue per day (bar)']) {
      const card = screen.getByRole('region', { name: title });
      expect(within(card).getByText(/^Revenue per day: \d+ points? from/)).toBeInTheDocument();
    }
    expect(
      within(screen.getByRole('region', { name: 'Empty chart' })).getByText('No data yet'),
    ).toBeInTheDocument();

    // ListCard
    const list = screen.getByRole('region', { name: 'Key figures as a list' });
    expect(within(list).getByText('Revenue')).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'All reports' })).toHaveAttribute(
      'href',
      '/app/reports',
    );
    expect(
      within(screen.getByRole('region', { name: 'Empty list' })).getByText('Nothing to show.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Loading Loading list')).toBeInTheDocument();

    // ReportPage with the revenue rows
    const table = await screen.findByRole('table', { name: 'Revenue by day' });
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1);
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
  });

  it('shows nothing but a notice when the mock API is off', () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    renderWithProviders(<ReportsPreviewPage />, { user: 'OWNER' });
    expect(screen.getByRole('heading', { name: 'Preview not available' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Key figures' })).not.toBeInTheDocument();
  });
});

describe('reporting routes', () => {
  afterEach(() => {
    vi.resetModules();
  });

  /** The roles of each registered preview route. */
  const previewRouteRoles = async () => {
    vi.resetModules();
    const { routes } = await import('../routes');
    return (routes?.staff ?? [])
      .filter((r) => r.path === '/app/reports/preview')
      .map((r) => r.roles);
  };

  it('registers the preview for OWNER and FINANCE only when the mock API is on', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true');
    expect(await previewRouteRoles()).toEqual([['OWNER', 'FINANCE']]);

    vi.stubEnv('VITE_USE_MOCKS', 'false');
    expect(await previewRouteRoles()).toEqual([]);
  });
});
