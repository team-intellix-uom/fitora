import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import {
  getMemberProfileTabs,
  registerMemberProfileTab,
  type MemberProfileTab,
} from '../profileTabs';
import { signInAs } from '../testUtils';

// Lazy route + lazy tabs: load them once so a cold import can't eat the 1 s
// findBy* timeout of the first test.
beforeAll(async () => {
  await Promise.all([
    import('./MemberProfilePage'),
    import('../components/tabs/OverviewTab'),
    import('../components/tabs/DocumentsTab'),
    import('../components/tabs/NotesTab'),
  ]);
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

/** Seed members (see mocks.ts): Colombo unless noted. */
const NEWEST = '22222222-0000-0000-0000-000000000001'; // MEM-000036, trainer Kasun, 2 notes, 1 document
const WITH_HIGH_WARNING = '33333333-0000-0000-0001-000000000001'; // knee injury, no trainer
const NUGEGODA = '33333333-0000-0000-0001-000000000002';
const ARCHIVED = '33333333-0000-0000-0001-000000000009';

async function renderProfile(role: Role, memberId: string, query = '') {
  const ui = renderApp({ route: `/app/members/${memberId}${query}`, user: signInAs(role) });
  await screen.findByRole('tablist', {}, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent);

/**
 * renderApp loads every feature, and any of them may register profile tabs, so
 * never pin the full tab list here: check our own tabs, and the registry's order.
 */
const BUILT_IN_TABS = ['Overview', 'Documents', 'Notes'];
const builtInTabNames = () => tabNames().filter((name) => BUILT_IN_TABS.includes(name ?? ''));
const registeredTabNames = (role: Role) => getMemberProfileTabs(role).map((t) => t.label);

/** Registers a fake tab for one test (use a `test-` id, so it can't replace a real one). */
const unregisterTestTabs: (() => void)[] = [];
function registerTestTab(tab: MemberProfileTab): () => void {
  const off = registerMemberProfileTab(tab);
  unregisterTestTabs.push(off);
  return off;
}
afterEach(() => {
  unregisterTestTabs.splice(0).forEach((off) => off());
});

function expectBetweenOverviewAndDocuments(name: string) {
  const names = tabNames();
  expect(names).toContain(name);
  expect(names.indexOf(name)).toBeGreaterThan(names.indexOf('Overview'));
  expect(names.indexOf(name)).toBeLessThan(names.indexOf('Documents'));
}

const panel = () => screen.getByRole('tabpanel');

describe('MemberProfilePage', () => {
  it('shows the header with number, status, branch and trainer', async () => {
    await renderProfile('RECEPTIONIST', NEWEST);

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    const header = screen.getByText('Member number').closest('dl');
    expect(header).toHaveTextContent('MEM-000036');
    expect(header).toHaveTextContent('Active');
    expect(header).toHaveTextContent('Colombo');
    expect(header).toHaveTextContent('Kasun Jayasuriya');
    // No active warnings → no banner.
    expect(screen.queryByRole('note', { name: 'Health warnings' })).not.toBeInTheDocument();
  });

  it('shows active health warnings in a banner', async () => {
    await renderProfile('RECEPTIONIST', WITH_HIGH_WARNING);

    const banner = screen.getByRole('note', { name: 'Health warnings' });
    expect(banner).toHaveTextContent('Knee injury (ACL repair)');
    expect(banner).toHaveTextContent('High severity');
    expect(screen.getByText('Member number').closest('dl')).toHaveTextContent('Not assigned');
  });

  it.each<Role>(['OWNER', 'RECEPTIONIST'])('shows %s the built-in tabs in order', async (role) => {
    await renderProfile(role, NEWEST);
    expect(builtInTabNames()).toEqual(['Overview', 'Documents', 'Notes']);
    expect(tabNames()).toEqual(registeredTabNames(role));
    expect(await within(panel()).findByText('Emergency contacts')).toBeInTheDocument();
  });

  it('gives a trainer the overview, but no documents or notes', async () => {
    await renderProfile('TRAINER', NEWEST);
    expect(builtInTabNames()).toEqual(['Overview']);
  });

  it('renders tabs registered by other features, in order and by role', async () => {
    registerTestTab({
      id: 'test-invoices',
      label: 'Test invoices',
      order: 40,
      roles: ['OWNER'],
      component: () => <p>Invoices of this member</p>,
    });

    const { user, unmount } = await renderProfile('OWNER', NEWEST);
    expectBetweenOverviewAndDocuments('Test invoices');
    expect(tabNames()).toEqual(registeredTabNames('OWNER'));
    await user.click(screen.getByRole('tab', { name: 'Test invoices' }));
    expect(within(panel()).getByText('Invoices of this member')).toBeInTheDocument();
    unmount();

    await renderProfile('RECEPTIONIST', NEWEST);
    expect(tabNames()).not.toContain('Test invoices');
  });

  it('keeps the built-in tabs intact when another feature adds one between them', async () => {
    const before = getMemberProfileTabs();
    const off = registerTestTab({
      id: 'test-extra',
      label: 'Test extra',
      order: 20,
      component: () => <p>Extra</p>,
    });

    await renderProfile('RECEPTIONIST', NEWEST);
    expectBetweenOverviewAndDocuments('Test extra');
    expect(builtInTabNames()).toEqual(['Overview', 'Documents', 'Notes']);

    off();
    expect(getMemberProfileTabs()).toEqual(before);
  });

  it('keeps the tab in the URL and supports arrow keys', async () => {
    const { user, router } = await renderProfile('RECEPTIONIST', NEWEST, '?tab=notes');
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true');

    screen.getByRole('tab', { name: 'Notes' }).focus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveFocus();
    expect(router.state.location.search).toBe('');

    // The tab after Overview may belong to any feature.
    const second = getMemberProfileTabs('RECEPTIONIST')[1]!;
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: second.label })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(router.state.location.search).toBe(`?tab=${second.id}`);

    await user.click(screen.getByRole('tab', { name: 'Documents' }));
    expect(router.state.location.search).toBe('?tab=documents');
  });

  it('falls back to the first tab for a tab the role may not see', async () => {
    await renderProfile('TRAINER', NEWEST, '?tab=notes');
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows access denied outside the caller’s branches or assignments', async () => {
    renderApp({ route: `/app/members/${NUGEGODA}`, user: signInAs('RECEPTIONIST') });
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Access denied' },
        { timeout: PAGE_READY_TIMEOUT_MS },
      ),
    ).toBeInTheDocument();
  });

  it('shows not found for an unknown member', async () => {
    renderApp({
      route: '/app/members/00000000-0000-0000-0000-00000000dead',
      user: signInAs('OWNER'),
    });
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Member not found' },
        { timeout: PAGE_READY_TIMEOUT_MS },
      ),
    ).toBeInTheDocument();
  });

  describe('notes', () => {
    it('lists pinned notes first and adds, pins and deletes notes', async () => {
      const { user } = await renderProfile('RECEPTIONIST', NEWEST, '?tab=notes');
      const list = await within(panel()).findByRole('list', { name: 'Notes' });
      const items = () => within(list).getAllByRole('listitem');
      expect(items()).toHaveLength(2);
      expect(items()[0]).toHaveTextContent('Pinned');

      await user.type(within(panel()).getByLabelText(/New note/), 'Paid by bank transfer.');
      await user.click(within(panel()).getByRole('button', { name: 'Add note' }));
      await waitFor(() => expect(items()).toHaveLength(3));
      const added = items().find((i) => i.textContent?.includes('Paid by bank transfer.'));
      expect(added).toHaveTextContent('Dilini Fernando');

      await user.click(within(added!).getByRole('button', { name: 'Pin' }));
      await waitFor(() =>
        expect(items().filter((i) => i.textContent?.includes('Pinned'))).toHaveLength(2),
      );

      const target = items().find((i) => i.textContent?.includes('Paid by bank transfer.'))!;
      await user.click(within(target).getByRole('button', { name: 'Delete' }));
      await user.click(await screen.findByRole('button', { name: 'Delete note' }));
      await waitFor(() => expect(items()).toHaveLength(2));
    });

    it('does not post an empty note', async () => {
      const { user } = await renderProfile('RECEPTIONIST', NEWEST, '?tab=notes');
      await within(panel()).findByRole('list', { name: 'Notes' });
      await user.click(within(panel()).getByRole('button', { name: 'Add note' }));
      expect(await within(panel()).findByText('Write a note first')).toBeInTheDocument();
    });
  });

  describe('documents', () => {
    it('lists, uploads and deletes documents', async () => {
      // jsdom's FormData can't be sent by axios's Node adapter (it arrives as
      // text/plain), so the multipart mock can't parse it here; browsers are fine.
      let uploads = 0;
      server.use(
        http.post(apiUrl('/members/:id/documents'), () => {
          uploads += 1;
          return HttpResponse.json(
            {
              id: '77777777-0000-0000-0000-0000000000ff',
              fileName: 'waiver.pdf',
              contentType: 'application/pdf',
              sizeBytes: 2048,
              category: 'WAIVER',
              description: null,
              url: 'data:application/pdf;base64,',
              uploadedById: 'x',
              uploadedByName: 'Dilini Fernando',
              uploadedAt: new Date().toISOString(),
            },
            { status: 201 },
          );
        }),
      );
      const { user } = await renderProfile('RECEPTIONIST', NEWEST, '?tab=documents');
      const list = await within(panel()).findByRole('list', { name: 'Documents' });
      expect(within(list).getByRole('link', { name: 'nic-front.png' })).toBeInTheDocument();

      // Category is required before uploading.
      await user.upload(
        within(panel()).getByLabelText(/^File/),
        new File(['%PDF'], 'waiver.pdf', { type: 'application/pdf' }),
      );
      await user.click(within(panel()).getByRole('button', { name: 'Upload' }));
      expect(await within(panel()).findByText('Choose a category')).toBeInTheDocument();
      expect(uploads).toBe(0);

      await user.selectOptions(within(panel()).getByLabelText(/^Category/), 'WAIVER');
      await user.click(within(panel()).getByRole('button', { name: 'Upload' }));
      expect(await screen.findByText('waiver.pdf uploaded')).toBeInTheDocument();
      expect(uploads).toBe(1);

      await user.click(within(list).getByRole('button', { name: 'Delete nic-front.png' }));
      await user.click(await screen.findByRole('button', { name: 'Delete document' }));
      await waitFor(() =>
        expect(
          within(panel()).queryByRole('link', { name: 'nic-front.png' }),
        ).not.toBeInTheDocument(),
      );
    });

    it('rejects unsupported files before uploading', async () => {
      await renderProfile('RECEPTIONIST', NEWEST, '?tab=documents');
      await within(panel()).findByRole('list', { name: 'Documents' });

      await userEvent
        .setup({ applyAccept: false })
        .upload(
          within(panel()).getByLabelText(/^File/),
          new File(['x'], 'notes.docx', { type: 'application/msword' }),
        );

      expect(within(panel()).getByText('Use a PDF, JPEG or PNG file.')).toBeInTheDocument();
    });
  });

  it('makes an archived member read-only', async () => {
    await renderProfile('OWNER', ARCHIVED, '?tab=notes');

    expect(screen.getByText(/Archived on/).closest('p')).toHaveTextContent('Moved abroad');
    expect(
      await within(panel()).findByText(/Restore them to add or change notes/),
    ).toBeInTheDocument();
    expect(within(panel()).queryByRole('button', { name: 'Add note' })).not.toBeInTheDocument();
  });
});
