/**
 * MSW handlers for the auth module, built from docs/api/auth.md. Used by tests
 * via `server.use(...authHandlers)`. TODO(F2): also register them in the shared
 * browser worker (src/mocks) so the dev server can run against them.
 *
 * Mock accounts (password `Password1` unless noted):
 *   gym slug `powerhouse-colombo`: owner@, reception@, trainer@, finance@,
 *     member@ and unverified@ powerhouse.lk
 *   platform (no slug): admin@fitora.lk
 *   any password, any slug: locked@test.lk → ACCOUNT_LOCKED,
 *     disabled@test.lk → ACCOUNT_DISABLED, suspended@test.lk → TENANT_NOT_OPERATIONAL
 * Staff users: the staff accounts above plus an invited, an inactive and a
 *   two-branch user; callers must be OWNER. Audit log: ~2 months of events.
 * Token links: `valid-token` works, `expired-token` → TOKEN_EXPIRED,
 *   `used-token` → INVITATION_ALREADY_ACCEPTED, anything else → TOKEN_INVALID.
 */
import { http, HttpResponse, type JsonBodyType } from 'msw';

import type { PageResponse } from '@/lib/api/types';
import {
  toAuthUser,
  tokenStore,
  type ApiAuthUser,
  type AuthUser,
  type LoginRequest,
  type TokenResponse,
} from '@/lib/auth';

import type {
  AuditLogEntry,
  InviteStaffRequest,
  LoginAttempt,
  Session,
  StaffUser,
  UpdateStaffRequest,
} from './types';

const url = (path: string) => `*/api/v1${path}`;

export const MOCK_PASSWORD = 'Password1';
export const MOCK_TENANT_SLUG = 'powerhouse-colombo';

const TENANT_ID = '00000000-0000-0000-0000-0000000000aa';
export const MOCK_BRANCH_IDS = {
  colombo: '00000000-0000-0000-0000-0000000000b1',
  kandy: '00000000-0000-0000-0000-0000000000b2',
} as const;

function account(
  id: string,
  fullName: string,
  email: string,
  role: ApiAuthUser['role'],
  extra: Partial<ApiAuthUser> = {},
): ApiAuthUser {
  const platform = role === 'SUPER_ADMIN';
  return {
    id: `11111111-0000-0000-0000-0000000000${id}`,
    fullName,
    email,
    role,
    tenantId: platform ? null : TENANT_ID,
    tenantName: platform ? null : 'PowerHouse Fitness Colombo',
    branchIds: role === 'OWNER' || platform ? [] : [MOCK_BRANCH_IDS.colombo],
    memberId: role === 'MEMBER' ? '22222222-0000-0000-0000-000000000001' : null,
    emailVerified: true,
    ...extra,
  };
}

/** The account an accepted invitation signs in as. */
const invitedReceptionist = account(
  '02',
  'Dilini Fernando',
  'reception@powerhouse.lk',
  'RECEPTIONIST',
);

export const MOCK_ACCOUNTS: ApiAuthUser[] = [
  account('01', 'Nimal Perera', 'owner@powerhouse.lk', 'OWNER'),
  invitedReceptionist,
  account('03', 'Kasun Jayasuriya', 'trainer@powerhouse.lk', 'TRAINER', {
    branchIds: [MOCK_BRANCH_IDS.colombo, MOCK_BRANCH_IDS.kandy],
  }),
  account('04', 'Tharushi Silva', 'finance@powerhouse.lk', 'FINANCE'),
  account('05', 'Ruwan Bandara', 'member@powerhouse.lk', 'MEMBER'),
  account('06', 'Sahan Wickramasinghe', 'unverified@powerhouse.lk', 'RECEPTIONIST', {
    emailVerified: false,
    branchIds: [MOCK_BRANCH_IDS.kandy],
  }),
  account('99', 'Fitora Operator', 'admin@fitora.lk', 'SUPER_ADMIN'),
];

function problem(
  status: number,
  code: string,
  title: string,
  extra: Record<string, JsonBodyType> = {},
) {
  return HttpResponse.json({ type: 'about:blank', status, code, title, ...extra }, { status });
}

