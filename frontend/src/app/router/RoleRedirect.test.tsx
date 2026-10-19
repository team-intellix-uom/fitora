import { screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';

import { ROLE_HOME, ROLES } from '@/lib/auth';
import { renderWithProviders } from '@/test/render';

import { RoleRedirect } from './RoleRedirect';

function Probe() {
  const location = useLocation();
  return <p>at {`${location.pathname}${location.search}`}</p>;
}

function renderRedirect(options: Parameters<typeof renderWithProviders>[1]) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<RoleRedirect />} />
      <Route path="/app" element={<RoleRedirect />} />
      <Route path="*" element={<Probe />} />
    </Routes>,
    options,
  );
}

describe('RoleRedirect', () => {
  it.each(ROLES)('sends %s to their home', (role) => {
    renderRedirect({ route: '/', user: role });
    expect(screen.getByText(`at ${ROLE_HOME[role]}`)).toBeInTheDocument();
  });

  it('sends signed-out visitors of / to the plain login page', () => {
    renderRedirect({ route: '/', user: null });
    expect(screen.getByText('at /login')).toBeInTheDocument();
  });

  it('keeps the path as returnTo for signed-out visitors of /app', () => {
    renderRedirect({ route: '/app', user: null });
    expect(
      screen.getByText(`at /login?returnTo=${encodeURIComponent('/app')}`),
    ).toBeInTheDocument();
  });
});
