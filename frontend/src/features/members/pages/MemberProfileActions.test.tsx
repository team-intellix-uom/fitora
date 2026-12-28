import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

// Lazy route + lazy tabs: load them once so a cold import can't eat the 1 s
// findBy* timeout of the first test.
beforeAll(async () => {
  await Promise.all([import('./MemberProfilePage'), import('../components/tabs/OverviewTab')]);
}, 30_000);

// jsdom has no object URLs; the photo preview needs them.
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

const PAGE_READY_TIMEOUT_MS = 5_000;
/** Seed members (see mocks.ts), Colombo. */
const NEWEST = '22222222-0000-0000-0000-000000000001';
const WITH_HIGH_WARNING = '33333333-0000-0000-0001-000000000001';
const ARCHIVED = '33333333-0000-0000-0001-000000000009';

async function renderProfile(role: Role, memberId = NEWEST) {
  const ui = renderApp({ route: `/app/members/${memberId}`, user: signInAs(role) });
  await screen.findByRole('tablist', {}, { timeout: PAGE_READY_TIMEOUT_MS });
  // Overview tab content (lazy) is there.
  await screen.findByRole('heading', { name: 'Emergency contacts' });
  return ui;
}

const drawer = (name: string) => screen.findByRole('dialog', { name });

describe('member profile actions', () => {
  it('archives and restores a member after confirmation', async () => {
    const { user } = await renderProfile('RECEPTIONIST');

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    const confirm = await screen.findByRole('alertdialog', { name: /^Archive / });
    // Focus starts on Cancel: Enter never archives by accident.
    expect(within(confirm).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(within(confirm).getByRole('button', { name: 'Archive member' }));

    expect(await screen.findByText(/Archived on/)).toBeInTheDocument();
    expect(screen.getByText('Member number').closest('dl')).toHaveTextContent('Archived');
    expect(screen.queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit personal details' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore member' }));
    const restore = await screen.findByRole('alertdialog', { name: /^Restore / });
    await user.click(within(restore).getByRole('button', { name: 'Restore member' }));

    await waitFor(() => expect(screen.queryByText(/Archived on/)).not.toBeInTheDocument());
    expect(screen.getByText('Member number').closest('dl')).toHaveTextContent('Active');
  });

  it('keeps the member when archiving is cancelled', async () => {
    const { user } = await renderProfile('OWNER');
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(screen.queryByText(/Archived on/)).not.toBeInTheDocument();
  });

  it('offers erasing only to the owner, and only for archived members', async () => {
    const eraseButton = () => screen.queryByRole('button', { name: 'Erase personal data' });

    const active = await renderProfile('OWNER');
    expect(eraseButton()).not.toBeInTheDocument();
    active.unmount();

    const reception = await renderProfile('RECEPTIONIST', ARCHIVED);
    expect(screen.getByRole('button', { name: 'Restore member' })).toBeInTheDocument();
    expect(eraseButton()).not.toBeInTheDocument();
    reception.unmount();

    await renderProfile('OWNER', ARCHIVED);
    expect(eraseButton()).toBeInTheDocument();
  });

  it('erases personal data once the member number is typed', async () => {
    const { user } = await renderProfile('OWNER', ARCHIVED);
    const number = /MEM-\d{6}/.exec(
      screen.getByText('Member number').closest('dl')?.textContent ?? '',
    )![0];

    await user.click(screen.getByRole('button', { name: 'Erase personal data' }));
    const dialog = await screen.findByRole('alertdialog', { name: /^Erase personal data of / });
    expect(dialog).toHaveTextContent("This can't be undone.");
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    const confirm = within(dialog).getByRole('button', { name: 'Erase personal data' });
    const input = within(dialog).getByRole('textbox', { name: /to confirm/ });
    expect(confirm).toBeDisabled();

    // Neither a partial number nor Enter gets through.
    await user.type(input, `${number.slice(0, -1)}{Enter}`);
    expect(confirm).toBeDisabled();
    expect(screen.queryByText(/Personal data erased on/)).not.toBeInTheDocument();
    await user.type(input, number.slice(-1));
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(await screen.findByText(/Personal data erased on/)).toBeInTheDocument();
    expect(await screen.findByText(`Personal data of ${number} erased`)).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Erased member' })).toBeInTheDocument();
    const facts = screen.getByText('Member number').closest('dl')!;
    expect(within(facts).getByText('Erased')).toBeInTheDocument();
    expect(facts).toHaveTextContent(number);
    for (const name of [/^Edit/, /Restore/, /Erase/, /Archive/, /photo/, 'Member card']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('gives a trainer no actions', async () => {
    await renderProfile('TRAINER');
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Member card' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /photo/ })).not.toBeInTheDocument();
  });

  it('edits details in a drawer and validates before saving', async () => {
    const { user } = await renderProfile('RECEPTIONIST');

    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    const form = await drawer('Edit details');
    const phone = within(form).getByLabelText(/^Mobile phone/);
    expect((phone as HTMLInputElement).value).toMatch(/^07\d \d{3} \d{4}$/);

    await user.clear(within(form).getByLabelText(/^First name/));
    await user.click(within(form).getByRole('button', { name: 'Save details' }));
    expect(await within(form).findByText('First name is required')).toBeInTheDocument();

    await user.type(within(form).getByLabelText(/^First name/), 'Dinesh');
    await user.clear(phone);
    await user.type(phone, '0719998877');
    await user.selectOptions(within(form).getByLabelText(/^Status/), 'INACTIVE');
    await user.click(within(form).getByRole('button', { name: 'Save details' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('071 999 8877')).toBeInTheDocument();
    expect(screen.getByText('Member number').closest('dl')).toHaveTextContent('Inactive');
  });

  it('shows a duplicate ID from the server on the ID field', async () => {
    const { user } = await renderProfile('OWNER');
    await user.click(screen.getByRole('button', { name: 'Edit personal details' }));
    const form = await drawer('Edit details');

    const idNumber = within(form).getByLabelText(/^ID number/);
    await user.clear(idNumber);
    // NIC of seed member MEM-000035 (see mocks.ts).
    await user.type(idNumber, '197503810011');
    await user.click(within(form).getByRole('button', { name: 'Save details' }));

    expect(
      await within(form).findByText('Another member is already registered with this ID.'),
    ).toBeInTheDocument();
  });

  it('adds an emergency contact', async () => {
    const { user } = await renderProfile('RECEPTIONIST');
    await user.click(screen.getByRole('button', { name: 'Edit emergency contacts' }));
    const form = await drawer('Emergency contacts');

    await user.click(within(form).getByRole('button', { name: 'Add another contact' }));
    const second = within(form).getByRole('group', { name: 'Contact 2' });
    await user.type(within(second).getByLabelText(/^Name/), 'Nimali Silva');
    await user.type(within(second).getByLabelText(/^Relationship/), 'Sister');
    await user.type(within(second).getByLabelText(/^Phone/), '0712223344');
    await user.click(within(form).getByRole('button', { name: 'Save contacts' }));

    expect(await screen.findByText('Nimali Silva')).toBeInTheDocument();
    expect(screen.getByText('071 222 3344')).toBeInTheDocument();
  });

  it('resolves a health warning and removes it from the banner', async () => {
    const { user } = await renderProfile('RECEPTIONIST', WITH_HIGH_WARNING);
    expect(screen.getByRole('note', { name: 'Health warnings' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit health warnings' }));
    const form = await drawer('Health warnings');
    // Saved warnings are deactivated, not deleted.
    expect(within(form).queryByRole('button', { name: /Remove warning/ })).not.toBeInTheDocument();
    await user.click(within(form).getByRole('checkbox', { name: /Still active/ }));
    await user.click(within(form).getByRole('button', { name: 'Save warnings' }));

    await waitFor(() =>
      expect(screen.queryByRole('note', { name: 'Health warnings' })).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Resolved')).toBeInTheDocument();
  });

  it('shows the member card and issues a new QR code', async () => {
    const { user } = await renderProfile('RECEPTIONIST');

    await user.click(screen.getByRole('button', { name: 'Member card' }));
    const modal = await screen.findByRole('dialog', { name: 'Member card' });
    expect(within(modal).getByRole('figure')).toHaveTextContent('MEM-000036');
    const qrBefore = within(modal).getByTitle(/Check-in QR code/).parentElement?.innerHTML;

    await user.click(within(modal).getByRole('button', { name: 'Issue a new QR code' }));
    expect(within(modal).getByRole('alert')).toHaveTextContent('stops working at once');
    await user.click(within(modal).getByRole('button', { name: 'Issue new QR code' }));

    expect(await screen.findByText('New QR code issued')).toBeInTheDocument();
    expect(within(modal).getByTitle(/Check-in QR code/).parentElement?.innerHTML).not.toBe(
      qrBefore,
    );
  });

  it('adds a photo from the profile', async () => {
    // jsdom's FormData can't be sent by axios's Node adapter (it arrives as
    // text/plain), so the multipart mock can't parse it here; browsers are fine.
    let uploads = 0;
    server.use(
      http.put(apiUrl('/members/:id/photo'), () => {
        uploads += 1;
        return HttpResponse.json({ photoUrl: 'data:image/png;base64,' });
      }),
    );
    const { user } = await renderProfile('RECEPTIONIST');

    await user.click(screen.getByRole('button', { name: 'Add photo' }));
    const form = await drawer('Member photo');
    expect(within(form).getByRole('button', { name: 'Save photo' })).toBeDisabled();
    await user.upload(
      within(form).getByLabelText(/Upload photo/),
      new File(['img'], 'me.png', { type: 'image/png' }),
    );
    await user.click(within(form).getByRole('button', { name: 'Save photo' }));

    expect(await screen.findByText('Photo updated')).toBeInTheDocument();
    expect(uploads).toBe(1);
  });
});