/** Mock access tokens carry the user id so handlers know who is calling. */
const tokenFor = (user: ApiAuthUser) => `mock.${user.id}`;

export function mockUserFromRequest(request: Request): ApiAuthUser | undefined {
  const auth = request.headers.get('authorization') ?? '';
  const id = auth.startsWith('Bearer mock.') ? auth.slice('Bearer mock.'.length) : null;
  return MOCK_ACCOUNTS.find((u) => u.id === id);
}

function tokenResponse(user: ApiAuthUser): TokenResponse {
  return { accessToken: tokenFor(user), expiresIn: 900, user };
}

/** Stands in for the httpOnly refresh cookie. */
let sessionUserId: string | null = null;

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

function initialSessions(): Session[] {
  return [
    {
      id: '33333333-0000-0000-0000-000000000001',
      device: 'Chrome on Windows',
      ip: '203.94.72.15',
      location: 'Colombo, LK',
      createdAt: minutesAgo(60 * 26),
      lastSeenAt: minutesAgo(1),
      current: true,
    },
    {
      id: '33333333-0000-0000-0000-000000000002',
      device: 'Safari on iPhone',
      ip: '112.134.201.8',
      location: 'Kandy, LK',
      createdAt: minutesAgo(60 * 24 * 5),
      lastSeenAt: minutesAgo(60 * 3),
      current: false,
    },
    {
      id: '33333333-0000-0000-0000-000000000003',
      device: 'Firefox on macOS',
      ip: '175.157.44.120',
      location: null,
      createdAt: minutesAgo(60 * 24 * 12),
      lastSeenAt: minutesAgo(60 * 24 * 2),
      current: false,
    },
  ];
}

let sessions = initialSessions();

export function resetAuthMocks(): void {
  sessionUserId = null;
  sessions = initialSessions();
  staffUsers = initialStaffUsers();
}

/** Test helper: sign in as a mock account (sets the access token the handlers expect). */
export function mockSignIn(email: string): AuthUser {
  const user = MOCK_ACCOUNTS.find((u) => u.email === email);
  if (!user) throw new Error(`No mock account ${email}`);
  sessionUserId = user.id;
  tokenStore.set(tokenFor(user));
  return toAuthUser(user);
}

/** Recent sign-in attempts for a user, newest first. */
export function mockLoginHistory(userId: string): LoginAttempt[] {
  const devices = ['Chrome on Windows', 'Safari on iPhone', 'Chrome on Android'];
  const seed = Number.parseInt(userId.slice(-2), 16) || 1;
  return Array.from({ length: 14 }, (_, i) => {
    const failed = (i + seed) % 5 === 0;
    return {
      id: `44444444-0000-0000-${userId.slice(-4)}-${String(i).padStart(12, '0')}`,
      at: minutesAgo(i * 60 * 19 + seed * 7),
      ip: `203.94.${70 + (i % 4)}.${10 + ((i * 7 + seed) % 200)}`,
      device: devices[(i + seed) % devices.length] ?? 'Unknown device',
      success: !failed,
      failureCode: failed ? 'INVALID_CREDENTIALS' : null,
    };
  });
}

