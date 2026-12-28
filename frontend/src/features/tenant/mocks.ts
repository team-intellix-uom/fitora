/**
 * MSW handlers for the tenant module (docs/api/tenant.md), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts: they run in tests and,
 * with VITE_USE_MOCKS=true, in the browser.
 *
 * Callers: the token decides who is calling, like the members mocks (`mock.<id>`
 *   from signInAs/mockSignIn, or the VITE_MOCK_AUTH role picker's token).
 *   /platform/** is SUPER_ADMIN only; /branches is staff of currentTenantId().
 * Data: the two demo tenants of src/mocks/db.ts (Atlas Fitness: ACTIVE, Premium,
 *   Colombo + Nugegoda; Pulse Studio: TRIAL, Basic, Kandy) plus 10 more gyms for
 *   paging and filters (those stay in this file: db.ts keeps its two demo tenants).
 *   Tenants and branches created here are also added to db.tenants /
 *   db.branches so other features' mocks (branchesOf) see them.
 */
import { http, HttpResponse, type HttpHandler } from 'msw';
import type { ZodError, ZodIssue } from 'zod';

import type { FieldError, UUID } from '@/lib/api/types';
import { ROLES, type Role } from '@/lib/auth';
import { MOCK_ACCESS_TOKEN, createMockUser, readMockRole } from '@/lib/auth/mockAuth';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  apiUrl,
  currentTenantId,
  db,
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
} from '@/mocks/db';

import { DEFAULT_TIMEZONE, REASON_MAX, branchSchema, registerGymSchema } from './schemas';
import {
  PLAN_CODES,
  TENANT_STATUSES,
  type Branch,
  type ChangeTenantStatusRequest,
  type CreateBranchRequest,
  type PlanCode,
  type TenantDetail,
  type TenantStatus,
  type TenantStatusAction,
  type TenantSummary,
  type UpdateBranchRequest,
} from './types';

type TenantRecord = Omit<TenantDetail, 'branchCount' | 'ownerEmail'>;
type BranchRecord = Branch & { tenantId: UUID };

// ---------------------------------------------------------------------------
// Seed data
// ---------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (date: string, days: number) => isoDate(new Date(Date.parse(date) + days * DAY_MS));
const addMonths = (date: string, months: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return isoDate(d);
};
const TRIAL_DAYS = 14;

function subscription(plan: PlanCode, status: TenantStatus, startedOn: string) {
  return {
    plan,
    status,
    startedOn,
    trialEndsOn: status === 'TRIAL' ? addDays(startedOn, TRIAL_DAYS) : null,
    currentPeriodEndsOn: status === 'ACTIVE' ? addMonths(startedOn, 1) : null,
  };
}

interface SeedTenant {
  id: UUID;
  name: string;
  slug: string;
  plan: PlanCode;
  status: TenantStatus;
  createdAt: string;
  owner: TenantRecord['owner'];
  city: string;
  statusReason?: string;
  branches: { id: UUID; name: string; code: string; active?: boolean }[];
}

const seedId = (n: number) => `00000000-0000-0000-0001-${String(n).padStart(12, '0')}`;
const seedBranchId = (n: number, b: number) =>
  `00000000-0000-0000-0002-${String(n * 10 + b).padStart(12, '0')}`;

const EXTRA_GYMS: [
  name: string,
  city: string,
  plan: PlanCode,
  status: TenantStatus,
  owner: string,
][] = [
  ['Iron Temple', 'Galle', 'STANDARD', 'ACTIVE', 'Sunil Silva'],
  ['Lanka Lifters', 'Negombo', 'BASIC', 'ACTIVE', 'Ishara Madushani'],
  ['CoreZone Fitness', 'Kurunegala', 'PREMIUM', 'ACTIVE', 'Ravindu Herath'],
  ['FlexHub', 'Matara', 'BASIC', 'TRIAL', 'Nadeesha Wickramasinghe'],
  ['Peak Performance', 'Jaffna', 'STANDARD', 'SUSPENDED', 'Arun Selvaraj'],
  ['Urban Gym Kotte', 'Kotte', 'STANDARD', 'ACTIVE', 'Hiruni Jayawardena'],
  ['Spartan Box', 'Moratuwa', 'BASIC', 'CANCELLED', 'Malith Gunasekara'],
  ['Zen Yoga & Fitness', 'Ella', 'BASIC', 'TRIAL', 'Tharushi Bandara'],
  ['PowerHouse Gym', 'Anuradhapura', 'PREMIUM', 'ACTIVE', 'Kavinda Rajapaksa'],
  ['Hill Country Athletics', 'Nuwara Eliya', 'STANDARD', 'SUSPENDED', 'Shehan Dissanayake'],
];

