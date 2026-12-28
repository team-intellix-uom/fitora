/**
 * MSW handlers for the CRM module (docs/api/crm.md), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts: they run in tests and,
 * with VITE_USE_MOCKS=true, in the browser.
 *
 * Callers: the token decides who is calling, as in the members mocks
 *   (`mock.<id>` from mockSignIn / signInAs, or the VITE_MOCK_AUTH role picker's
 *   token). OWNER sees every branch, RECEPTIONIST Colombo. Other roles get 403.
 * Data: 10 Atlas Fitness leads (Colombo + Nugegoda) in every status, with
 *   overdue, due-today and upcoming follow-ups, and 1 Pulse Studio lead (other
 *   tenant). Converting creates a pretend member number; ID number
 *   199000000000 answers 409 ID_NUMBER_ALREADY_EXISTS.
 */
import { http, HttpResponse, type HttpHandler, type JsonBodyType } from 'msw';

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
  branchesOf,
  currentTenantId,
  db,
  onMockDbReset,
  paginate,
  problem,
  validationError,
} from '@/mocks/db';

import {
  EMAIL,
  ID_PATTERNS,
  INTEREST_MAX,
  LOST_REASON_MAX,
  MAX_SCHEDULE_DAYS,
  NAME_MAX,
  NOTES_MAX,
  SOURCE_DETAIL_MAX,
  isE164,
  phoneDigits,
} from './fieldRules';
import {
  FOLLOW_UP_CHANNELS,
  FOLLOW_UP_OUTCOMES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  OPEN_STATUSES,
  type FollowUp,
  type FollowUpChannel,
  type FollowUpOutcome,
  type Lead,
  type LeadSource,
  type LeadStatus,
} from './types';

const CRM_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];
type CrmRole = (typeof CRM_ROLES)[number];

interface Caller {
  role: CrmRole;
  /** [] = every branch (OWNER). */
  branchIds: UUID[];
}

type StoredLead = Omit<Lead, 'branchName' | 'fullName' | 'overdue'> & { tenantId: UUID };
type StoredFollowUp = Omit<FollowUp, 'overdue'> & { tenantId: UUID };

/** ID number the convert mock treats as an existing member. */
export const MOCK_DUPLICATE_ID = '199000000000';
export const MOCK_EXISTING_MEMBER_ID = '22222222-0000-0000-0000-000000000099';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const isOpen = (s: LeadStatus) => (OPEN_STATUSES as readonly string[]).includes(s);
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): value is T =>
    typeof value === 'string' && (values as readonly string[]).includes(value);

