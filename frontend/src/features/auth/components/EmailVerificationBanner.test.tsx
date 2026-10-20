import { screen } from '@testing-library/react';

import { renderWithProviders, testUser } from '@/test/render';

import { EmailVerificationBanner } from './EmailVerificationBanner';

describe('EmailVerificationBanner', () => {
  it('stays hidden for a verified user', () => {
    renderWithProviders(<EmailVerificationBanner />, { user: 'OWNER' });
    expect(screen.queryByText(/Please verify/)).not.toBeInTheDocument();
  });

  it('lets an unverified user resend the email', async () => {
    const { user } = renderWithProviders(<EmailVerificationBanner />, {
      user: { ...testUser('RECEPTIONIST'), emailVerified: false },
    });

    expect(screen.getByText(/Please verify/)).toHaveTextContent('receptionist@demo.fitora.lk');
    await user.click(screen.getByRole('button', { name: 'Resend email' }));
    expect(await screen.findByRole('button', { name: 'Email sent' })).toBeDisabled();
  });
});
