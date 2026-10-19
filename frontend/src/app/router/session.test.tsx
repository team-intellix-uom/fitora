import { useQuery } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactElement } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';

import { apiClient } from '@/lib/api/client';
import { tokenStore, useAuth, type ApiAuthUser } from '@/lib/auth';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { ProtectedRoute } from './ProtectedRoute';

const apiUser: ApiAuthUser = {
  id: '11111111-1111-1111-1111-111111111111',
  fullName: 'Nimali Perera',
  email: 'nimali@powerhouse.lk',
  role: 'OWNER',
  tenantId: '00000000-0000-0000-0000-0000000000aa',
  tenantName: 'PowerHouse Colombo',
  branchIds: [],
  memberId: null,
  emailVerified: false,
};

const unauthorized = () =>
  HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 });

function LoginProbe() {
  const location = useLocation();
  return <p>login page {location.search}</p>;
}

function WhoAmI() {
  const { user } = useAuth();
  return <p>signed in as {user?.name}</p>;
}

function Thing({ id }: { id: string }) {
  const { data } = useQuery({
    queryKey: ['thing', id],
    queryFn: async () => (await apiClient.get<{ id: string }>(`/things/${id}`)).data,
  });
  return data ? <p>thing {data.id}</p> : null;
}

function renderGuarded(ui: ReactElement, options: Parameters<typeof renderWithProviders>[1]) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginProbe />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/app/*" element={ui} />
      </Route>
    </Routes>,
    options,
  );
}

describe('session lifecycle (AuthProvider + api client + ProtectedRoute)', () => {
  it('silently restores the session on start through /auth/refresh', async () => {
    server.use(
      http.post(apiUrl('/auth/refresh'), () =>
        HttpResponse.json({ accessToken: 'restored', expiresIn: 900, user: apiUser }),
      ),
      http.get(apiUrl('/auth/me'), ({ request }) =>
        request.headers.get('authorization') === 'Bearer restored'
          ? HttpResponse.json(apiUser)
          : unauthorized(),
      ),
    );

    renderGuarded(<WhoAmI />, { route: '/app/dashboard', restoreSession: true });

    expect(await screen.findByText('signed in as Nimali Perera')).toBeInTheDocument();
    expect(tokenStore.get()).toBe('restored');
  });

  it('refreshes once for parallel 401s and retries every request', async () => {
    tokenStore.set('expired');
    let refreshCalls = 0;
    server.use(
      http.post(apiUrl('/auth/refresh'), async () => {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return HttpResponse.json({ accessToken: 'fresh', expiresIn: 900, user: apiUser });
      }),
      http.get(apiUrl('/things/:id'), ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer fresh'
          ? HttpResponse.json({ id: params.id })
          : unauthorized(),
      ),
    );

    renderGuarded(
      <>
        <Thing id="1" />
        <Thing id="2" />
        <Thing id="3" />
      </>,
      { route: '/app/things', user: 'OWNER' },
    );

    expect(await screen.findByText('thing 1')).toBeInTheDocument();
    expect(await screen.findByText('thing 2')).toBeInTheDocument();
    expect(await screen.findByText('thing 3')).toBeInTheDocument();
    expect(refreshCalls).toBe(1);
  });

  it('sends the user to /login?returnTo= when the refresh fails', async () => {
    tokenStore.set('expired');
    server.use(http.get(apiUrl('/things/:id'), unauthorized));

    renderGuarded(<Thing id="9" />, { route: '/app/things?tab=all', user: 'OWNER' });

    expect(await screen.findByText(/login page/)).toHaveTextContent(
      `?returnTo=${encodeURIComponent('/app/things?tab=all')}`,
    );
    expect(tokenStore.get()).toBeNull();
  });

  it('logoutAll revokes every session and clears the local one', async () => {
    let called = false;
    server.use(
      http.post(apiUrl('/auth/logout-all'), () => {
        called = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    function LogoutAll() {
      const { logoutAll } = useAuth();
      return (
        <button type="button" onClick={() => void logoutAll()}>
          everywhere
        </button>
      );
    }

    const { user } = renderGuarded(<LogoutAll />, { route: '/app/account', user: 'OWNER' });
    await user.click(screen.getByRole('button', { name: 'everywhere' }));

    expect(await screen.findByText(/login page/)).toBeInTheDocument();
    await waitFor(() => expect(called).toBe(true));
  });
});