function seedTenants(): SeedTenant[] {
  const demo: SeedTenant[] = [
    {
      id: ATLAS_TENANT_ID,
      name: 'Atlas Fitness',
      slug: 'atlas-fitness',
      plan: 'PREMIUM',
      status: 'ACTIVE',
      createdAt: '2026-01-12T04:30:00Z',
      owner: { fullName: 'Nimal Perera', email: 'owner@atlasfitness.lk', phone: '+94771000001' },
      city: 'Colombo',
      branches: [
        { id: ATLAS_COLOMBO_BRANCH_ID, name: 'Colombo', code: 'CMB' },
        { id: ATLAS_NUGEGODA_BRANCH_ID, name: 'Nugegoda', code: 'NUG' },
      ],
    },
    {
      id: PULSE_TENANT_ID,
      name: 'Pulse Studio',
      slug: 'pulse-studio',
      plan: 'BASIC',
      status: 'TRIAL',
      createdAt: '2026-10-10T06:00:00Z',
      owner: {
        fullName: 'Ayesha Ranasinghe',
        email: 'owner@pulsestudio.lk',
        phone: '+94812000001',
      },
      city: 'Kandy',
      branches: [{ id: PULSE_KANDY_BRANCH_ID, name: 'Kandy', code: 'KDY' }],
    },
  ];
  const extra = EXTRA_GYMS.map(([name, city, plan, status, ownerName], i): SeedTenant => {
    const n = i + 1;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const branchCount = plan === 'PREMIUM' ? 3 : plan === 'STANDARD' ? 2 : 1;
    return {
      id: seedId(n),
      name,
      slug,
      plan,
      status,
      // Spread over 2026 so the default newest-first order is stable.
      createdAt: new Date(Date.UTC(2026, 1 + (i % 8), 3 + i * 2, 5)).toISOString(),
      owner: {
        fullName: ownerName,
        email: `${ownerName.split(' ')[0]!.toLowerCase()}@${slug.replace(/-/g, '')}.lk`,
        phone: `+9477${String(2000000 + n * 1111).padStart(7, '0')}`,
      },
      city,
      statusReason:
        status === 'SUSPENDED'
          ? 'Subscription payment overdue'
          : status === 'CANCELLED'
            ? 'Gym closed'
            : undefined,
      branches: Array.from({ length: branchCount }, (_, b) => ({
        id: seedBranchId(n, b + 1),
        name: b === 0 ? city : `${city} ${b + 1}`,
        code: b === 0 ? 'MAIN' : `BR${b + 1}`,
        active: status !== 'CANCELLED',
      })),
    };
  });
  return [...demo, ...extra];
}

let tenants: TenantRecord[] = [];
let branches: BranchRecord[] = [];

function seed(): void {
  tenants = [];
  branches = [];
  seedTenants().forEach((t, i) => {
    const startedOn = t.createdAt.slice(0, 10);
    tenants.push({
      id: t.id,
      name: t.name,
      slug: t.slug,
      plan: t.plan,
      status: t.status,
      createdAt: t.createdAt,
      contactPhone: t.owner.phone,
      address: `${10 + i} Main Street, ${t.city}`,
      timezone: DEFAULT_TIMEZONE,
      owner: t.owner,
      subscription: subscription(t.plan, t.status, startedOn),
      statusChangedAt: t.createdAt,
      statusReason: t.statusReason ?? null,
    });
    t.branches.forEach((b, j) => {
      branches.push({
        id: b.id,
        tenantId: t.id,
        name: b.name,
        code: b.code,
        address: `${10 + i + j} ${b.name} Road, ${t.city}`,
        phone: `+9411${String(2000000 + i * 100 + j).padStart(7, '0')}`,
        email: null,
        timezone: DEFAULT_TIMEZONE,
        active: b.active ?? true,
        createdAt: t.createdAt,
      });
    });
  });
}

