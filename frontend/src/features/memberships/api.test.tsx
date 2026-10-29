import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw';

import { apiClient } from '@/lib/api/client';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { useCancelMembershipMutation, useMemberMembershipStatus } from './api';
import { MOCK_MEMBERS } from './mocks';
import { signInAs } from './testUtils';

/** A Colombo member of the members mocks with no memberships at all. */
const NO_MEMBERSHIPS = '33333333-0000-0000-0001-000000000012';

function Probe({ memberId }: { memberId: string | null }) {
  const { data, fetchStatus } = useMemberMembershipStatus(memberId);
  if (!data) return <p>{fetchStatus === 'idle' ? 'idle' : 'loading'}</p>;
  return (
    <p>
      {data.status}
      {data.expiringSoon ? ' soon' : ''}
    </p>
  );
}

/** Cancels a membership through the real mutation (shared query client). */
function Canceller({ membershipId }: { membershipId: string }) {
  const cancel = useCancelMembershipMutation();
  return (
    <button onClick={() => cancel.mutate({ id: membershipId, body: { reason: 'Moving' } })}>
      cancel
    </button>
  );
}

function spyOnStatus() {
  let count = 0;
  server.use(
    http.get(apiUrl('/members/:memberId/membership-status'), () => {
      count += 1;
      return undefined;
    }),
  );
  return { count: () => count };
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
  signInAs('OWNER');
});

describe('useMemberMembershipStatus', () => {
  it.each([
    ['an active membership ending soon', MOCK_MEMBERS.piumi, 'ACTIVE soon'],
    ['a membership that starts later', MOCK_MEMBERS.lahiru, 'PENDING'],
    ['no membership at all', NO_MEMBERSHIPS, 'NONE'],
  ])('reports %s', async (_label, memberId, text) => {
    renderWithProviders(<Probe memberId={memberId} />);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('makes no request without a member id', async () => {
    const spy = spyOnStatus();
    renderWithProviders(<Probe memberId={null} />);
    expect(screen.getByText('idle')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(spy.count()).toBe(0);
  });

  it('refreshes after a lifecycle change', async () => {
    const { data } = await apiClient.get<{ membershipId: string }>(
      `/members/${MOCK_MEMBERS.sanduni}/membership-status`,
    );
    const { user } = renderWithProviders(
      <>
        <Probe memberId={MOCK_MEMBERS.sanduni} />
        <Canceller membershipId={data.membershipId} />
      </>,
    );
    expect(await screen.findByText('ACTIVE')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'cancel' }));
    await waitFor(() => expect(screen.getByText('CANCELLED')).toBeInTheDocument());
  });
});
