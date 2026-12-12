import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import { renderApp } from '@/test/render';

import { MOCK_DUPLICATE_ID } from '../mocks';
import { signInAs } from '../testUtils';

beforeAll(async () => {
  await Promise.all([
    import('./LeadsPage'),
    import('./LeadDetailPage'),
    import('./ConvertLeadPage'),
  ]);
}, 30_000);

const READY = { timeout: 5_000 };

async function openConvert(name: string) {
  const ui = renderApp({ route: '/app/leads', user: signInAs('RECEPTIONIST') });
  const table = await screen.findByRole('table', { name: 'Leads' }, READY);
  await ui.user.click(await within(table).findByRole('link', { name }, READY));
  await ui.user.click(await screen.findByRole('link', { name: 'Convert to member' }, READY));
  await screen.findByRole('form', { name: 'Convert to member' }, READY);
  return ui;
}

const field = (label: RegExp) => screen.getByLabelText(label);

async function fillMemberDetails(user: UserEvent, idNumber: string) {
  await user.selectOptions(field(/^Gender/), 'FEMALE');
  await user.type(field(/^Date of birth/), '1995-04-02');
  await user.type(field(/^Address$|^Address\s*\*/), '12 Galle Road');
  await user.type(field(/^City/), 'Colombo');
  await user.type(field(/^ID number/), idNumber);
  await user.type(field(/^Name/), 'Kamal Perera');
  await user.type(field(/^Relationship/), 'Father');
  const phones = screen.getAllByLabelText(/^Phone/);
  await user.type(phones[1]!, '0771112233');
}

describe('ConvertLeadPage', () => {
  it('registers the lead as a member and opens the member profile', async () => {
    const { user, router } = await openConvert('Nimali Perera');
    // Prefilled from the lead.
    expect(field(/^First name/)).toHaveValue('Nimali');
    expect(field(/^Last name/)).toHaveValue('Perera');
    expect(field(/^Email/)).toHaveValue('nimali@example.com');

    await user.click(screen.getByRole('button', { name: 'Register member' }));
    expect(await screen.findByText('Choose a gender')).toBeInTheDocument();

    await fillMemberDetails(user, '951234567V');
    await user.click(screen.getByRole('button', { name: 'Register member' }));

    await waitFor(
      () => expect(router.state.location.pathname).toMatch(/^\/app\/members\/22222222-/),
      READY,
    );
  });

  it('shows an ID number that already belongs to a member', async () => {
    const { user } = await openConvert('Kasun Silva');

    await fillMemberDetails(user, MOCK_DUPLICATE_ID);
    await user.click(screen.getByRole('button', { name: 'Register member' }));

    expect(await screen.findByText('Already registered.', {}, READY)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find the existing member' })).toBeInTheDocument();
  });
});
