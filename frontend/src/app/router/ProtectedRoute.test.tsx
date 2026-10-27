import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';

import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { ProtectedRoute } from './ProtectedRoute';

function LoginProbe() {
  const location = useLocation();
  return <p>login page {location.search}</p>;
}

function renderGuarded(options: Parameters<typeof renderWithProviders>[1]) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginProbe />} />
      <Route element={<ProtectedRoute roles={['OWNER', 'FINANCE']} />}>
        <Route path="/app/billing" element={<p>billing content</p>} />
      </Route>
    </Routes>,
    options,
  );
}

describe('ProtectedRoute', () => {
  it('shows the full-page loader while the session is being restored', async () => {
    // Keep the refresh pending until we have asserted the loader.
    let release!: () => void;
    server.use(
      http.post(apiUrl('/auth/refresh'), async () => {
        await new Promise<void>((resolve) => (release = resolve));
        return HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 });
      }),
    );

    renderGuarded({ route: '/app/billing', restoreSession: true });
    expect(await screen.findByRole('status')).toHaveTextContent('Loading fitora');

    release();
    expect(await screen.findByText(/login page/)).toBeInTheDocument();
  });

  it('redirects signed-out users to /login with a returnTo', async () => {
    renderGuarded({ route: '/app/billing?tab=open', user: null });
    expect(await screen.findByText(/login page/)).toHaveTextContent(
      `?returnTo=${encodeURIComponent('/app/billing?tab=open')}`,
    );
  });

  it('shows Forbidden when the role is not allowed', () => {
    renderGuarded({ route: '/app/billing', user: 'TRAINER' });
    expect(screen.getByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    expect(screen.queryByText('billing content')).not.toBeInTheDocument();
  });

  it('renders the route for an allowed role', () => {
    renderGuarded({ route: '/app/billing', user: 'FINANCE' });
    expect(screen.getByText('billing content')).toBeInTheDocument();
  });
});
