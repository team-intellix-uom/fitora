/**
 * MSW handlers for the Tenant & Branch module (docs/api/tenant.md), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts: they run in tests and,
 * with VITE_USE_MOCKS=true, in the browser.
 *
 * Callers: the token decides who is calling, as in the CRM mocks (`mock.<id>` from
 *   mockSignIn / signInAs, or the VITE_MOCK_AUTH role picker's token). Gyms are for
 *   SUPER_ADMIN; branches are for OWNER, and staff can read their own.
 * Data: Atlas Fitness and Pulse Studio as seeded by the backend (DevTenantSeeder), plus
 *   22 made-up gyms in every status, so the list has two pages. Those 22 live only here:
 *   other features keep seeing the two gyms of @/mocks/db. Branches added or renamed on
 *   the Branches page are copied to `db.branches`, so other features accept them.
 * History: every gym has a REGISTER entry, and every mocked status or plan change adds one.
 * Currency: every seeded gym uses LKR, as the backend seed does; registering may choose another.
 */
import { http, HttpResponse, type HttpHandler } from 'msw';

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
  businessRule,
  currentTenantId,
  db,
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
} from '@/mocks/db';

import { ALLOWED_ACTIONS, TENANT_STATUS_BADGE } from './display';
import {
  ADDRESS_MAX,
  ADDRESS_MIN,
  BRANCH_CODE,
  DEFAULT_TIME_ZONE,
  EMAIL,
  EMAIL_MAX,
  NAME_MAX,
  NAME_MIN,
  REASON_MAX,
  SLUG,
  SLUG_MAX,
  SLUG_MIN,
  TRIAL_DAYS,
  isE164,
  isTimeZone,
} from './fieldRules';
import {
  CURRENCY_CODES,
  DEFAULT_CURRENCY,
  PLAN_CODES,
  TENANT_STATUSES,
  TENANT_STATUS_ACTIONS,
  type Branch,
  type CurrencyCode,
  type PlanCode,
  type TenantDetail,
  type TenantStatus,
  type TenantStatusAction,
  type TenantStatusHistoryEntry,
  type TenantSummary,
} from './types';

type StoredTenant = Omit<TenantDetail, 'branchCount'>;
type StoredBranch = Branch & { tenantId: UUID };
type StoredHistory = TenantStatusHistoryEntry & { tenantId: UUID };
type Json = Record<string, unknown>;

const DAY = 24 * 60 * 60_000;
const MAX_PAGE_SIZE = 100;

/** Backend messages (tenant.domain.FieldRules and the 409s). */
const MESSAGE = {
  REQUIRED: 'This field is required.',
  TOO_SHORT: 'This value is too short.',
  TOO_LONG: 'This value is too long.',
  INVALID_FORMAT: 'This value has the wrong format.',
  INVALID_SLUG: 'Use lower-case letters, numbers and single hyphens.',
  INVALID_BRANCH_CODE: 'Use 2 to 10 characters: A to Z, 0 to 9 or hyphen.',
  INVALID_PHONE: 'Use international format, e.g. +94771234567.',
  INVALID_EMAIL: 'Enter a valid email address.',
  INVALID_TIMEZONE: 'Choose a valid time zone.',
  INVALID_SORT: "This field can't be sorted on.",
  OUT_OF_RANGE: 'This value is out of range.',
  TENANT_SLUG_TAKEN: 'Another gym already uses this slug.',
  OWNER_EMAIL_TAKEN: 'This email already has an account.',
  BRANCH_CODE_TAKEN: 'Another branch already uses this code.',
} as const;
type FieldCode = keyof typeof MESSAGE;

const NEXT_STATUS: Record<TenantStatusAction, TenantStatus> = {
  ACTIVATE: 'ACTIVE',
  SUSPEND: 'SUSPENDED',
  CANCEL: 'CANCELLED',
};
const ACTION_PAST: Record<TenantStatusAction, string> = {
  ACTIVATE: 'activated',
  SUSPEND: 'suspended',
  CANCEL: 'cancelled',
};

const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): value is T =>
    typeof value === 'string' && (values as readonly string[]).includes(value);
