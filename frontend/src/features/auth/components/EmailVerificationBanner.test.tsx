import { screen } from '@testing-library/react';

import { server } from '@/test/msw/server';
import { renderWithProviders, testUser } from '@/test/render';

import { authHandlers } from '../mocks';

import { EmailVerificationBanner } from './EmailVerificationBanner';

describe('EmailVerificationBanner', () => {
  it('stays hidden for a verified user', () => {
    renderWithProviders(<EmailVerificationBanner />, { user: 'OWNER' });
    expect(screen.queryByText(/Please verify/)).not.toBeInTheDocument();
  });

  it('lets an unverified user resend the email', async () => {
    server.use(...authHandlers);
    const { user } = renderWithProviders(<EmailVerificationBanner />, {
      user: { ...testUser('RECEPTIONIST'), emailVerified: false },
    });

    expect(screen.getByText(/Please verify/)).toHaveTextContent('receptionist@demo.fitora.lk');
    await user.click(screen.getByRole('button', { name: 'Resend email' }));
    expect(await screen.findByRole('button', { name: 'Email sent' })).toBeDisabled();
  });
});