seed();
onMockDbReset(seed);

// ---------------------------------------------------------------------------
// Callers and problems
// ---------------------------------------------------------------------------

const roleId = (role: Role) => createMockUser(role).id;

interface Caller {
  role: Role;
  /** [] = all branches of the tenant */
  branchIds: UUID[];
}

function callerFromRequest(request: Request): Caller | null {
  const auth = request.headers.get('authorization') ?? '';
  let role: Role | null = null;
  if (auth === `Bearer ${MOCK_ACCESS_TOKEN}`) {
    role = readMockRole();
  } else if (auth.startsWith('Bearer mock.')) {
    const id = auth.slice('Bearer mock.'.length);
    role = ROLES.find((r) => roleId(r) === id) ?? null;
  }
  return role ? { role, branchIds: createMockUser(role).branchIds } : null;
}

const unauthenticated = () =>
  problem({ status: 401, code: 'UNAUTHENTICATED', message: 'Sign in again' });
const forbidden = (message = 'Your role has no access to this') =>
  problem({ status: 403, code: 'FORBIDDEN', message });
const tenantNotFound = () => notFound('TENANT_NOT_FOUND', 'Gym not found');
const branchNotFound = () => notFound('BRANCH_NOT_FOUND', 'Branch not found');
const conflict = (code: string, field: string, message: string) =>
  problem({ status: 409, code, message, fieldErrors: [{ field, code, message }] });

/** Returns a problem response, or null when the caller has one of `roles`. */
function authorize(request: Request, roles: readonly Role[]) {
  const caller = callerFromRequest(request);
  if (!caller) return { error: unauthenticated() } as const;
  if (!roles.includes(caller.role)) return { error: forbidden() } as const;
  return { caller } as const;
}

const SUPER_ADMIN = ['SUPER_ADMIN'] as const satisfies readonly Role[];
const OWNER = ['OWNER'] as const satisfies readonly Role[];
const STAFF = ['OWNER', 'RECEPTIONIST', 'TRAINER', 'FINANCE'] as const satisfies readonly Role[];

/** Format codes per field name (docs/api/tenant.md, "Field rules and `fieldErrors` codes"). */
const FORMAT_CODES: Record<string, string> = {
  slug: 'INVALID_SLUG',
  contactPhone: 'INVALID_PHONE',
  phone: 'INVALID_PHONE',
  email: 'INVALID_EMAIL',
  code: 'INVALID_BRANCH_CODE',
  timezone: 'INVALID_TIMEZONE',
};

function valueAt(input: unknown, path: readonly (string | number)[]): unknown {
  return path.reduce<unknown>(
    (value, key) =>
      typeof value === 'object' && value !== null
        ? (value as Record<string | number, unknown>)[key]
        : undefined,
    input,
  );
}

/** The backend's `fieldErrors` code for a broken zod rule. Blank counts as missing. */
function contractCode(issue: ZodIssue, input: unknown): string {
  const value = valueAt(input, issue.path);
  if (value == null || (typeof value === 'string' && value.trim() === '')) return 'REQUIRED';
  if (issue.code === 'too_small') return 'TOO_SHORT';
  if (issue.code === 'too_big') return 'TOO_LONG';
  if (issue.code === 'invalid_type' || issue.code === 'invalid_enum_value') return 'INVALID_FORMAT';
  return FORMAT_CODES[String(issue.path.at(-1))] ?? 'INVALID_FORMAT';
}

/** One entry per field (the first broken rule), with the contract's codes. */
function zodFieldErrors(error: ZodError, input: unknown): FieldError[] {
  const seen = new Set<string>();
  return error.issues.flatMap((issue) => {
    const field = issue.path.join('.');
    if (seen.has(field)) return [];
    seen.add(field);
    return [{ field, code: contractCode(issue, input), message: issue.message }];
  });
}

const fieldError = (field: string, code: string, message: string): FieldError => ({
  field,
  code,
  message,
});