const isStatus = oneOf<TenantStatus>(TENANT_STATUSES);
const isPlan = oneOf<PlanCode>(PLAN_CODES);
const isAction = oneOf<TenantStatusAction>(TENANT_STATUS_ACTIONS);
const isCurrency = oneOf<CurrencyCode>(CURRENCY_CODES);

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const roleId = (role: Role) => createMockUser(role).id;
const isJson = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Today in the platform's time zone, `days` / `months` later, as YYYY-MM-DD. */
function dayFromToday({ days = 0, months = 0 }: { days?: number; months?: number } = {}): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TIME_ZONE }).format();
  const date = new Date(`${today}T00:00:00Z`);
  if (months) {
    // Like java.time: the last day of a shorter month.
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + months);
    const lastDay = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    ).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Collects field errors the way Bean Validation does: every broken field, in order. */
class FieldChecks {
  readonly errors: FieldError[] = [];

  add(field: string, code: FieldCode): void {
    this.errors.push({ field, code, message: MESSAGE[code] });
  }

  /** Trimmed text; blank or missing is REQUIRED, a non-string is INVALID_FORMAT. */
  text(
    field: string,
    value: unknown,
    { min = 0, max = Infinity, normalise = (v: string) => v } = {},
  ): string {
    if (value !== undefined && value !== null && typeof value !== 'string') {
      this.add(field, 'INVALID_FORMAT');
      return '';
    }
    const text = normalise((value ?? '').trim());
    if (!text) this.add(field, 'REQUIRED');
    else if (text.length < min) this.add(field, 'TOO_SHORT');
    else if (text.length > max) this.add(field, 'TOO_LONG');
    return text;
  }

  /** `text` that must also pass `test`. */
  pattern(
    field: string,
    value: unknown,
    code: FieldCode,
    test: (v: string) => boolean,
    options: Parameters<FieldChecks['text']>[2] = {},
  ): string {
    const before = this.errors.length;
    const text = this.text(field, value, options);
    if (this.errors.length === before && !test(text)) this.add(field, code);
    return text;
  }

  email(field: string, value: unknown): string {
    return this.pattern(field, value, 'INVALID_EMAIL', (v) => EMAIL.test(v), {
      max: EMAIL_MAX,
      normalise: (v) => v.toLowerCase(),
    });
  }

  phone(field: string, value: unknown): string {
    return this.pattern(field, value, 'INVALID_PHONE', isE164);
  }
}

// name, plan, status, owner, city, registered (days ago)
const DEMO_GYMS: readonly (readonly [string, PlanCode, TenantStatus, string, string, number])[] = [
  ['Iron Temple', 'STANDARD', 'TRIAL', 'Sunil Silva', 'Galle', 2],
  ['Lagoon Fit', 'BASIC', 'TRIAL', 'Dilani Fernando', 'Negombo', 4],
  ['Summit Strength', 'PREMIUM', 'TRIAL', 'Ruwan Bandara', 'Nuwara Eliya', 9],
  ['Coral Yoga House', 'BASIC', 'ACTIVE', 'Hasini Weerasinghe', 'Matara', 18],
  ['Northern Barbell', 'STANDARD', 'ACTIVE', 'Arun Selvarajah', 'Jaffna', 27],
  ['Lakeside Wellness', 'PREMIUM', 'ACTIVE', 'Chamari Jayawardena', 'Kurunegala', 41],
  ['Fort Boxing Club', 'STANDARD', 'SUSPENDED', 'Imran Cassim', 'Colombo', 55],
  ['Palm Grove Gym', 'BASIC', 'ACTIVE', 'Tharindu Gamage', 'Kalutara', 63],
  ['Eastern Pulse', 'BASIC', 'CANCELLED', 'Nadeesha Kumari', 'Batticaloa', 78],
  ['Hill Country CrossFit', 'STANDARD', 'ACTIVE', 'Lahiru Ekanayake', 'Badulla', 84],
  ['Metro Muscle', 'PREMIUM', 'ACTIVE', 'Shanika de Silva', 'Colombo', 96],
  ['Riverbend Fitness', 'BASIC', 'SUSPENDED', 'Kasun Rathnayake', 'Ratnapura', 110],
  ['Sacred City Gym', 'STANDARD', 'ACTIVE', 'Anoma Dissanayake', 'Anuradhapura', 124],
  ['Trinco Tide Fitness', 'BASIC', 'ACTIVE', 'Farook Rizvi', 'Trincomalee', 139],
  ['Blue Lotus Studio', 'STANDARD', 'ACTIVE', 'Ishara Pathirana', 'Gampaha', 151],
  ['Core Collective', 'PREMIUM', 'ACTIVE', 'Menaka Abeysekera', 'Dehiwala', 168],
  ['Kinetic Lab', 'STANDARD', 'CANCELLED', 'Pradeep Liyanage', 'Moratuwa', 190],
  ['Golden Gate Gym', 'BASIC', 'ACTIVE', 'Sampath Herath', 'Polonnaruwa', 205],
  ['Zenith Athletics', 'PREMIUM', 'ACTIVE', 'Roshani Mendis', 'Kotte', 222],
  ['Southern Steel', 'STANDARD', 'ACTIVE', 'Nuwan Samarasekera', 'Hambantota', 240],
  ['Cinnamon Fitness', 'BASIC', 'ACTIVE', 'Upeksha Wijesinghe', 'Ambalangoda', 263],
  ['Ridge Runners', 'BASIC', 'SUSPENDED', 'Gayan Karunaratne', 'Matale', 287],
];