function createCrmMocks() {
  // -------------------------------------------------------------------------
  // Seed
  // -------------------------------------------------------------------------

  let leads: StoredLead[] = [];
  let followUps: StoredFollowUp[] = [];
  let seq = 0;
  let memberSeq = 200;

  const id = (prefix: string) => {
    seq += 1;
    return `${prefix}-0000-0000-0000-${String(seq).padStart(12, '0')}`;
  };
  const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

  function seedLead(
    tenantId: UUID,
    branchId: UUID,
    firstName: string,
    lastName: string | null,
    phone: string,
    source: LeadSource,
    status: LeadStatus,
    createdDaysAgo: number,
    extra: Partial<StoredLead> = {},
  ): StoredLead {
    const createdAt = iso(-createdDaysAgo * DAY);
    const lead: StoredLead = {
      id: id('33333333'),
      tenantId,
      branchId,
      firstName,
      lastName,
      phone,
      email: null,
      source,
      sourceDetail: null,
      interest: null,
      notes: null,
      status,
      lostReason: status === 'LOST' ? 'Joined a gym closer to home' : null,
      statusChangedAt: createdAt,
      lastContactedAt: null,
      nextFollowUpAt: null,
      convertedMember: null,
      convertedAt: null,
      createdAt,
      updatedAt: createdAt,
      ...extra,
    };
    leads.push(lead);
    return lead;
  }

  function seedFollowUp(lead: StoredLead, dueOffsetMs: number, channel: FollowUpChannel = 'CALL') {
    followUps.push({
      id: id('44444444'),
      tenantId: lead.tenantId,
      leadId: lead.id,
      channel,
      status: 'SCHEDULED',
      dueAt: iso(dueOffsetMs),
      completedAt: null,
      outcome: null,
      notes: null,
      createdAt: lead.createdAt,
    });
  }

  function seed() {
    leads = [];
    followUps = [];
    seq = 0;
    memberSeq = 200;
    const A = ATLAS_TENANT_ID;
    const C = ATLAS_COLOMBO_BRANCH_ID;
    const N = ATLAS_NUGEGODA_BRANCH_ID;
    const nimali = seedLead(A, C, 'Nimali', 'Perera', '+94771234501', 'WALK_IN', 'NEW', 1, {
      interest: 'Weight loss',
      email: 'nimali@example.com',
    });
    seedFollowUp(nimali, -3 * 60 * MINUTE);
    const kasun = seedLead(A, C, 'Kasun', 'Silva', '+94771234502', 'REFERRAL', 'CONTACTED', 4, {
      sourceDetail: 'Referred by Dilshan',
      lastContactedAt: iso(-2 * DAY),
    });
    seedFollowUp(kasun, 2 * 60 * MINUTE, 'WHATSAPP');
    const ishara = seedLead(A, C, 'Ishara', 'Fernando', '+94771234503', 'WEBSITE', 'TRIAL', 6, {
      interest: 'PT sessions',
    });
    seedFollowUp(ishara, 3 * DAY, 'VISIT');
    seedLead(A, C, 'Ruwan', 'Jayasinghe', '+94771234504', 'SOCIAL_MEDIA', 'NEW', 0);
    seedLead(A, C, 'Tharindu', null, '+94771234505', 'PHONE', 'LOST', 12);
    seedLead(A, C, 'Sanduni', 'Wickrama', '+94771234506', 'WALK_IN', 'CONVERTED', 20, {
      convertedMember: { id: '22222222-0000-0000-0000-000000000005', memberNumber: 'MEM-000005' },
      convertedAt: iso(-15 * DAY),
    });
    const amal = seedLead(A, N, 'Amal', 'Dissanayake', '+94771234507', 'WALK_IN', 'NEW', 2);
    seedFollowUp(amal, -2 * DAY);
    seedLead(A, N, 'Chathu', 'Rathnayake', '+94771234508', 'WEBSITE', 'CONTACTED', 5);
    seedLead(A, N, 'Malsha', 'Gunawardena', '+94771234509', 'REFERRAL', 'TRIAL', 9);
    seedLead(A, N, 'Pradeep', 'Kumara', '+94771234510', 'OTHER', 'LOST', 30);
    seedLead(PULSE_TENANT_ID, PULSE_KANDY_BRANCH_ID, 'Other', 'Gym', '+94771234599', 'PHONE', 'NEW', 1);
    leads.forEach(refresh);
  }

  seed();
  onMockDbReset(seed);

  // -------------------------------------------------------------------------
  // Callers and access
  // -------------------------------------------------------------------------

  const roleId = (role: Role) => createMockUser(role).id;
  const STAFF: Record<CrmRole, UUID[]> = {
    OWNER: [],
    RECEPTIONIST: [ATLAS_COLOMBO_BRANCH_ID],
  };

  function callerFromRequest(request: Request): Caller | Response {
    const auth = request.headers.get('authorization') ?? '';
    let role: Role | null = null;
    if (auth === `Bearer ${MOCK_ACCESS_TOKEN}`) {
      role = readMockRole();
    } else if (auth.startsWith('Bearer mock.')) {
      const userId = auth.slice('Bearer mock.'.length);
      role = ROLES.find((r) => roleId(r) === userId) ?? null;
    }
    if (!role) return problem({ status: 401, code: 'UNAUTHENTICATED', message: 'Sign in first' });
    if (!oneOf(CRM_ROLES)(role)) return forbidden('Your role has no access to leads');
    return { role, branchIds: STAFF[role] };
  }

  const canActIn = (caller: Caller, branchId: UUID) =>
    caller.role === 'OWNER' || caller.branchIds.includes(branchId);
  const forbidden = (message = 'Your role has no access to this') =>
    problem({ status: 403, code: 'FORBIDDEN', message });
  const leadNotFound = () =>
    problem({ status: 404, code: 'LEAD_NOT_FOUND', message: 'No such lead in this gym' });
  const unprocessable = (code: string, message: string) => problem({ status: 422, code, message });
  const fe = (field: string, code: string, message: string): FieldError => ({
    field,
    code,
    message,
  });

  /** ProblemDetail with extension members (db.problem can't carry them). */
  function problemWith(status: number, code: string, detail: string, extra: JsonBodyType) {
    return HttpResponse.json(
      { type: 'about:blank', title: 'Error', status, code, detail, ...(extra as object) },
      { status, headers: { 'Content-Type': 'application/problem+json' } },
    );
  }

  const mine = () => leads.filter((l) => l.tenantId === currentTenantId());
  const inTenant = (branchId: unknown) =>
    branchesOf(currentTenantId()).some((b) => b.id === branchId);

  function currentBranch(request: Request, caller: Caller): UUID | Response {
    const header = request.headers.get('X-Branch-Id');
    if (!header) {
      return problem({ status: 400, code: 'BRANCH_REQUIRED', message: 'Select a branch first' });
    }
    if (!inTenant(header) || !canActIn(caller, header)) {
      return forbidden('You cannot act in this branch');
    }
    return header;
  }

  /** X-Branch-Id, or an owner's `branchId` (an id or ALL → null = every branch). */
  function listScope(request: Request, caller: Caller): UUID[] | null | Response {
    const param = new URL(request.url).searchParams.get('branchId');
    if (!param) {
      const branch = currentBranch(request, caller);
      return branch instanceof Response ? branch : [branch];
    }
    if (caller.role !== 'OWNER') return forbidden('Only an owner can look beyond the branch');
    if (param.toUpperCase() === 'ALL') return null;
    if (!inTenant(param)) {
      return problem({
        status: 400,
        code: 'BRANCH_NOT_IN_TENANT',
        message: 'Unknown branch',
        fieldErrors: [fe('branchId', 'BRANCH_NOT_IN_TENANT', 'This branch is not part of this gym')],
      });
    }
    return [param];
  }

  function loadLead(caller: Caller, leadId: unknown): StoredLead | Response {
    const lead = mine().find((l) => l.id === leadId);
    if (!lead) return leadNotFound();
    if (!canActIn(caller, lead.branchId)) return forbidden('This lead belongs to another branch');
    return lead;
  }

  // -------------------------------------------------------------------------
  // Derived fields
  // -------------------------------------------------------------------------

  const branchName = (branchId: UUID) => db.branches.find((b) => b.id === branchId)?.name ?? null;
  const fullName = (l: Pick<Lead, 'firstName' | 'lastName'>) =>
    l.lastName ? `${l.firstName} ${l.lastName}` : l.firstName;
  const now = () => Date.now();

  function toLead(l: StoredLead): Lead {
    const { tenantId: _tenantId, ...rest } = l;
    return {
      ...rest,
      branchName: branchName(l.branchId),
      fullName: fullName(l),
      overdue: !!l.nextFollowUpAt && Date.parse(l.nextFollowUpAt) < now(),
    };
  }

  function toFollowUp(f: StoredFollowUp): FollowUp {
    const { tenantId: _tenantId, ...rest } = f;
    return {
      ...rest,
      overdue: f.status === 'SCHEDULED' && !!f.dueAt && Date.parse(f.dueAt) < now(),
    };
  }

  function refresh(lead: StoredLead) {
    const own = followUps.filter((f) => f.leadId === lead.id);
    const scheduled = own.filter((f) => f.status === 'SCHEDULED' && f.dueAt).map((f) => f.dueAt!);
    const done = own.filter((f) => f.status === 'DONE' && f.completedAt).map((f) => f.completedAt!);
    lead.nextFollowUpAt = scheduled.sort()[0] ?? null;
    lead.lastContactedAt = done.sort().at(-1) ?? lead.lastContactedAt;
  }

  function touch(lead: StoredLead) {
    lead.updatedAt = new Date().toISOString();
  }

  function setStatus(lead: StoredLead, status: LeadStatus) {
    lead.status = status;
    lead.statusChangedAt = new Date().toISOString();
    touch(lead);
  }

  function cancelScheduled(lead: StoredLead) {
    followUps
      .filter((f) => f.leadId === lead.id && f.status === 'SCHEDULED')
      .forEach((f) => (f.status = 'CANCELLED'));
    refresh(lead);
  }

  const startOfTomorrow = () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
    return Date.parse(`${today}T00:00:00+05:30`) + DAY;
  };

  // -------------------------------------------------------------------------
  // Validation
  // -------------------------------------------------------------------------

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

  function leadFieldErrors(body: Record<string, unknown>): FieldError[] {
    const errors: FieldError[] = [];
    const max = (field: string, limit: number) => {
      if (text(body[field]).length > limit) {
        errors.push(fe(field, 'TOO_LONG', 'This value is too long.'));
      }
    };
    if (!text(body.firstName)) errors.push(fe('firstName', 'REQUIRED', 'This field is required.'));
    max('firstName', NAME_MAX);
    max('lastName', NAME_MAX);
    if (!text(body.phone)) errors.push(fe('phone', 'REQUIRED', 'This field is required.'));
    else if (!isE164(text(body.phone))) {
      errors.push(fe('phone', 'INVALID_PHONE', 'Use international format, e.g. +94771234567.'));
    }
    if (text(body.email) && !EMAIL.test(text(body.email))) {
      errors.push(fe('email', 'INVALID_EMAIL', 'Enter a valid email address.'));
    }
    if (!oneOf(LEAD_SOURCES)(body.source)) {
      errors.push(fe('source', 'REQUIRED', 'This field is required.'));
    }
    max('sourceDetail', SOURCE_DETAIL_MAX);
    max('interest', INTEREST_MAX);
    max('notes', NOTES_MAX);
    return errors;
  }

  function dueAtErrors(value: unknown, field: string): FieldError[] {
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
      return [fe(field, 'REQUIRED', 'This field is required.')];
    }
    if (Date.parse(value) > now() + MAX_SCHEDULE_DAYS * DAY) {
      return [fe(field, 'OUT_OF_RANGE', 'This value is out of range.')];
    }
    return [];
  }

  /** 409 when another open lead has `phone`. */
  function openPhoneClash(phone: string, excludedId?: UUID): Response | null {
    const other = mine().find(
      (l) => l.phone === phone && isOpen(l.status) && l.id !== excludedId,
    );
    return other
      ? problemWith(409, 'LEAD_PHONE_EXISTS', 'Another open lead already has this phone number.', {
          existingLeadId: other.id,
          fieldErrors: [
            fe('phone', 'LEAD_PHONE_EXISTS', 'Another open lead already has this phone number.'),
          ],
        })
      : null;
  }

  const orNull = (value: unknown) => text(value) || null;

  function scheduled(lead: StoredLead, channel: FollowUpChannel, dueAt: string, notes: unknown) {
    const f: StoredFollowUp = {
      id: id('44444444'),
      tenantId: lead.tenantId,
      leadId: lead.id,
      channel,
      status: 'SCHEDULED',
      dueAt: new Date(dueAt).toISOString(),
      completedAt: null,
      outcome: null,
      notes: orNull(notes),
      createdAt: new Date().toISOString(),
    };
    followUps.push(f);
    return f;
  }

  function contacted(lead: StoredLead) {
    refresh(lead);
    if (lead.status === 'NEW') setStatus(lead, 'CONTACTED');
    else touch(lead);
  }

  async function readJson(request: Request): Promise<Record<string, unknown>> {
    try {
      const body: unknown = await request.json();
      return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  return [
    http.get(apiUrl('/leads/followups'), ({ request }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const scope = listScope(request, caller);
      if (scope instanceof Response) return scope;
      const due = new URL(request.url).searchParams.get('due') ?? 'DUE';
      const t = now();
      const [from, before] =
        due === 'OVERDUE' ? [0, t] : due === 'UPCOMING' ? [t, Infinity] : [0, startOfTomorrow()];
      const rows = followUps
        .filter((f) => f.tenantId === currentTenantId() && f.status === 'SCHEDULED' && f.dueAt)
        .map((f) => ({ f, lead: leads.find((l) => l.id === f.leadId)! }))
        .filter(({ lead }) => isOpen(lead.status) && (!scope || scope.includes(lead.branchId)))
        .filter(({ f }) => Date.parse(f.dueAt!) >= from && Date.parse(f.dueAt!) < before)
        .sort((a, b) => a.f.dueAt!.localeCompare(b.f.dueAt!))
        .map(({ f, lead }) => ({
          ...toFollowUp(f),
          lead: {
            id: lead.id,
            fullName: fullName(lead),
            phone: lead.phone,
            status: lead.status,
            branchId: lead.branchId,
          },
        }));
      return HttpResponse.json(paginate(rows, request));
    }),

    http.get(apiUrl('/leads'), ({ request }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const scope = listScope(request, caller);
      if (scope instanceof Response) return scope;
      const params = new URL(request.url).searchParams;
      const statuses = params.getAll('status');
      if (statuses.some((s) => !oneOf(LEAD_STATUSES)(s))) {
        return validationError([fe('status', 'INVALID_FORMAT', 'This value has the wrong format.')]);
      }
      const sources = params.getAll('source');
      const wanted = statuses.length ? statuses : [...OPEN_STATUSES];
      const search = (params.get('search') ?? '').trim().toLowerCase();
      const digits = phoneDigits(search);
      const followUp = params.get('followUp');
      const t = now();
      const rows = mine()
        .filter((l) => !scope || scope.includes(l.branchId))
        .filter((l) => wanted.includes(l.status))
        .filter((l) => !sources.length || sources.includes(l.source))
        .filter(
          (l) =>
            search.length < 2 ||
            fullName(l).toLowerCase().includes(search) ||
            (l.email ?? '').includes(search) ||
            (digits.length >= 2 && l.phone.includes(digits)),
        )
        .filter((l) => {
          const next = l.nextFollowUpAt ? Date.parse(l.nextFollowUpAt) : null;
          if (followUp === 'OVERDUE') return next !== null && next < t;
          if (followUp === 'DUE') return next !== null && next < startOfTomorrow();
          if (followUp === 'NONE') return next === null;
          return true;
        });
      const [field, dir] = (params.get('sort') ?? 'createdAt,desc').split(',');
      const SORTABLE = ['createdAt', 'nextFollowUpAt', 'firstName', 'statusChangedAt'] as const;
      const key = SORTABLE.find((k) => k === field) ?? 'createdAt';
      rows.sort((a, b) => {
        // Missing values sort as the highest.
        const av = a[key] ?? '￿';
        const bv = b[key] ?? '￿';
        return dir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
      });
      return HttpResponse.json(paginate(rows.map(toLead), request));
    }),

    http.post(apiUrl('/leads'), async ({ request }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const body = await readJson(request);
      let branchId: UUID;
      if (body.branchId) {
        if (!inTenant(body.branchId)) {
          return problem({
            status: 400,
            code: 'BRANCH_NOT_IN_TENANT',
            message: 'Unknown branch',
            fieldErrors: [fe('branchId', 'BRANCH_NOT_IN_TENANT', 'Not a branch of this gym')],
          });
        }
        if (!canActIn(caller, body.branchId as UUID)) return forbidden();
        branchId = body.branchId as UUID;
      } else {
        const branch = currentBranch(request, caller);
        if (branch instanceof Response) return branch;
        branchId = branch;
      }
      const errors = leadFieldErrors(body);
      const first = body.firstFollowUp as Record<string, unknown> | null | undefined;
      if (first) {
        if (!oneOf(FOLLOW_UP_CHANNELS)(first.channel)) {
          errors.push(fe('firstFollowUp.channel', 'REQUIRED', 'This field is required.'));
        }
        errors.push(...dueAtErrors(first.dueAt, 'firstFollowUp.dueAt'));
      }
      if (errors.length) return validationError(errors);
      const clash = openPhoneClash(text(body.phone));
      if (clash) return clash;

      const at = new Date().toISOString();
      const lead: StoredLead = {
        id: id('33333333'),
        tenantId: currentTenantId(),
        branchId,
        firstName: text(body.firstName),
        lastName: orNull(body.lastName),
        phone: text(body.phone),
        email: orNull(body.email)?.toLowerCase() ?? null,
        source: body.source as LeadSource,
        sourceDetail: orNull(body.sourceDetail),
        interest: orNull(body.interest),
        notes: orNull(body.notes),
        status: 'NEW',
        lostReason: null,
        statusChangedAt: at,
        lastContactedAt: null,
        nextFollowUpAt: null,
        convertedMember: null,
        convertedAt: null,
        createdAt: at,
        updatedAt: at,
      };
      leads.push(lead);
      if (first) {
        scheduled(lead, first.channel as FollowUpChannel, first.dueAt as string, null);
        refresh(lead);
      }
      return HttpResponse.json(toLead(lead), {
        status: 201,
        headers: { Location: `/api/v1/leads/${lead.id}` },
      });
    }),

    http.get(apiUrl('/leads/:id'), ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      return lead instanceof Response ? lead : HttpResponse.json(toLead(lead));
    }),

    http.patch(apiUrl('/leads/:id'), async ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      if (lead.status === 'CONVERTED') {
        return unprocessable('LEAD_CONVERTED', 'This lead became a member.');
      }
      const patch = await readJson(request);
      const merged: Record<string, unknown> = { ...lead, ...patch };
      const errors = leadFieldErrors(merged);
      if (errors.length) return validationError(errors);
      if (patch.branchId && patch.branchId !== lead.branchId) {
        if (!inTenant(patch.branchId)) {
          return validationError([fe('branchId', 'BRANCH_NOT_IN_TENANT', 'Not a branch of this gym')]);
        }
        if (!canActIn(caller, patch.branchId as UUID)) return forbidden();
      }
      if (isOpen(lead.status) && text(merged.phone) !== lead.phone) {
        const clash = openPhoneClash(text(merged.phone), lead.id);
        if (clash) return clash;
      }
      Object.assign(lead, {
        branchId: merged.branchId,
        firstName: text(merged.firstName),
        lastName: orNull(merged.lastName),
        phone: text(merged.phone),
        email: orNull(merged.email)?.toLowerCase() ?? null,
        source: merged.source,
        sourceDetail: orNull(merged.sourceDetail),
        interest: orNull(merged.interest),
        notes: orNull(merged.notes),
      });
      touch(lead);
      return HttpResponse.json(toLead(lead));
    }),

    http.patch(apiUrl('/leads/:id/status'), async ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      const body = await readJson(request);
      const target = body.status;
      const reason = text(body.lostReason);
      if (!oneOf(LEAD_STATUSES)(target)) {
        return validationError([fe('status', 'REQUIRED', 'This field is required.')]);
      }
      if (target === 'LOST' && !reason) {
        return validationError([fe('lostReason', 'REQUIRED', 'This field is required.')]);
      }
      if (reason.length > LOST_REASON_MAX) {
        return validationError([fe('lostReason', 'TOO_LONG', 'This value is too long.')]);
      }
      if (lead.status === 'CONVERTED') {
        return unprocessable('LEAD_CONVERTED', 'This lead became a member.');
      }
      if (target === 'CONVERTED') {
        return unprocessable('CONVERSION_REQUIRED', 'Convert the lead to a member instead.');
      }
      if (target === lead.status) return HttpResponse.json(toLead(lead));
      if (!isOpen(lead.status) && isOpen(target)) {
        const clash = openPhoneClash(lead.phone, lead.id);
        if (clash) return clash;
      }
      if (target === 'LOST') cancelScheduled(lead);
      lead.lostReason = target === 'LOST' ? reason : null;
      setStatus(lead, target);
      return HttpResponse.json(toLead(lead));
    }),

    http.delete(apiUrl('/leads/:id'), ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      if (caller.role !== 'OWNER') return forbidden('Only an owner can delete leads');
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      if (lead.status === 'CONVERTED') {
        return unprocessable('LEAD_CONVERTED', 'A converted lead is kept with the member.');
      }
      leads = leads.filter((l) => l.id !== lead.id);
      followUps = followUps.filter((f) => f.leadId !== lead.id);
      return new HttpResponse(null, { status: 204 });
    }),

    http.post(apiUrl('/leads/:id/convert'), async ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      if (lead.status === 'CONVERTED') {
        return unprocessable('LEAD_ALREADY_CONVERTED', 'This lead is already a member.');
      }
      const body = await readJson(request);
      const errors: FieldError[] = [];
      const required = (field: string, value: unknown) => {
        if (!text(value)) errors.push(fe(field, 'REQUIRED', 'This field is required.'));
      };
      required('firstName', body.firstName);
      required('lastName', body.lastName);
      required('gender', body.gender);
      required('dateOfBirth', body.dateOfBirth);
      if (!isE164(text(body.phone))) errors.push(fe('phone', 'INVALID_PHONE', 'Invalid phone.'));
      const address = (body.address ?? {}) as Record<string, unknown>;
      required('address.line1', address.line1);
      required('address.city', address.city);
      const idType = body.idType as keyof typeof ID_PATTERNS;
      const idNumber = text(body.idNumber).toUpperCase();
      if (!(idType in ID_PATTERNS)) errors.push(fe('idType', 'REQUIRED', 'Required.'));
      else if (!ID_PATTERNS[idType].test(idNumber)) {
        errors.push(fe('idNumber', 'INVALID_NIC', 'Enter a valid ID number.'));
      }
      const contacts = Array.isArray(body.emergencyContacts) ? body.emergencyContacts : [];
      if (!contacts.length) {
        errors.push(fe('emergencyContacts', 'MIN_ONE', 'Add at least one emergency contact.'));
      }
      if (errors.length) return validationError(errors);
      const homeBranchId = (body.homeBranchId as UUID | undefined) ?? lead.branchId;
      if (!inTenant(homeBranchId)) {
        return validationError([fe('homeBranchId', 'BRANCH_NOT_IN_TENANT', 'Unknown branch.')]);
      }
      if (!canActIn(caller, homeBranchId)) return forbidden();
      if (idNumber === MOCK_DUPLICATE_ID) {
        return problemWith(409, 'ID_NUMBER_ALREADY_EXISTS', 'A member with this ID exists.', {
          existingMemberId: MOCK_EXISTING_MEMBER_ID,
          existingMemberNumber: 'MEM-000001',
          fieldErrors: [fe('idNumber', 'ID_NUMBER_ALREADY_EXISTS', 'Already registered.')],
        });
      }
      memberSeq += 1;
      const member = {
        id: `22222222-0000-0000-0000-${String(memberSeq).padStart(12, '0')}`,
        memberNumber: `MEM-${String(memberSeq).padStart(6, '0')}`,
        fullName: `${text(body.firstName)} ${text(body.lastName)}`,
      };
      cancelScheduled(lead);
      lead.convertedMember = { id: member.id, memberNumber: member.memberNumber };
      lead.convertedAt = new Date().toISOString();
      lead.lostReason = null;
      setStatus(lead, 'CONVERTED');
      return HttpResponse.json({ lead: toLead(lead), member });
    }),

    http.get(apiUrl('/leads/:id/followups'), ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      const own = followUps.filter((f) => f.leadId === lead.id);
      const open = own
        .filter((f) => f.status === 'SCHEDULED')
        .sort((a, b) => a.dueAt!.localeCompare(b.dueAt!));
      const rest = own
        .filter((f) => f.status !== 'SCHEDULED')
        .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt));
      return HttpResponse.json([...open, ...rest].map(toFollowUp));
    }),

    http.post(apiUrl('/leads/:id/followups'), async ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      if (!isOpen(lead.status)) return unprocessable('LEAD_CLOSED', 'The lead is closed.');
      const body = await readJson(request);
      const errors: FieldError[] = [];
      if (!oneOf(FOLLOW_UP_CHANNELS)(body.channel)) {
        errors.push(fe('channel', 'REQUIRED', 'This field is required.'));
      }
      if (body.action === 'SCHEDULE') errors.push(...dueAtErrors(body.dueAt, 'dueAt'));
      else if (body.action === 'LOG') {
        if (!oneOf(FOLLOW_UP_OUTCOMES)(body.outcome)) {
          errors.push(fe('outcome', 'REQUIRED', 'This field is required.'));
        }
      } else errors.push(fe('action', 'REQUIRED', 'This field is required.'));
      if (errors.length) return validationError(errors);

      let created: StoredFollowUp;
      if (body.action === 'SCHEDULE') {
        created = scheduled(lead, body.channel as FollowUpChannel, body.dueAt as string, body.notes);
        refresh(lead);
        touch(lead);
      } else {
        const at = new Date().toISOString();
        created = {
          id: id('44444444'),
          tenantId: lead.tenantId,
          leadId: lead.id,
          channel: body.channel as FollowUpChannel,
          status: 'DONE',
          dueAt: null,
          completedAt: (body.completedAt as string | undefined) ?? at,
          outcome: body.outcome as FollowUpOutcome,
          notes: orNull(body.notes),
          createdAt: at,
        };
        followUps.push(created);
        contacted(lead);
      }
      return HttpResponse.json(toFollowUp(created), { status: 201 });
    }),

    http.post(apiUrl('/leads/:id/followups/:fid/complete'), async ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      if (!isOpen(lead.status)) return unprocessable('LEAD_CLOSED', 'The lead is closed.');
      const f = followUps.find((x) => x.id === params.fid && x.leadId === lead.id);
      if (!f) return problem({ status: 404, code: 'FOLLOWUP_NOT_FOUND', message: 'Not found' });
      if (f.status !== 'SCHEDULED') {
        return unprocessable('FOLLOWUP_NOT_SCHEDULED', 'Only a scheduled follow-up can change.');
      }
      const body = await readJson(request);
      const errors: FieldError[] = [];
      if (!oneOf(FOLLOW_UP_OUTCOMES)(body.outcome)) {
        errors.push(fe('outcome', 'REQUIRED', 'This field is required.'));
      }
      const next = body.next as Record<string, unknown> | null | undefined;
      if (next) {
        if (!oneOf(FOLLOW_UP_CHANNELS)(next.channel)) {
          errors.push(fe('next.channel', 'REQUIRED', 'This field is required.'));
        }
        errors.push(...dueAtErrors(next.dueAt, 'next.dueAt'));
      }
      if (errors.length) return validationError(errors);
      f.status = 'DONE';
      f.outcome = body.outcome as FollowUpOutcome;
      f.completedAt = (body.completedAt as string | undefined) ?? new Date().toISOString();
      if (text(body.notes)) f.notes = text(body.notes);
      const created = next
        ? scheduled(lead, next.channel as FollowUpChannel, next.dueAt as string, null)
        : null;
      contacted(lead);
      return HttpResponse.json({
        completed: toFollowUp(f),
        next: created ? toFollowUp(created) : null,
      });
    }),

    http.patch(apiUrl('/leads/:id/followups/:fid'), async ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      if (!isOpen(lead.status)) return unprocessable('LEAD_CLOSED', 'The lead is closed.');
      const f = followUps.find((x) => x.id === params.fid && x.leadId === lead.id);
      if (!f) return problem({ status: 404, code: 'FOLLOWUP_NOT_FOUND', message: 'Not found' });
      if (f.status !== 'SCHEDULED') {
        return unprocessable('FOLLOWUP_NOT_SCHEDULED', 'Only a scheduled follow-up can change.');
      }
      const body = await readJson(request);
      if ('dueAt' in body) {
        const errors = dueAtErrors(body.dueAt, 'dueAt');
        if (errors.length) return validationError(errors);
        f.dueAt = new Date(body.dueAt as string).toISOString();
      }
      if (oneOf(FOLLOW_UP_CHANNELS)(body.channel)) f.channel = body.channel;
      if ('notes' in body) f.notes = orNull(body.notes);
      refresh(lead);
      touch(lead);
      return HttpResponse.json(toFollowUp(f));
    }),

    http.post(apiUrl('/leads/:id/followups/:fid/cancel'), ({ request, params }) => {
      const caller = callerFromRequest(request);
      if (caller instanceof Response) return caller;
      const lead = loadLead(caller, params.id);
      if (lead instanceof Response) return lead;
      if (!isOpen(lead.status)) return unprocessable('LEAD_CLOSED', 'The lead is closed.');
      const f = followUps.find((x) => x.id === params.fid && x.leadId === lead.id);
      if (!f) return problem({ status: 404, code: 'FOLLOWUP_NOT_FOUND', message: 'Not found' });
      if (f.status !== 'SCHEDULED') {
        return unprocessable('FOLLOWUP_NOT_SCHEDULED', 'Only a scheduled follow-up can change.');
      }
      f.status = 'CANCELLED';
      refresh(lead);
      touch(lead);
      return HttpResponse.json(toFollowUp(f));
    }),
  ];
}

export const handlers: HttpHandler[] = import.meta.env.DEV ? createCrmMocks() : [];