async function readJson<T>(request: Request): Promise<Partial<T>> {
  try {
    const body: unknown = await request.json();
    return typeof body === 'object' && body !== null ? body : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

const branchesOfTenant = (tenantId: UUID) =>
  branches.filter((b) => b.tenantId === tenantId).sort((a, b) => a.name.localeCompare(b.name));

function toBranch({ tenantId: _tenantId, ...branch }: BranchRecord): Branch {
  return branch;
}

function toDetail(t: TenantRecord): TenantDetail {
  return {
    ...t,
    ownerEmail: t.owner.email,
    branchCount: branchesOfTenant(t.id).length,
  };
}

function toSummary(t: TenantRecord): TenantSummary {
  const { id, name, slug, plan, status, createdAt } = t;
  return {
    id,
    name,
    slug,
    ownerEmail: t.owner.email,
    plan,
    status,
    branchCount: branchesOfTenant(t.id).length,
    createdAt,
  };
}

const TRANSITIONS: Record<TenantStatusAction, Partial<Record<TenantStatus, TenantStatus>>> = {
  ACTIVATE: { TRIAL: 'ACTIVE', SUSPENDED: 'ACTIVE' },
  SUSPEND: { TRIAL: 'SUSPENDED', ACTIVE: 'SUSPENDED' },
  CANCEL: { TRIAL: 'CANCELLED', ACTIVE: 'CANCELLED', SUSPENDED: 'CANCELLED' },
};

const isStatusAction = (value: unknown): value is TenantStatusAction =>
  typeof value === 'string' && Object.hasOwn(TRANSITIONS, value);

const today = () => isoDate(new Date());

/** Largest `size` the list accepts (docs/api/tenant.md, Conventions). */
const MAX_PAGE_SIZE = 100;
const SORTABLE = ['createdAt', 'name', 'slug'] as const;

/**
 * `field,asc|desc` like the backend: no sort = `createdAt,desc`, a field without a direction is
 * ascending, anything else is null (400 INVALID_SORT).
 */
function parseTenantSort(sort: string | null) {
  if (!sort?.trim()) return { field: 'createdAt', direction: 'desc' } as const;
  const parts = sort.trim().split(',');
  const field = SORTABLE.find((f) => f === parts[0]?.trim());
  const direction = (parts[1] ?? 'asc').trim().toLowerCase();
  if (parts.length > 2 || !field || (direction !== 'asc' && direction !== 'desc')) return null;
  return { field, direction } as const;
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export const handlers: HttpHandler[] = [
  // ----- Platform tenants -------------------------------------------------
  http.get(apiUrl('/platform/tenants'), ({ request }) => {
    const auth = authorize(request, SUPER_ADMIN);
    if ('error' in auth) return auth.error;

    const params = new URL(request.url).searchParams;
    const status = params.get('status');
    const plan = params.get('plan');
    const search = params.get('search')?.trim().toLowerCase();
    const sort = parseTenantSort(params.get('sort'));

    // Bad query values are a 400, like the backend (docs/api/tenant.md, Field rules).
    const problems: FieldError[] = [];
    if (status && !(TENANT_STATUSES as readonly string[]).includes(status)) {
      problems.push(fieldError('status', 'INVALID_FORMAT', 'Unknown status'));
    }
    if (plan && !(PLAN_CODES as readonly string[]).includes(plan)) {
      problems.push(fieldError('plan', 'INVALID_FORMAT', 'Unknown plan'));
    }
    for (const [name, min, max] of [
      ['page', 0, Number.MAX_SAFE_INTEGER],
      ['size', 1, MAX_PAGE_SIZE],
    ] as const) {
      const raw = params.get(name);
      if (raw === null) continue;
      if (!/^-?\d+$/.test(raw)) {
        problems.push(fieldError(name, 'INVALID_FORMAT', 'Must be a whole number'));
      } else if (Number(raw) < min || Number(raw) > max) {
        problems.push(fieldError(name, 'OUT_OF_RANGE', `Must be ${min}–${max}`));
      }
    }
    if (!sort) problems.push(fieldError('sort', 'INVALID_SORT', 'Sort by createdAt, name or slug'));
    if (problems.length > 0 || !sort) return validationError(problems);

    const rows = tenants
      .filter((t) => !status || t.status === status)
      .filter((t) => !plan || t.plan === plan)
      .filter(
        (t) =>
          !search ||
          t.name.toLowerCase().includes(search) ||
          t.slug.includes(search) ||
          t.owner.email.includes(search),
      )
      .sort((a, b) => {
        const cmp =
          sort.field === 'name'
            ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
            : sort.field === 'slug'
              ? a.slug.localeCompare(b.slug)
              : a.createdAt.localeCompare(b.createdAt);
        // Ties are broken by id, ascending.
        return (sort.direction === 'asc' ? cmp : -cmp) || a.id.localeCompare(b.id);
      })
      .map(toSummary);

    return HttpResponse.json(paginate(rows, request));
  }),

  http.post(apiUrl('/platform/tenants'), async ({ request }) => {
    const auth = authorize(request, SUPER_ADMIN);
    if ('error' in auth) return auth.error;

    const input = await readJson(request);
    const parsed = registerGymSchema.safeParse(input);
    if (!parsed.success) return validationError(zodFieldErrors(parsed.error, input));
    const { gym, owner, plan, startTrial } = parsed.data;

    if (tenants.some((t) => t.slug === gym.slug)) {
      return conflict('TENANT_SLUG_TAKEN', 'gym.slug', 'This slug is already used by another gym');
    }
    if (tenants.some((t) => t.owner.email === owner.email)) {
      return conflict('OWNER_EMAIL_TAKEN', 'owner.email', 'This email already has an account');
    }

    const now = new Date().toISOString();
    const status: TenantStatus = startTrial ? 'TRIAL' : 'ACTIVE';
    const tenant: TenantRecord = {
      id: crypto.randomUUID(),
      name: gym.name,
      slug: gym.slug,
      plan,
      status,
      createdAt: now,
      contactPhone: gym.contactPhone,
      address: gym.address,
      timezone: DEFAULT_TIMEZONE,
      owner,
      subscription: subscription(plan, status, today()),
      statusChangedAt: now,
      statusReason: null,
    };
    const main: BranchRecord = {
      id: crypto.randomUUID(),
      tenantId: tenant.id,
      name: 'Main',
      code: 'MAIN',
      address: gym.address,
      phone: gym.contactPhone,
      email: null,
      timezone: DEFAULT_TIMEZONE,
      active: true,
      createdAt: now,
    };
    tenants.push(tenant);
    branches.push(main);
    db.tenants.push({ id: tenant.id, name: tenant.name, slug: tenant.slug });
    db.branches.push({ id: main.id, tenantId: tenant.id, name: main.name });

    return HttpResponse.json(toDetail(tenant), {
      status: 201,
      headers: { Location: `/api/v1/platform/tenants/${tenant.id}` },
    });
  }),

  http.get(apiUrl('/platform/tenants/:id'), ({ request, params }) => {
    const auth = authorize(request, SUPER_ADMIN);
    if ('error' in auth) return auth.error;
    const tenant = tenants.find((t) => t.id === params.id);
    return tenant ? HttpResponse.json(toDetail(tenant)) : tenantNotFound();
  }),

  http.get(apiUrl('/platform/tenants/:id/branches'), ({ request, params }) => {
    const auth = authorize(request, SUPER_ADMIN);
    if ('error' in auth) return auth.error;
    const tenant = tenants.find((t) => t.id === params.id);
    if (!tenant) return tenantNotFound();
    return HttpResponse.json(branchesOfTenant(tenant.id).map(toBranch));
  }),

  http.patch(apiUrl('/platform/tenants/:id/status'), async ({ request, params }) => {
    const auth = authorize(request, SUPER_ADMIN);
    if ('error' in auth) return auth.error;
    // Same order as the backend: body checks, then the reason, then the tenant, then the rule.
    const body = await readJson<ChangeTenantStatusRequest>(request);
    const action: unknown = body.action;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const problems: FieldError[] = [];
    if (action == null) {
      problems.push(fieldError('action', 'REQUIRED', 'Choose SUSPEND, ACTIVATE or CANCEL'));
    } else if (!isStatusAction(action)) {
      problems.push(fieldError('action', 'INVALID_FORMAT', 'Choose SUSPEND, ACTIVATE or CANCEL'));
    }
    if (reason.length > REASON_MAX) {
      problems.push(fieldError('reason', 'TOO_LONG', `At most ${REASON_MAX} characters`));
    }
    if (problems.length > 0 || !isStatusAction(action)) return validationError(problems);
    if (action !== 'ACTIVATE' && !reason) {
      return validationError([fieldError('reason', 'REQUIRED', 'Give a reason')]);
    }

    const tenant = tenants.find((t) => t.id === params.id);
    if (!tenant) return tenantNotFound();

    const next = TRANSITIONS[action][tenant.status];
    if (!next) {
      return problem({
        status: 422,
        code: 'INVALID_STATUS_TRANSITION',
        message: `A ${tenant.status.toLowerCase()} gym cannot be ${action === 'CANCEL' ? 'cancelled' : `${action.toLowerCase()}d`}`,
      });
    }

    tenant.status = next;
    tenant.statusChangedAt = new Date().toISOString();
    if (action !== 'ACTIVATE') tenant.statusReason = reason;
    tenant.subscription = {
      ...tenant.subscription,
      status: next,
      trialEndsOn: next === 'TRIAL' ? tenant.subscription.trialEndsOn : null,
      currentPeriodEndsOn:
        action === 'ACTIVATE' ? addMonths(today(), 1) : tenant.subscription.currentPeriodEndsOn,
    };
    return HttpResponse.json(toDetail(tenant));
  }),

  // ----- Branches of the signed-in tenant ---------------------------------
  http.get(apiUrl('/branches'), ({ request }) => {
    const auth = authorize(request, STAFF);
    if ('error' in auth) return auth.error;
    const { branchIds } = auth.caller;
    const rows = branchesOfTenant(currentTenantId()).filter(
      (b) => branchIds.length === 0 || branchIds.includes(b.id),
    );
    return HttpResponse.json(rows.map(toBranch));
  }),

  http.post(apiUrl('/branches'), async ({ request }) => {
    const auth = authorize(request, OWNER);
    if ('error' in auth) return auth.error;

    const body = await readJson<CreateBranchRequest>(request);
    const input = {
      ...body,
      email: body.email ?? '',
      timezone: body.timezone ?? DEFAULT_TIMEZONE,
      active: true,
    };
    const parsed = branchSchema.safeParse(input);
    if (!parsed.success) return validationError(zodFieldErrors(parsed.error, input));
    const values = parsed.data;

    const tenantId = currentTenantId();
    if (branchesOfTenant(tenantId).some((b) => b.code === values.code)) {
      return conflict('BRANCH_CODE_TAKEN', 'code', 'Another branch already uses this code');
    }

    const branch: BranchRecord = {
      id: crypto.randomUUID(),
      tenantId,
      ...values,
      email: values.email || null,
      active: true,
      createdAt: new Date().toISOString(),
    };
    branches.push(branch);
    db.branches.push({ id: branch.id, tenantId, name: branch.name });
    return HttpResponse.json(toBranch(branch), { status: 201 });
  }),

  http.patch(apiUrl('/branches/:id'), async ({ request, params }) => {
    const auth = authorize(request, OWNER);
    if ('error' in auth) return auth.error;

    const tenantId = currentTenantId();
    // Another tenant's branch is a 404, exactly like a missing one.
    const branch = branchesOfTenant(tenantId).find((b) => b.id === params.id);
    if (!branch) return branchNotFound();

    const body = await readJson<UpdateBranchRequest>(request);
    const input = {
      ...branch,
      ...body,
      email: (body.email === undefined ? branch.email : body.email) ?? '',
    };
    const parsed = branchSchema.safeParse(input);
    if (!parsed.success) return validationError(zodFieldErrors(parsed.error, input));
    const values = parsed.data;

    if (branchesOfTenant(tenantId).some((b) => b.id !== branch.id && b.code === values.code)) {
      return conflict('BRANCH_CODE_TAKEN', 'code', 'Another branch already uses this code');
    }
    if (
      branch.active &&
      !values.active &&
      !branchesOfTenant(tenantId).some((b) => b.id !== branch.id && b.active)
    ) {
      return problem({
        status: 422,
        code: 'LAST_ACTIVE_BRANCH',
        message: 'A gym needs at least one active branch',
      });
    }

    Object.assign(branch, values, { email: values.email || null });
    const shared = db.branches.find((b) => b.id === branch.id);
    if (shared) shared.name = branch.name;
    return HttpResponse.json(toBranch(branch));
  }),
];
