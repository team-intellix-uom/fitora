import { screen } from '@testing-library/react';

import type * as MockAuth from '@/lib/auth/mockAuth';
import type * as Render from '@/test/render';

// The dev role picker only renders with VITE_MOCK_AUTH=true; turn it on here.
vi.mock('@/lib/auth/mockAuth', async (importOriginal) => ({
  ...(await importOriginal<typeof MockAuth>()),
  MOCK_AUTH_ENABLED: true,
}));

// src/test/setup.ts has already loaded the auth modules (via the MSW handlers)
// with the real flag, so reload them after the mock is registered.
let renderApp: typeof Render.renderApp;

beforeAll(async () => {
  vi.resetModules();
  ({ renderApp } = await import('@/test/render'));
  await import('./LoginPage');
});

describe('dev sign-in (mock auth)', () => {
  it('starts collapsed and expands the role buttons on click', async () => {
    const { user } = renderApp({ route: '/login', user: null });
    const toggle = await screen.findByRole('button', { name: 'Dev sign-in' });

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Owner' })).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('group', { name: 'Dev sign-in' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Owner' })).toBeInTheDocument();
  });
});
