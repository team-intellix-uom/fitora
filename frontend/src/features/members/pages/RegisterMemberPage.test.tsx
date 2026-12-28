import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

// Lazy route: load the page module once so a cold import can't eat the 1 s
// findBy* timeout of the first test (see the auth page tests).
beforeAll(async () => {
  await import('./RegisterMemberPage');
}, 30_000);

// jsdom has no object URLs; the photo preview needs them.
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => server.events.removeAllListeners());

const PAGE_READY_TIMEOUT_MS = 5_000;
/** NIC of seed member MEM-000036 in the members mocks. */
const EXISTING_NIC = '196800110000';
/** NIC of archived seed member MEM-000027 (Hiruni Jayawardena, Colombo). */
const ARCHIVED_NIC = '199333410099';
const ARCHIVED_ID = '33333333-0000-0000-0001-000000000009';

async function renderWizard(role: 'OWNER' | 'RECEPTIONIST' = 'RECEPTIONIST') {
  const ui = renderApp({ route: '/app/members/new', user: signInAs(role) });
  await screen.findByRole(
    'heading',
    { name: 'Personal', level: 2 },
    { timeout: PAGE_READY_TIMEOUT_MS },
  );
  return ui;
}

const stepHeading = (name: string) => screen.findByRole('heading', { name, level: 2 });
const field = (label: RegExp) => screen.getByLabelText(label);
const photoFile = () => new File(['photo-bytes'], 'sanduni.png', { type: 'image/png' });
const next = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Next' }));

async function fillPersonal(user: UserEvent) {
  await user.type(field(/^First name/), 'Sanduni');
  await user.type(field(/^Last name/), 'Perera');
  await user.selectOptions(field(/^Gender/), 'FEMALE');
  await user.type(field(/^Date of birth/), '1995-04-12');
}

async function fillContact(user: UserEvent, email = '') {
  await user.type(field(/^Mobile phone/), '077 123 4567');
  if (email) await user.type(field(/^Email/), email);
  await user.type(field(/^Address line 1/), '12 Galle Rd');
  await user.type(field(/^City/), 'Colombo 03');
}

async function fillEmergencyContact(user: UserEvent) {
  await user.type(field(/^Name/), 'Kamala Perera');
  await user.type(field(/^Relationship/), 'Mother');
  await user.type(field(/^Phone/), '0711234567');
}

/** Personal → … → ID & photo, stopping on the ID step. */
async function fillUntilIdentity(user: UserEvent, homeBranchId?: string) {
  await fillPersonal(user);
  if (homeBranchId) await user.selectOptions(field(/^Home branch/), homeBranchId);
  await next(user);
  await stepHeading('Contact');
  await fillContact(user);
  await next(user);
  await stepHeading('Emergency contacts');
  await fillEmergencyContact(user);
  await next(user);
  await stepHeading('Health warnings');
  await next(user);
  await stepHeading('ID & photo');
}

/** Fill every step with a valid member and register them. */
async function registerValidMember(user: UserEvent, homeBranchId?: string) {
  await fillUntilIdentity(user, homeBranchId);
  await user.type(field(/^ID number/), '199510301234');
  await next(user);
  await stepHeading('Review');
  await user.click(screen.getByRole('button', { name: 'Register member' }));
  await screen.findByRole('heading', { name: 'Sanduni Perera is registered' });
}

const firstListRow = async () => {
  const table = await screen.findByRole('table', { name: 'Members' });
  return within(table).getAllByRole('row')[1];
};