/** Slice a list into a Spring-style page using ?page&size from the request. */
export function mockPage<T>(items: T[], request: Request): PageResponse<T> {
  const params = new URL(request.url).searchParams;
  const page = Number(params.get('page') ?? 0);
  const size = Number(params.get('size') ?? 20);
  return {
    content: items.slice(page * size, page * size + size),
    page,
    size,
    totalElements: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

const unauthenticated = () => problem(401, 'UNAUTHENTICATED', 'Unauthorized');

function tokenProblem(token: string | null) {
  if (token === 'expired-token') return problem(400, 'TOKEN_EXPIRED', 'Link expired');
  if (token !== 'valid-token') return problem(400, 'TOKEN_INVALID', 'Invalid link');
  return null;
}

function passwordProblem(password: string) {
  if (password.length < 8 || !/\p{L}/u.test(password) || !/\d/.test(password)) {
    return problem(400, 'PASSWORD_POLICY', 'Password does not meet the policy', {
      fieldErrors: [
        { field: 'newPassword', code: 'TOO_SHORT', message: 'Password does not meet the policy' },
      ],
    });
  }
  return null;
}

const sessionHandlers = [
  http.post(url('/auth/login'), async ({ request }) => {
    const { tenantSlug, email, password } = (await request.json()) as LoginRequest;
    const normalized = email.trim().toLowerCase();

    if (normalized === 'locked@test.lk') {
      return problem(423, 'ACCOUNT_LOCKED', 'Account locked', {
        detail: 'Too many failed sign-in attempts.',
        lockedUntil: new Date(Date.now() + 15 * 60_000).toISOString(),
      });
    }
    if (normalized === 'disabled@test.lk') {
      return problem(403, 'ACCOUNT_DISABLED', 'Account disabled');
    }
    if (normalized === 'suspended@test.lk') {
      return problem(403, 'TENANT_NOT_OPERATIONAL', 'Gym not operational');
    }

    const user = MOCK_ACCOUNTS.find((u) => u.email === normalized);
    const slugMatches =
      user?.role === 'SUPER_ADMIN' ? !tenantSlug : tenantSlug === MOCK_TENANT_SLUG;
    if (!user || !slugMatches || password !== MOCK_PASSWORD) {
      return problem(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
    }
    sessionUserId = user.id;
    return HttpResponse.json(tokenResponse(user));
  }),

  http.post(url('/auth/refresh'), () => {
    const user = MOCK_ACCOUNTS.find((u) => u.id === sessionUserId);
    return user
      ? HttpResponse.json(tokenResponse(user))
      : problem(401, 'REFRESH_INVALID', 'Session expired');
  }),

  http.post(url('/auth/logout'), () => {
    sessionUserId = null;
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(url('/auth/logout-all'), () => {
    sessionUserId = null;
    sessions = [];
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(url('/auth/me'), ({ request }) => {
    const user = mockUserFromRequest(request);
    return user ? HttpResponse.json(user) : unauthenticated();
  }),

  http.post(url('/auth/forgot-password'), () => HttpResponse.json({})),

  http.post(url('/auth/reset-password'), async ({ request }) => {
    const { token, newPassword } = (await request.json()) as { token: string; newPassword: string };
    return (
      tokenProblem(token) ?? passwordProblem(newPassword) ?? new HttpResponse(null, { status: 204 })
    );
  }),

  http.post(url('/auth/accept-invitation'), async ({ request }) => {
    const { token, newPassword } = (await request.json()) as { token: string; newPassword: string };
    if (token === 'used-token') {
      return problem(409, 'INVITATION_ALREADY_ACCEPTED', 'Invitation already accepted');
    }
    const error = tokenProblem(token) ?? passwordProblem(newPassword);
    if (error) return error;
    sessionUserId = invitedReceptionist.id;
    return HttpResponse.json(tokenResponse(invitedReceptionist));
  }),

  http.get(url('/auth/verify-email'), ({ request }) => {
    const token = new URL(request.url).searchParams.get('token');
    return tokenProblem(token) ?? HttpResponse.json({ email: 'unverified@powerhouse.lk' });
  }),

  http.post(url('/auth/resend-verification'), () => new HttpResponse(null, { status: 204 })),

  http.post(url('/auth/change-password'), async ({ request }) => {
    const user = mockUserFromRequest(request);
    if (!user) return unauthenticated();
    const { currentPassword, newPassword } = (await request.json()) as {
      currentPassword: string;
      newPassword: string;
    };
    if (currentPassword !== MOCK_PASSWORD) {
      return problem(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect', {
        fieldErrors: [
          {
            field: 'currentPassword',
            code: 'INVALID_CURRENT_PASSWORD',
            message: 'Current password is incorrect',
          },
        ],
      });
    }
    if (newPassword === currentPassword) {
      return problem(400, 'PASSWORD_UNCHANGED', 'New password equals the current one');
    }
    const policy = passwordProblem(newPassword);
    if (policy) return policy;
    sessions = sessions.filter((session) => session.current);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(url('/auth/sessions'), ({ request }) =>
    mockUserFromRequest(request) ? HttpResponse.json(sessions) : unauthenticated(),
  ),

  http.delete(url('/auth/sessions/:id'), ({ request, params }) => {
    if (!mockUserFromRequest(request)) return unauthenticated();
    const session = sessions.find((s) => s.id === params.id);
    if (!session) return problem(404, 'NOT_FOUND', 'Session not found');
    if (session.current) {
      return problem(409, 'CANNOT_REVOKE_CURRENT_SESSION', 'Use logout to end this session');
    }
    sessions = sessions.filter((s) => s.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(url('/auth/login-history'), ({ request }) => {
    const user = mockUserFromRequest(request);
    return user
      ? HttpResponse.json(mockPage(mockLoginHistory(user.id), request))
      : unauthenticated();
  }),
];

// ---------------------------------------------------------------------------
// Staff users — /api/v1/users (OWNER)
// ---------------------------------------------------------------------------

function initialStaffUsers(): StaffUser[] {
  const fromAccounts: StaffUser[] = MOCK_ACCOUNTS.flatMap((u, i) =>
    u.role === 'MEMBER' || u.role === 'SUPER_ADMIN'
      ? []
      : [
          {
            id: u.id,
            fullName: u.fullName,
            email: u.email,
            phone: `+9477${String(1234560 + i).padStart(7, '0')}`,
            role: u.role,
            branchIds: u.branchIds,
            status: 'ACTIVE' as const,
            emailVerified: u.emailVerified,
            lastLoginAt: minutesAgo(30 + i * 400),
            createdAt: minutesAgo(60 * 24 * 200),
          },
        ],
  );
  const extra: StaffUser[] = [
    {
      id: '11111111-0000-0000-0000-000000000010',
      fullName: 'Chamari Atapattu',
      email: 'chamari@powerhouse.lk',
      phone: '+94712345678',
      role: 'TRAINER',
      branchIds: [MOCK_BRANCH_IDS.kandy],
      status: 'INVITED',
      emailVerified: false,
      lastLoginAt: null,
      createdAt: minutesAgo(60 * 24 * 2),
    },
    {
      id: '11111111-0000-0000-0000-000000000011',
      fullName: 'Lahiru Gunasekara',
      email: 'lahiru@powerhouse.lk',
      phone: '+94761112233',
      role: 'RECEPTIONIST',
      branchIds: [MOCK_BRANCH_IDS.colombo],
      status: 'INACTIVE',
      emailVerified: true,
      lastLoginAt: minutesAgo(60 * 24 * 45),
      createdAt: minutesAgo(60 * 24 * 300),
    },
    {
      id: '11111111-0000-0000-0000-000000000012',
      fullName: 'Ishara Madushani',
      email: 'ishara@powerhouse.lk',
      phone: null,
      role: 'FINANCE',
      branchIds: [MOCK_BRANCH_IDS.colombo, MOCK_BRANCH_IDS.kandy],
      status: 'ACTIVE',
      emailVerified: true,
      lastLoginAt: minutesAgo(60 * 5),
      createdAt: minutesAgo(60 * 24 * 90),
    },
  ];
  return [...fromAccounts, ...extra];
}

let staffUsers = initialStaffUsers();

const forbidden = () => problem(403, 'FORBIDDEN', 'Only the owner can do this');

/** The calling user if they are an OWNER; otherwise the problem response to return. */
function requireOwner(request: Request): ApiAuthUser | Response {
  const user = mockUserFromRequest(request);
  if (!user) return unauthenticated();
  return user.role === 'OWNER' ? user : forbidden();
}

const lastOwnerProblem = () =>
  problem(409, 'LAST_OWNER', 'Last owner', {
    detail: 'The gym needs at least one active owner.',
  });

function activeOwnerCount() {
  return staffUsers.filter((u) => u.role === 'OWNER' && u.status === 'ACTIVE').length;
}

function findStaff(id: unknown) {
  return staffUsers.find((u) => u.id === id);
}

function replaceStaff(updated: StaffUser) {
  staffUsers = staffUsers.map((u) => (u.id === updated.id ? updated : u));
  return HttpResponse.json(updated);
}

const notFound = () => problem(404, 'NOT_FOUND', 'Staff user not found');

const staffHandlers = [
  http.get(url('/users'), ({ request }) => {
    const caller = requireOwner(request);
    if (caller instanceof Response) return caller;
    const params = new URL(request.url).searchParams;
    const search = params.get('search')?.toLowerCase();
    const role = params.get('role');
    const branchId = params.get('branchId');
    const status = params.get('status');
    const rows = staffUsers
      .filter(
        (u) =>
          !search ||
          u.fullName.toLowerCase().includes(search) ||
          u.email.includes(search) ||
          (u.phone ?? '').includes(search),
      )
      .filter((u) => !role || u.role === role)
      // Owners (branchIds []) work in every branch.
      .filter((u) => !branchId || u.branchIds.length === 0 || u.branchIds.includes(branchId))
      .filter((u) => !status || u.status === status)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    return HttpResponse.json(mockPage(rows, request));
  }),

  http.post(url('/users/invite'), async ({ request }) => {
    const caller = requireOwner(request);
    if (caller instanceof Response) return caller;
    const body = (await request.json()) as InviteStaffRequest;
    const email = body.email.trim().toLowerCase();
    if (staffUsers.some((u) => u.email === email)) {
      return problem(409, 'EMAIL_ALREADY_EXISTS', 'Email already in use', {
        detail: `${email} already belongs to a staff user.`,
      });
    }
    const invited: StaffUser = {
      id: `11111111-0000-0000-0000-${String(100 + staffUsers.length).padStart(12, '0')}`,
      fullName: body.fullName,
      email,
      phone: body.phone ?? null,
      role: body.role,
      branchIds: body.role === 'OWNER' ? [] : body.branchIds,
      status: 'INVITED',
      emailVerified: false,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    staffUsers = [...staffUsers, invited];
    return HttpResponse.json(invited, { status: 201 });
  }),

  http.put(url('/users/:id'), async ({ request, params }) => {
    const caller = requireOwner(request);
    if (caller instanceof Response) return caller;
    const existing = findStaff(params.id);
    if (!existing) return notFound();
    const body = (await request.json()) as UpdateStaffRequest;
    if (existing.id === caller.id && body.role !== existing.role) {
      return problem(409, 'CANNOT_CHANGE_OWN_ROLE', "You can't change your own role");
    }
    if (existing.role === 'OWNER' && body.role !== 'OWNER' && activeOwnerCount() <= 1) {
      return lastOwnerProblem();
    }
    return replaceStaff({
      ...existing,
      fullName: body.fullName,
      phone: body.phone ?? null,
      role: body.role,
      branchIds: body.role === 'OWNER' ? [] : body.branchIds,
    });
  }),

  http.post(url('/users/:id/activate'), ({ request, params }) => {
    const caller = requireOwner(request);
    if (caller instanceof Response) return caller;
    const existing = findStaff(params.id);
    if (!existing) return notFound();
    if (existing.status !== 'INACTIVE') {
      return problem(409, 'INVALID_STATUS', 'Only inactive users can be activated');
    }
    return replaceStaff({ ...existing, status: 'ACTIVE' });
  }),

  http.post(url('/users/:id/deactivate'), ({ request, params }) => {
    const caller = requireOwner(request);
    if (caller instanceof Response) return caller;
    const existing = findStaff(params.id);
    if (!existing) return notFound();
    if (existing.id === caller.id) {
      return problem(409, 'CANNOT_DEACTIVATE_SELF', "You can't deactivate yourself");
    }
    if (existing.role === 'OWNER' && activeOwnerCount() <= 1) return lastOwnerProblem();
    return replaceStaff({ ...existing, status: 'INACTIVE' });
  }),

  http.get(url('/users/:id/login-history'), ({ request, params }) => {
    const caller = requireOwner(request);
    if (caller instanceof Response) return caller;
    const existing = findStaff(params.id);
    if (!existing) return notFound();
    const history = existing.lastLoginAt ? mockLoginHistory(existing.id) : [];
    return HttpResponse.json(mockPage(history, request));
  }),
];

// ---------------------------------------------------------------------------
// Audit log — /api/v1/audit-logs (OWNER)
// ---------------------------------------------------------------------------

const colomboDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Colombo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

interface AuditKind {
  action: string;
  entityType: string;
  details: (i: number) => Record<string, unknown>;
}

const AUDIT_KINDS: AuditKind[] = [
  { action: 'LOGIN_SUCCEEDED', entityType: 'SESSION', details: () => ({ method: 'PASSWORD' }) },
  {
    action: 'LOGIN_FAILED',
    entityType: 'USER',
    details: () => ({ reason: 'INVALID_CREDENTIALS', attempt: 2 }),
  },
  {
    action: 'USER_UPDATED',
    entityType: 'USER',
    details: () => ({
      before: { role: 'RECEPTIONIST', branchIds: [MOCK_BRANCH_IDS.colombo] },
      after: { role: 'RECEPTIONIST', branchIds: [MOCK_BRANCH_IDS.colombo, MOCK_BRANCH_IDS.kandy] },
    }),
  },
  {
    action: 'USER_INVITED',
    entityType: 'USER',
    details: (i) => ({ email: `new.staff${i}@powerhouse.lk`, role: 'TRAINER' }),
  },
  { action: 'PASSWORD_CHANGED', entityType: 'USER', details: () => ({ otherSessionsRevoked: 2 }) },
  {
    action: 'SESSION_REVOKED',
    entityType: 'SESSION',
    details: () => ({ device: 'Safari on iPhone', ip: '112.134.201.8' }),
  },
];

/** ~2 months of events, newest first; every 17th is a system action. */
function buildAuditLog(): AuditLogEntry[] {
  const actors = initialStaffUsers().filter((u) => u.status === 'ACTIVE');
  return Array.from({ length: 60 }, (_, i): AuditLogEntry => {
    const at = minutesAgo(i * 23 * 60 + 13);
    const id = `55555555-0000-0000-0000-${String(i).padStart(12, '0')}`;
    const kind = AUDIT_KINDS[i % AUDIT_KINDS.length];
    const actor = actors[i % actors.length];
    if (i % 17 === 16 || !kind || !actor) {
      return {
        id,
        at,
        userId: null,
        userName: null,
        action: 'USER_DEACTIVATED',
        entityType: 'USER',
        entityId: '11111111-0000-0000-0000-000000000011',
        ip: null,
        details: { reason: 'INACTIVE_90_DAYS' },
      };
    }
    return {
      id,
      at,
      userId: actor.id,
      userName: actor.fullName,
      action: kind.action,
      entityType: kind.entityType,
      entityId: actor.id,
      ip: `203.94.72.${(i * 11) % 250}`,
      details: kind.details(i),
    };
  });
}

const auditLog = buildAuditLog();

const auditHandlers = [
  http.get(url('/audit-logs'), ({ request }) => {
    const caller = requireOwner(request);
    if (caller instanceof Response) return caller;
    const params = new URL(request.url).searchParams;
    const from = params.get('from');
    const to = params.get('to');
    const userId = params.get('userId');
    const action = params.get('action');
    const entityType = params.get('entityType');
    const rows = auditLog.filter((entry) => {
      const day = colomboDay.format(new Date(entry.at));
      return (
        (!from || day >= from) &&
        (!to || day <= to) &&
        (!userId || entry.userId === userId) &&
        (!action || entry.action === action) &&
        (!entityType || entry.entityType === entityType)
      );
    });
    return HttpResponse.json(mockPage(rows, request));
  }),
];

export const authHandlers = [...sessionHandlers, ...staffHandlers, ...auditHandlers];
