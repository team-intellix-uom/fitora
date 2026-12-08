import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';

import { apiClient } from '@/lib/api/client';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { addDays, todayBusinessDate } from '../../lib/dates';
import { MOCK_MEMBERS } from '../../mocks';
import { signInAs } from '../../testUtils';
import type { MemberMemberships, Membership } from '../../types';

import { FreezeDialog } from './FreezeDialog';

async function sanduni(): Promise<Membership> {
  const { data } = await apiClient.get<MemberMemberships>(
    `/members/${MOCK_MEMBERS.sanduni}/memberships`,
  );
  return data.current!;
}

function spyOnFreezes() {
  let count = 0;
  server.use(
    http.post(apiUrl('/memberships/:id/freeze'), () => {
      count += 1;
      return undefined;
    }),
  );
  return { count: () => count };
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('FreezeDialog', () => {
  it('shows the days used and left, then freezes', async () => {
    const user = signInAs('RECEPTIONIST');
    const membership = await sanduni();
    const onClose = vi.fn();
    const result = renderWithProviders(<FreezeDialog membership={membership} onClose={onClose} />, {
      user,
    });

    expect(screen.getByText('Uses 7 days · 7 of 14 left after this')).toBeInTheDocument();
    await result.user.type(screen.getByLabelText(/^Reason/), 'Travelling');
    await result.user.click(screen.getByRole('button', { name: 'Freeze' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await screen.findByText(/^Frozen until/)).toBeInTheDocument();
  });

  it('blocks a freeze above the limit and sends nothing', async () => {
    const sales = spyOnFreezes();
    const user = signInAs('RECEPTIONIST');
    const membership = await sanduni();
    const result = renderWithProviders(<FreezeDialog membership={membership} onClose={vi.fn()} />, {
      user,
    });

    fireEvent.change(screen.getByLabelText(/^To/), {
      target: { value: addDays(todayBusinessDate(), 14) }, // 15 days
    });
    expect(
      await screen.findByText('Only 14 freeze days left on this membership'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Freeze' })).toBeDisabled();

    await result.user.type(screen.getByLabelText(/^Reason/), 'Surgery');
    await result.user.click(screen.getByRole('button', { name: 'Freeze' }));
    expect(sales.count()).toBe(0);
  });

  it('needs a reason', async () => {
    const user = signInAs('RECEPTIONIST');
    const membership = await sanduni();
    const result = renderWithProviders(<FreezeDialog membership={membership} onClose={vi.fn()} />, {
      user,
    });
    await result.user.click(screen.getByRole('button', { name: 'Freeze' }));
    expect(await screen.findByText('Enter a reason')).toBeInTheDocument();
  });
});