const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function createTenantMocks(): HttpHandler[] {
  let tenants: StoredTenant[] = [];
  let branches: StoredBranch[] = [];
  let history: StoredHistory[] = [];
  // Its own counter, so the gyms and branches keep the ids they had before history existed.
  let historySeq = 0;
  let seq = 0;

  const newId = (prefix: string) => {
    seq += 1;
    return `${prefix}-0000-0000-0000-${String(seq).padStart(12, '0')}`;
  };
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

  // -------------------------------------------------------------------------
  // Seed
  // -------------------------------------------------------------------------

  interface GymSeed {
    id: UUID;
    name: string;
    slug: string;
    phone: string;
    address: string;
    plan: PlanCode;
    status: TenantStatus;
    ownerName: string;
    ownerEmail: string;
    registeredDaysAgo: number;
    reason?: string;
  }

  /** `fromPlan` / `toPlan` are only given for CHANGE_PLAN. */
  function addHistory(
    tenantId: UUID,
    entry: Omit<TenantStatusHistoryEntry, 'id' | 'changedBy' | 'fromPlan' | 'toPlan'> &
      Partial<Pick<TenantStatusHistoryEntry, 'fromPlan' | 'toPlan'>>,
  ) {
    historySeq += 1;
    const id = `55555555-0000-0000-0000-${String(historySeq).padStart(12, '0')}`;
    history.push({ fromPlan: null, toPlan: null, ...entry, id, tenantId, changedBy: null });
  }

  function seedGym(g: GymSeed) {
    const createdAt = daysAgo(g.registeredDaysAgo);
    const changedAt = g.reason ? daysAgo(1) : createdAt;
    // A suspended or cancelled gym was registered active, then changed a day ago.
    const registeredAs: TenantStatus = g.status === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
    addHistory(g.id, {
      action: 'REGISTER',
      fromStatus: null,
      toStatus: registeredAs,
      reason: null,
      changedAt: createdAt,
    });
    if (g.status !== registeredAs) {
      addHistory(g.id, {
        action: g.status === 'CANCELLED' ? 'CANCEL' : 'SUSPEND',
        fromStatus: registeredAs,
        toStatus: g.status,
        reason: g.reason ?? null,
        changedAt,
      });
    }
    tenants.push({
      id: g.id,
      name: g.name,
      slug: g.slug,
      ownerEmail: g.ownerEmail,
      plan: g.plan,
      status: g.status,
      currency: DEFAULT_CURRENCY,
      createdAt,
      contactPhone: g.phone,
      address: g.address,
      timezone: DEFAULT_TIME_ZONE,
      owner: { fullName: g.ownerName, email: g.ownerEmail, phone: g.phone },
      subscription: {
        plan: g.plan,
        status: g.status,
        startedOn: createdAt.slice(0, 10),
        trialEndsOn:
          g.status === 'TRIAL' ? dayFromToday({ days: TRIAL_DAYS - g.registeredDaysAgo }) : null,
        currentPeriodEndsOn: g.status === 'TRIAL' ? null : dayFromToday({ days: 20 }),
      },
      statusChangedAt: changedAt,
      statusReason: g.reason ?? null,
    });
  }

  function seedBranch(
    tenantId: UUID,
    id: UUID,
    fields: Pick<Branch, 'name' | 'code' | 'address' | 'phone'>,
    createdDaysAgo: number,
  ) {
    branches.push({
      ...fields,
      id,
      tenantId,
      email: null,
      timezone: DEFAULT_TIME_ZONE,
      active: true,
      createdAt: daysAgo(createdDaysAgo),
    });
  }

  function seed() {
    tenants = [];
    branches = [];
    history = [];
    historySeq = 0;
    seq = 0;

    seedGym({
      id: ATLAS_TENANT_ID,
      name: 'Atlas Fitness',
      slug: 'atlas-fitness',
      phone: '+94771000001',
      address: '10 Main Street, Colombo',
      plan: 'PREMIUM',
      status: 'ACTIVE',
      ownerName: 'Nimal Perera',
      ownerEmail: 'owner@atlasfitness.lk',
      registeredDaysAgo: 320,
    });
    seedBranch(
      ATLAS_TENANT_ID,
      ATLAS_COLOMBO_BRANCH_ID,
      { name: 'Colombo', code: 'CMB', address: '10 Colombo Road, Colombo', phone: '+94112000000' },
      320,
    );
    seedBranch(
      ATLAS_TENANT_ID,
      ATLAS_NUGEGODA_BRANCH_ID,
      {
        name: 'Nugegoda',
        code: 'NUG',
        address: '11 Nugegoda Road, Colombo',
        phone: '+94112000001',
      },
      200,
    );

    seedGym({
      id: PULSE_TENANT_ID,
      name: 'Pulse Studio',
      slug: 'pulse-studio',
      phone: '+94812000001',
      address: '11 Main Street, Kandy',
      plan: 'BASIC',
      status: 'TRIAL',
      ownerName: 'Ayesha Ranasinghe',
      ownerEmail: 'owner@pulsestudio.lk',
      registeredDaysAgo: 6,
    });
    seedBranch(
      PULSE_TENANT_ID,
      PULSE_KANDY_BRANCH_ID,
      { name: 'Kandy', code: 'KDY', address: '11 Kandy Road, Kandy', phone: '+94812000100' },
      6,
    );

    DEMO_GYMS.forEach(([name, plan, status, ownerName, city, registeredDaysAgo], index) => {
      const id = newId('33333333');
      const phone = `+9477200${String(index + 1).padStart(4, '0')}`;
      const address = `${index + 1} Station Road, ${city}`;
      const slug = slugOf(name);
      seedGym({
        id,
        name,
        slug,
        phone,
        address,
        plan,
        status,
        ownerName,
        ownerEmail: `owner@${slug}.example`,
        registeredDaysAgo,
        reason:
          status === 'SUSPENDED'
            ? 'Subscription payment is overdue.'
            : status === 'CANCELLED'
              ? 'The owner closed the gym.'
              : undefined,
      });
      seedBranch(
        id,
        newId('44444444'),
        { name: 'Main', code: 'MAIN', address, phone },
        registeredDaysAgo,
      );
    });
  }
  seed();
  onMockDbReset(seed);

  // -------------------------------------------------------------------------
  // Callers and errors
  // -------------------------------------------------------------------------

  /**
   * The caller's role if it is one of `allowed`; otherwise the 401 / 403 to return.
   * A request with no token at all acts as the first allowed role: the signed-in app always
   * sends one, but tests that only set a user (`renderApp({ user: 'SUPER_ADMIN' })`) don't,
   * and a 401 would sign them out in the middle of the test.
   */
  function authorize(request: Request, allowed: readonly [Role, ...Role[]]): Role | Response {
    const auth = request.headers.get('authorization');
    if (!auth) return allowed[0];
    let role: Role | null = null;
    if (auth === `Bearer ${MOCK_ACCESS_TOKEN}`) {
      role = readMockRole();
    } else if (auth.startsWith('Bearer mock.')) {
      const userId = auth.slice('Bearer mock.'.length);
      role = ROLES.find((r) => roleId(r) === userId) ?? null;
    }
    if (!role) return problem({ status: 401, code: 'UNAUTHENTICATED', message: 'Sign in first' });
    if (!allowed.includes(role)) {
      return problem({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Your role has no access to this',
      });
    }
    return role;
  }

  const invalid = (...errors: (readonly [field: string, code: FieldCode])[]) =>
    validationError(errors.map(([field, code]) => ({ field, code, message: MESSAGE[code] })));
  const conflict = (field: string, code: FieldCode) =>
    problem({
      status: 409,
      code,
      message: MESSAGE[code],
      fieldErrors: [{ field, code, message: MESSAGE[code] }],
    });
  const tenantNotFound = () => notFound('TENANT_NOT_FOUND', 'No such gym.');
  const branchNotFound = () => notFound('BRANCH_NOT_FOUND', 'No such branch in this gym.');

  async function readBody(request: Request): Promise<Json | Response> {
    const body: unknown = await request.json().catch(() => null);
    return isJson(body) ? body : validationError([], 'The request body must be a JSON object.');
  }

  // -------------------------------------------------------------------------
  // Views
  // -------------------------------------------------------------------------

  const branchesOfGym = (tenantId: UUID) =>
    branches.filter((b) => b.tenantId === tenantId).sort((a, b) => compare(a.name, b.name));
  const toBranch = ({ tenantId: _tenantId, ...branch }: StoredBranch): Branch => branch;
  const toDetail = (t: StoredTenant): TenantDetail => ({
    ...t,
    branchCount: branchesOfGym(t.id).length,
  });
  const toSummary = (t: StoredTenant): TenantSummary => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    ownerEmail: t.ownerEmail,
    plan: t.plan,
    status: t.status,
    currency: t.currency,
    branchCount: branchesOfGym(t.id).length,
    createdAt: t.createdAt,
  });

  /** Copy a branch to the shared db, which other features' mocks check ids against. */
  function share({ id, tenantId, name }: StoredBranch) {
    const shared = db.branches.find((b) => b.id === id);
    if (shared) shared.name = name;
    else db.branches.push({ id, tenantId, name });
  }

  /** The branch fields of a create or PATCH, checked together (backend: BranchFields). */
  function checkBranch(
    fields: Json,
    checks: FieldChecks,
  ): Omit<Branch, 'id' | 'active' | 'createdAt'> {
    const { email } = fields;
    const noEmail =
      email === undefined || email === null || (typeof email === 'string' && !email.trim());
    return {
      name: checks.text('name', fields.name, { min: NAME_MIN, max: NAME_MAX }),
      code: checks.pattern('code', fields.code, 'INVALID_BRANCH_CODE', (v) => BRANCH_CODE.test(v), {
        normalise: (v) => v.toUpperCase(),
      }),
      address: checks.text('address', fields.address, { min: ADDRESS_MIN, max: ADDRESS_MAX }),
      phone: checks.phone('phone', fields.phone),
      email: noEmail ? null : checks.email('email', email),
      timezone: checks.pattern('timezone', fields.timezone, 'INVALID_TIMEZONE', isTimeZone),
    };
  }

  const codeTaken = (code: string, exceptId?: UUID) =>
    branchesOfGym(currentTenantId()).some((b) => b.code === code && b.id !== exceptId);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  return [
    http.get(apiUrl('/platform/tenants'), ({ request }) => {
      const caller = authorize(request, ['SUPER_ADMIN']);
      if (caller instanceof Response) return caller;

      const query = new URL(request.url).searchParams;
      const status = query.get('status') || undefined;
      const plan = query.get('plan') || undefined;
      const search = (query.get('search') ?? '').trim().toLowerCase();
      if (status && !isStatus(status)) return invalid(['status', 'INVALID_FORMAT']);
      if (plan && !isPlan(plan)) return invalid(['plan', 'INVALID_FORMAT']);

      for (const [name, min, max] of [
        ['page', 0, Infinity],
        ['size', 1, MAX_PAGE_SIZE],
      ] as const) {
        const value = query.get(name);
        if (value === null) continue;
        if (!/^-?\d+$/.test(value)) return invalid([name, 'INVALID_FORMAT']);
        if (Number(value) < min || Number(value) > max) return invalid([name, 'OUT_OF_RANGE']);
      }

      const [sortField = '', direction = 'asc'] = (query.get('sort') ?? 'createdAt,desc').split(
        ',',
      );
      const sortKeys: Record<string, (t: StoredTenant) => string> = {
        createdAt: (t) => t.createdAt,
        name: (t) => t.name.toLowerCase(),
        slug: (t) => t.slug,
      };
      const sortKey = sortKeys[sortField];
      if (!sortKey || (direction !== 'asc' && direction !== 'desc')) {
        return invalid(['sort', 'INVALID_SORT']);
      }

      const rows = tenants
        .filter((t) => !status || t.status === status)
        .filter((t) => !plan || t.plan === plan)
        .filter(
          (t) =>
            !search ||
            [t.name.toLowerCase(), t.slug, t.ownerEmail].some((value) => value.includes(search)),
        )
        .sort(
          (a, b) =>
            compare(sortKey(a), sortKey(b)) * (direction === 'asc' ? 1 : -1) || compare(a.id, b.id),
        );
      return HttpResponse.json(paginate(rows.map(toSummary), request));
    }),

    http.post(apiUrl('/platform/tenants'), async ({ request }) => {
      const caller = authorize(request, ['SUPER_ADMIN']);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      if (body instanceof Response) return body;

      const checks = new FieldChecks();
      if (!isJson(body.gym)) checks.add('gym', 'REQUIRED');
      if (!isJson(body.owner)) checks.add('owner', 'REQUIRED');
      if (checks.errors.length) return validationError(checks.errors);
      const gym = body.gym as Json;
      const owner = body.owner as Json;

      const name = checks.text('gym.name', gym.name, { min: NAME_MIN, max: NAME_MAX });
      const slug = checks.pattern('gym.slug', gym.slug, 'INVALID_SLUG', (v) => SLUG.test(v), {
        min: SLUG_MIN,
        max: SLUG_MAX,
        normalise: (v) => v.toLowerCase(),
      });
      const contactPhone = checks.phone('gym.contactPhone', gym.contactPhone);
      const address = checks.text('gym.address', gym.address, {
        min: ADDRESS_MIN,
        max: ADDRESS_MAX,
      });
      const fullName = checks.text('owner.fullName', owner.fullName, {
        min: NAME_MIN,
        max: NAME_MAX,
      });
      const email = checks.email('owner.email', owner.email);
      const phone = checks.phone('owner.phone', owner.phone);
      const { plan, startTrial } = body;
      if (!isPlan(plan)) checks.add('plan', plan == null ? 'REQUIRED' : 'INVALID_FORMAT');
      if (typeof startTrial !== 'boolean') {
        checks.add('startTrial', startTrial == null ? 'REQUIRED' : 'INVALID_FORMAT');
      }
      // Optional; left out or null is LKR. Exactly as listed (upper case), like the backend enum.
      const currency = body.currency ?? DEFAULT_CURRENCY;
      if (!isCurrency(currency)) checks.add('currency', 'INVALID_FORMAT');
      if (checks.errors.length || !isPlan(plan) || !isCurrency(currency)) {
        return validationError(checks.errors);
      }

      if (tenants.some((t) => t.slug === slug)) return conflict('gym.slug', 'TENANT_SLUG_TAKEN');
      if (tenants.some((t) => t.ownerEmail === email)) {
        return conflict('owner.email', 'OWNER_EMAIL_TAKEN');
      }

      const now = new Date().toISOString();
      const status: TenantStatus = startTrial ? 'TRIAL' : 'ACTIVE';
      const tenant: StoredTenant = {
        id: newId('33333333'),
        name,
        slug,
        ownerEmail: email,
        plan,
        status,
        currency,
        createdAt: now,
        contactPhone,
        address,
        timezone: DEFAULT_TIME_ZONE,
        owner: { fullName, email, phone },
        subscription: {
          plan,
          status,
          startedOn: dayFromToday(),
          trialEndsOn: startTrial ? dayFromToday({ days: TRIAL_DAYS }) : null,
          currentPeriodEndsOn: startTrial ? null : dayFromToday({ months: 1 }),
        },
        statusChangedAt: now,
        statusReason: null,
      };
      tenants.push(tenant);
      addHistory(tenant.id, {
        action: 'REGISTER',
        fromStatus: null,
        toStatus: status,
        reason: null,
        changedAt: now,
      });
      seedBranch(
        tenant.id,
        newId('44444444'),
        { name: 'Main', code: 'MAIN', address, phone: contactPhone },
        0,
      );
      return HttpResponse.json(toDetail(tenant), {
        status: 201,
        headers: { Location: `/api/v1/platform/tenants/${tenant.id}` },
      });
    }),

    http.get(apiUrl('/platform/tenants/:id'), ({ request, params }) => {
      const caller = authorize(request, ['SUPER_ADMIN']);
      if (caller instanceof Response) return caller;
      const tenant = tenants.find((t) => t.id === params.id);
      return tenant ? HttpResponse.json(toDetail(tenant)) : tenantNotFound();
    }),

    http.get(apiUrl('/platform/tenants/:id/branches'), ({ request, params }) => {
      const caller = authorize(request, ['SUPER_ADMIN']);
      if (caller instanceof Response) return caller;
      const tenant = tenants.find((t) => t.id === params.id);
      if (!tenant) return tenantNotFound();
      return HttpResponse.json(branchesOfGym(tenant.id).map(toBranch));
    }),

    http.get(apiUrl('/platform/tenants/:id/status-history'), ({ request, params }) => {
      const caller = authorize(request, ['SUPER_ADMIN']);
      if (caller instanceof Response) return caller;
      const tenant = tenants.find((t) => t.id === params.id);
      if (!tenant) return tenantNotFound();
      // Newest first; entries of the same moment keep the order they were added in, reversed.
      const rows = history
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => row.tenantId === tenant.id)
        .sort((a, b) => compare(b.row.changedAt, a.row.changedAt) || b.index - a.index)
        .map(({ row: { tenantId: _tenantId, ...entry } }) => entry);
      return HttpResponse.json(rows);
    }),

    http.patch(apiUrl('/platform/tenants/:id/status'), async ({ request, params }) => {
      const caller = authorize(request, ['SUPER_ADMIN']);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      if (body instanceof Response) return body;

      const { action } = body;
      if (!isAction(action)) {
        return invalid(['action', action == null ? 'REQUIRED' : 'INVALID_FORMAT']);
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (reason.length > REASON_MAX) return invalid(['reason', 'TOO_LONG']);
      if (!reason) return invalid(['reason', 'REQUIRED']);

      const tenant = tenants.find((t) => t.id === params.id);
      if (!tenant) return tenantNotFound();
      if (!ALLOWED_ACTIONS[tenant.status].includes(action)) {
        const from = TENANT_STATUS_BADGE[tenant.status].label.toLowerCase();
        return businessRule(
          'INVALID_STATUS_TRANSITION',
          `A ${from} gym can't be ${ACTION_PAST[action]}.`,
        );
      }

      const status = NEXT_STATUS[action];
      const changedAt = new Date().toISOString();
      addHistory(tenant.id, {
        action,
        fromStatus: tenant.status,
        toStatus: status,
        reason,
        changedAt,
      });
      tenant.status = status;
      tenant.statusChangedAt = changedAt;
      tenant.statusReason = reason;
      tenant.subscription = {
        ...tenant.subscription,
        status,
        trialEndsOn: null,
        currentPeriodEndsOn:
          action === 'ACTIVATE'
            ? dayFromToday({ months: 1 })
            : tenant.subscription.currentPeriodEndsOn,
      };
      return HttpResponse.json(toDetail(tenant));
    }),

    // FR-TEN-08. Order as the backend: role, body, gym exists, gym cancelled, same plan.
    http.patch(apiUrl('/platform/tenants/:id/plan'), async ({ request, params }) => {
      const caller = authorize(request, ['SUPER_ADMIN']);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      if (body instanceof Response) return body;

      const checks = new FieldChecks();
      const { plan } = body;
      if (!isPlan(plan)) checks.add('plan', plan == null ? 'REQUIRED' : 'INVALID_FORMAT');
      const reason = checks.text('reason', body.reason, { max: REASON_MAX });
      if (checks.errors.length || !isPlan(plan)) return validationError(checks.errors);

      const tenant = tenants.find((t) => t.id === params.id);
      if (!tenant) return tenantNotFound();
      if (tenant.status === 'CANCELLED') {
        return businessRule('TENANT_CANCELLED', "A cancelled gym's plan can't be changed.");
      }
      if (tenant.plan === plan) return HttpResponse.json(toDetail(tenant)); // no-op

      addHistory(tenant.id, {
        action: 'CHANGE_PLAN',
        fromStatus: tenant.status,
        toStatus: tenant.status,
        fromPlan: tenant.plan,
        toPlan: plan,
        reason,
        changedAt: new Date().toISOString(),
      });
      tenant.plan = plan;
      tenant.subscription = { ...tenant.subscription, plan };
      return HttpResponse.json(toDetail(tenant));
    }),

    http.get(apiUrl('/branches'), ({ request }) => {
      const role = authorize(request, ['OWNER', 'RECEPTIONIST', 'TRAINER', 'FINANCE']);
      if (role instanceof Response) return role;
      // Same assignments as the auth mocks: the trainer works in both Atlas branches.
      const own = [
        ATLAS_COLOMBO_BRANCH_ID,
        ...(role === 'TRAINER' ? [ATLAS_NUGEGODA_BRANCH_ID] : []),
      ];
      return HttpResponse.json(
        branchesOfGym(currentTenantId())
          .filter((b) => role === 'OWNER' || own.includes(b.id))
          .map(toBranch),
      );
    }),

    http.post(apiUrl('/branches'), async ({ request }) => {
      const caller = authorize(request, ['OWNER']);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      if (body instanceof Response) return body;

      const checks = new FieldChecks();
      const fields = checkBranch({ timezone: DEFAULT_TIME_ZONE, ...body }, checks);
      if (checks.errors.length) return validationError(checks.errors);
      if (codeTaken(fields.code)) return conflict('code', 'BRANCH_CODE_TAKEN');

      const branch: StoredBranch = {
        ...fields,
        id: newId('44444444'),
        tenantId: currentTenantId(),
        active: true,
        createdAt: new Date().toISOString(),
      };
      branches.push(branch);
      share(branch);
      return HttpResponse.json(toBranch(branch), { status: 201 });
    }),

    http.patch(apiUrl('/branches/:id'), async ({ request, params }) => {
      const caller = authorize(request, ['OWNER']);
      if (caller instanceof Response) return caller;
      const body = await readBody(request);
      if (body instanceof Response) return body;

      const branch = branchesOfGym(currentTenantId()).find((b) => b.id === params.id);
      if (!branch) return branchNotFound();
      const checks = new FieldChecks();
      const fields = checkBranch({ ...toBranch(branch), ...body }, checks);
      const active = 'active' in body ? body.active : branch.active;
      if (typeof active !== 'boolean') {
        checks.add('active', active == null ? 'REQUIRED' : 'INVALID_FORMAT');
      }
      if (checks.errors.length || typeof active !== 'boolean') {
        return validationError(checks.errors);
      }
      if (codeTaken(fields.code, branch.id)) return conflict('code', 'BRANCH_CODE_TAKEN');
      const otherActive = branchesOfGym(branch.tenantId).some(
        (b) => b.active && b.id !== branch.id,
      );
      if (branch.active && !active && !otherActive) {
        return businessRule('LAST_ACTIVE_BRANCH', 'A gym needs at least one active branch.');
      }

      Object.assign(branch, fields, { active });
      share(branch);
      return HttpResponse.json(toBranch(branch));
    }),
  ];
}

export const handlers: HttpHandler[] = import.meta.env.DEV ? createTenantMocks() : [];
