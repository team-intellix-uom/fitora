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

import type { LoginAttempt, Session } from './types';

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

export const authHandlers = [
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
