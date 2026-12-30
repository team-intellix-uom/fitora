import { screen, within } from '@testing-library/react';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { MOCK_TRAINERS } from '../mocks';
import { signInAs } from '../testUtils';

const T = MOCK_TRAINERS;

async function renderProfile(trainerId: string, role: Role = 'OWNER', name?: string) {
  const result = renderApp({ route: `/app/trainers/${trainerId}`, user: signInAs(role) });
  if (name) await screen.findByRole('heading', { level: 1, name });
  return result;
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('Trainer profile', () => {
  it('shows contact, specialisations, branches and qualifications', async () => {
    await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    expect(screen.getByText('trainer@atlasfitness.lk')).toBeInTheDocument();
    expect(screen.getByText('+94771500100')).toBeInTheDocument();
    const specialisations = within(screen.getByRole('list', { name: 'Specialisations' }));
    expect(specialisations.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Strength',
      'Weight loss',
      'Powerlifting',
    ]);
    expect(screen.getByText('Colombo, Nugegoda')).toBeInTheDocument();
    expect(screen.getByText('Certified Personal Trainer')).toBeInTheDocument();
    expect(screen.getByText('NASM · 2018')).toBeInTheDocument();
    expect(screen.getByText('Valid until 30 Jun 2027')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All trainers/ })).toHaveAttribute(
      'href',
      '/app/trainers',
    );
  });

  it('shows the weekly availability and upcoming leave', async () => {
    await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    const monday = (await screen.findByText('Monday')).closest('div');
    expect(monday).toHaveTextContent('06:00–12:00 · Colombo');
    expect(monday).toHaveTextContent('16:00–20:00 · Colombo');
    expect(screen.getByText('Tuesday').closest('div')).toHaveTextContent('07:00–13:00 · Nugegoda');
    expect(screen.getByText('Sunday').closest('div')).toHaveTextContent('Not available');
    expect(await screen.findByText('Coaching course')).toBeInTheDocument();
  });

  it('marks a trainer who is on leave today', async () => {
    await renderProfile(T.ruwan, 'OWNER', 'Ruwan Fernando');
    expect(await screen.findByText('On leave now')).toBeInTheDocument();
    expect(screen.getByText('Annual leave')).toBeInTheDocument();
    expect(screen.getByText('On leave')).toBeInTheDocument();
  });

  it('lists the members assigned to the trainer', async () => {
    await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    const table = within(await screen.findByRole('table', { name: 'Assigned members' }));
    const links = await table.findAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/^\/app\/members\//));
  });

  it('shows an empty state when nobody is assigned', async () => {
    await renderProfile(T.tharushi, 'OWNER', 'Tharushi Silva');
    expect(await screen.findByText('No assigned members')).toBeInTheDocument();
  });

  it('lets a trainer open their own profile from /me, without the list link', async () => {
    renderApp({ route: '/app/trainers/me', user: signInAs('TRAINER') });
    await screen.findByRole('heading', { level: 1, name: 'Kasun Jayasuriya' });
    expect(screen.queryByRole('link', { name: /All trainers/ })).not.toBeInTheDocument();
  });

  it("does not let a trainer open someone else's profile", async () => {
    await renderProfile(T.ruwan, 'TRAINER');
    expect(await screen.findByText("You can't open this profile")).toBeInTheDocument();
  });

  it('says when the trainer does not exist', async () => {
    await renderProfile(crypto.randomUUID(), 'RECEPTIONIST');
    expect(await screen.findByText('Trainer not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All trainers/ })).toBeInTheDocument();
  });
});