describe('RegisterMemberPage', () => {
  it('stays on a step until its fields are valid', async () => {
    const { user } = await renderWizard();

    await next(user);

    expect(await screen.findByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText('Choose a gender')).toBeInTheDocument();
    expect(screen.getByText('Date of birth is required')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Personal', level: 2 })).toBeInTheDocument();
    // Later steps can't be skipped to.
    expect(screen.getByRole('button', { name: /Review/ })).toBeDisabled();
  });

  it('needs an email when portal access is requested', async () => {
    const { user } = await renderWizard();
    await fillPersonal(user);
    await next(user);
    await stepHeading('Contact');

    await fillContact(user);
    await user.click(screen.getByRole('checkbox', { name: 'Create portal access' }));
    await next(user);

    expect(await screen.findByText('An email is needed to create portal access')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Contact', level: 2 })).toBeInTheDocument();
  });

  it('registers a member with a health warning and a photo', async () => {
    let registered: Record<string, unknown> | undefined;
    let photoFor: string | undefined;
    server.use(
      // jsdom's FormData can't be sent by axios's Node adapter (it arrives as
      // text/plain), so the multipart mock can't parse it here; browsers are fine.
      http.put(apiUrl('/members/:id/photo'), ({ params }) => {
        photoFor = String(params.id);
        return HttpResponse.json({ photoUrl: 'data:image/png;base64,' });
      }),
    );
    server.events.on('response:mocked', ({ request, response }) => {
      if (request.method === 'POST' && new URL(request.url).pathname === '/api/v1/members') {
        void response
          .clone()
          .json()
          .then((body: Record<string, unknown>) => {
            registered = body;
          });
      }
    });
    const { user } = await renderWizard();

    await fillPersonal(user);
    await next(user);
    await stepHeading('Contact');
    await fillContact(user);
    await next(user);
    await stepHeading('Emergency contacts');
    await fillEmergencyContact(user);
    await next(user);
    await stepHeading('Health warnings');
    await user.click(screen.getByRole('button', { name: 'Add health warning' }));
    await user.type(field(/^Condition/), 'Asthma');
    await user.selectOptions(field(/^Severity/), 'HIGH');
    await next(user);
    await stepHeading('ID & photo');
    await user.type(field(/^ID number/), '199510301234');
    await user.upload(field(/^Upload photo/), photoFile());
    await next(user);
    await stepHeading('Review');

    const review = screen.getByRole('region', { name: 'Health warnings' });
    expect(review).toHaveTextContent('Asthma · High');
    expect(screen.getByRole('region', { name: 'Contact' })).toHaveTextContent('077 123 4567');
    expect(screen.getByRole('region', { name: 'ID & photo' })).toHaveTextContent('sanduni.png');

    await user.click(screen.getByRole('button', { name: 'Register member' }));

    expect(
      await screen.findByRole('heading', { name: 'Sanduni Perera is registered' }),
    ).toBeInTheDocument();
    expect(screen.getByText('MEM-000037')).toBeInTheDocument();
    await waitFor(() => expect(registered).toBeDefined());
    expect(photoFor).toBe(registered?.id);
    expect(screen.queryByText(/photo could not be uploaded/)).not.toBeInTheDocument();
    expect(registered).toMatchObject({
      phone: '+94771234567',
      idNumber: '199510301234',
      healthWarnings: [expect.objectContaining({ condition: 'Asthma', severity: 'HIGH' })],
    });
  });

  it('keeps the member when only the photo upload fails', async () => {
    server.use(
      http.put(apiUrl('/members/:id/photo'), () => HttpResponse.json({}, { status: 500 })),
    );
    const { user } = await renderWizard();
    await fillUntilIdentity(user);
    await user.type(field(/^ID number/), '199510301234');
    await user.upload(field(/^Upload photo/), photoFile());
    await next(user);
    await stepHeading('Review');

    await user.click(screen.getByRole('button', { name: 'Register member' }));

    expect(await screen.findByRole('heading', { name: /is registered$/ })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('The photo could not be uploaded');
  });

  it('rejects a photo that is not an image before uploading', async () => {
    const { user } = await renderWizard();
    await fillUntilIdentity(user);

    // The input's `accept` would filter the PDF out; a drag-and-drop or a picker
    // set to "All files" can still deliver one.
    await userEvent
      .setup({ applyAccept: false })
      .upload(field(/^Upload photo/), new File(['%PDF'], 'scan.pdf', { type: 'application/pdf' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Use a JPEG, PNG or WebP image.');
  });

  it('sends the member back to the ID step when the ID is already registered', async () => {
    const { user } = await renderWizard();
    await fillUntilIdentity(user);
    await user.type(field(/^ID number/), EXISTING_NIC);
    await next(user);
    await stepHeading('Review');

    await user.click(screen.getByRole('button', { name: 'Register member' }));

    await stepHeading('ID & photo');
    expect(
      await screen.findByText(/Another member is already registered with this ID/),
    ).toBeInTheDocument();
  });

  it('puts server field errors on the step that owns them', async () => {
    server.use(
      http.post(apiUrl('/members'), () =>
        HttpResponse.json(
          {
            status: 400,
            code: 'VALIDATION_FAILED',
            title: 'Bad Request',
            fieldErrors: [
              { field: 'emergencyContacts[0].phone', message: 'Not reachable', code: 'X' },
            ],
          },
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const { user } = await renderWizard();
    await fillUntilIdentity(user);
    await user.type(field(/^ID number/), '199510301234');
    await next(user);
    await stepHeading('Review');

    await user.click(screen.getByRole('button', { name: 'Register member' }));

    await stepHeading('Emergency contacts');
    const contact = screen.getByRole('group', { name: 'Contact 1' });
    expect(within(contact).getByText('Not reachable')).toBeInTheDocument();
  });

  it('shows the new member at the top of the members list', async () => {
    const { user } = await renderWizard();
    await registerValidMember(user);

    await user.click(screen.getByRole('link', { name: 'Back to members' }));

    const row = await firstListRow();
    expect(row).toHaveTextContent('Sanduni Perera');
    expect(row).toHaveTextContent('MEM-000037');
  });

  it("takes the owner to the new member's branch when it isn't the selected one", async () => {
    const { user, router } = await renderWizard('OWNER');
    await registerValidMember(user, ATLAS_NUGEGODA_BRANCH_ID);

    await user.click(screen.getByRole('link', { name: 'Back to members' }));

    await waitFor(() =>
      expect(router.state.location.search).toBe(`?branchId=${ATLAS_NUGEGODA_BRANCH_ID}`),
    );
    const row = await firstListRow();
    expect(row).toHaveTextContent('Sanduni Perera');
    expect(row).toHaveTextContent('Nugegoda');
  });

  describe('when an archived member has the entered ID', () => {
    /** Method + path of every request the wizard sends from here on. */
    function recordRequests() {
      const sent: string[] = [];
      server.events.on('request:start', ({ request }) => {
        sent.push(`${request.method} ${new URL(request.url).pathname}`);
      });
      return sent;
    }

    async function submitWithId(user: UserEvent, idNumber: string) {
      await fillUntilIdentity(user);
      await user.type(field(/^ID number/), idNumber);
      await next(user);
      await stepHeading('Review');
      await user.click(screen.getByRole('button', { name: 'Register member' }));
    }

    const matchDialog = () =>
      screen.findByRole('alertdialog', { name: 'An archived member with this ID exists' });

    it('registers directly when no archived member matches', async () => {
      const { user } = await renderWizard();
      const sent = recordRequests();

      await submitWithId(user, '199510301234');

      expect(
        await screen.findByRole('heading', { name: 'Sanduni Perera is registered' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(sent).toContain('GET /api/v1/members');
      expect(sent).toContain('POST /api/v1/members');
    });

    it('asks what to do before registering', async () => {
      const { user } = await renderWizard();
      const sent = recordRequests();

      await submitWithId(user, ARCHIVED_NIC);

      const dialog = await matchDialog();
      expect(dialog).toHaveTextContent('MEM-000027');
      expect(dialog).toHaveTextContent('Hiruni Jayawardena');
      expect(dialog).toHaveTextContent(/archived \d/);
      expect(sent).not.toContain('POST /api/v1/members');
    });

    it('restores the member and opens their profile', async () => {
      const { user, router } = await renderWizard();
      const sent = recordRequests();
      await submitWithId(user, ARCHIVED_NIC);
      const dialog = await matchDialog();

      await user.click(within(dialog).getByRole('button', { name: 'Restore member' }));

      await waitFor(() =>
        expect(router.state.location.pathname).toBe(`/app/members/${ARCHIVED_ID}`),
      );
      expect(await screen.findByText('Hiruni Jayawardena restored as MEM-000027')).toBeVisible();
      expect(sent).toContain(`POST /api/v1/members/${ARCHIVED_ID}/restore`);
      expect(sent).not.toContain('POST /api/v1/members');
    });

    it('registers a new member when asked to', async () => {
      const { user } = await renderWizard();
      const sent = recordRequests();
      await submitWithId(user, ARCHIVED_NIC);
      const dialog = await matchDialog();

      await user.click(within(dialog).getByRole('button', { name: 'Register as new member' }));

      expect(
        await screen.findByRole('heading', { name: 'Sanduni Perera is registered' }),
      ).toBeInTheDocument();
      expect(sent).toContain('POST /api/v1/members');
      expect(sent.some((r) => r.endsWith('/restore'))).toBe(false);
    });

    it('goes back to the form on cancel without saving anything', async () => {
      const { user } = await renderWizard();
      const sent = recordRequests();
      await submitWithId(user, ARCHIVED_NIC);
      const dialog = await matchDialog();

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(screen.getByRole('heading', { name: 'Review', level: 2 })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'ID & photo' })).toHaveTextContent(ARCHIVED_NIC);
      expect(sent).not.toContain('POST /api/v1/members');
      expect(sent.some((r) => r.endsWith('/restore'))).toBe(false);
    });

    it('explains when another member now holds the ID', async () => {
      server.use(
        http.post(apiUrl('/members/:id/restore'), () =>
          HttpResponse.json(
            {
              status: 409,
              code: 'ID_NUMBER_ALREADY_EXISTS',
              title: 'Conflict',
              fieldErrors: [],
              existingMemberId: 'other',
              existingMemberNumber: 'MEM-000099',
            },
            { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
          ),
        ),
      );
      const { user, router } = await renderWizard();
      await submitWithId(user, ARCHIVED_NIC);
      const dialog = await matchDialog();

      await user.click(within(dialog).getByRole('button', { name: 'Restore member' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        "MEM-000027 can't be restored: another active member is now registered with this ID.",
      );
      expect(within(dialog).getByRole('button', { name: 'Restore member' })).toBeDisabled();
      expect(router.state.location.pathname).toBe('/app/members/new');
    });
  });
});
