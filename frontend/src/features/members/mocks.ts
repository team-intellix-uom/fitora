/**
 * MSW handlers for the members module (docs/api/members.md), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts: they run in tests and,
 * with VITE_USE_MOCKS=true, in the browser.
 *
 * Callers: the token decides who is calling, using the same ids as the auth mocks
 *   and createMockUser (`mock.<id>` from mockSignIn, or the VITE_MOCK_AUTH role
 *   picker's token). OWNER sees all branches, RECEPTIONIST Colombo, TRAINER
 *   (Kasun Jayasuriya) only the members assigned to him. Other roles get 403.
 * Data: ~36 Atlas Fitness members (Colombo + Nugegoda, a few inactive/archived,
 *   some with health warnings) and 4 Pulse Studio members (Kandy, other tenant).
 *   The newest seed member (MEM-000036, id 22222222-…-000000000001, Colombo,
 *   trainer Kasun, with notes and a document) is the `member@atlasfitness.lk`
 *   portal account.
 * Uploads become data: URLs (standing in for pre-signed URLs).
 * In the browser the data survives reloads (sessionStorage, see mockStore.ts);
 *   tests always start from the seed.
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
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
} from '@/mocks/db';

import {
  ADDRESS_MAX,
  CONDITION_MAX,
  DOCUMENT_DESCRIPTION_MAX,
  DOCUMENT_LIMIT,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPES,
  HEALTH_NOTES_MAX,
  ID_ERROR_CODE,
  MAX_AGE,
  MAX_EMERGENCY_CONTACTS,
  MIN_AGE,
  NAME_MAX,
  NOTE_MAX,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  PIN_LIMIT,
  ageOn,
  isE164,
  isValidIdNumber,
  normalizeIdNumber,
  todayInColombo,
} from './fieldRules';
import { MOCK_MEMBERS_STORAGE_KEY, readSnapshot, writeSnapshot } from './mockStore';
import {
  DOCUMENT_CATEGORIES,
  GENDERS,
  ID_TYPES,
  MEMBER_STATUSES,
  SEVERITIES,
  type DocumentCategory,
  type EmergencyContact,
  type EmergencyContactInput,
  type HealthWarning,
  type HealthWarningInput,
  type Member,
  type MemberDocument,
  type MemberNote,
  type MemberStatus,
  type MemberSummary,
  type RegisterMemberRequest,
  type Severity,
  type UpdateMemberRequest,
} from './types';

/** Fields the server derives on every read. */
type Derived =
  'homeBranchName' | 'assignedTrainerName' | 'activeHealthWarningCount' | 'highestActiveSeverity';

type StoredMember = Omit<Member, Derived> & { tenantId: UUID };
type StoredNote = MemberNote & { memberId: UUID };
type StoredDocument = MemberDocument & { memberId: UUID };

const MEMBER_ROLES = ['OWNER', 'RECEPTIONIST', 'TRAINER'] as const satisfies readonly Role[];
type MemberRole = (typeof MEMBER_ROLES)[number];

interface Caller {
  id: UUID;
  role: MemberRole;
  fullName: string;
  /** [] = every branch (OWNER). */
  branchIds: UUID[];
}

const SEVERITY_RANK: Record<Severity, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };

const pick = <T>(items: readonly T[], i: number): T => items[i % items.length] as T;
const pad = (n: number, width: number) => String(n).padStart(width, '0');

/**
 * Everything stateful lives in here and is only built on first use, so a
 * production build (where `handlers` folds to `[]`) drops this module and msw.
 */
function createMembersMocks() {
  // -------------------------------------------------------------------------
  // Staff (mirrors the auth mock accounts)
  // -------------------------------------------------------------------------

  const roleId = (role: Role) => createMockUser(role).id;
  const KASUN_ID = roleId('TRAINER');

  const STAFF: Record<MemberRole, Omit<Caller, 'id' | 'role'>> = {
    OWNER: { fullName: 'Nimal Perera', branchIds: [] },
    RECEPTIONIST: { fullName: 'Dilini Fernando', branchIds: [ATLAS_COLOMBO_BRANCH_ID] },
    TRAINER: {
      fullName: 'Kasun Jayasuriya',
      branchIds: [ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID],
    },
  };

  /** Trainers a member can be assigned to (TRAINER_NOT_ELIGIBLE otherwise). */
  const TRAINERS = [
    {
      id: KASUN_ID,
      tenantId: ATLAS_TENANT_ID,
      fullName: 'Kasun Jayasuriya',
      branchIds: [ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID],
      active: true,
    },
    {
      id: '11111111-0000-0000-0000-000000000010',
      tenantId: ATLAS_TENANT_ID,
      fullName: 'Chamari Atapattu',
      branchIds: [ATLAS_NUGEGODA_BRANCH_ID],
      active: false, // still INVITED in the auth mocks
    },
  ];

  /** Staff emails that a new portal account may not reuse. */
  const STAFF_EMAILS = [
    'owner@atlasfitness.lk',
    'reception@atlasfitness.lk',
    'trainer@atlasfitness.lk',
    'finance@atlasfitness.lk',
  ];

  function callerFromRequest(request: Request): Caller | 'unauthenticated' | 'forbidden' {
    const auth = request.headers.get('authorization') ?? '';
    let role: Role | null = null;
    if (auth === `Bearer ${MOCK_ACCESS_TOKEN}`) {
      role = readMockRole();
    } else if (auth.startsWith('Bearer mock.')) {
      const id = auth.slice('Bearer mock.'.length);
      role = ROLES.find((r) => roleId(r) === id) ?? null;
    }
    if (!role) return 'unauthenticated';
    if (!(MEMBER_ROLES as readonly Role[]).includes(role)) return 'forbidden';
    const staffRole = role as MemberRole;
    return { id: roleId(staffRole), role: staffRole, ...STAFF[staffRole] };
  }

  // -------------------------------------------------------------------------
  // Problems
  // -------------------------------------------------------------------------

  const fe = (field: string, code: string, message: string): FieldError => ({
    field,
    code,
    message,
  });

  /** ProblemDetail with extension members (db.problem can't carry them). */
  function problemWith(
    status: number,
    code: string,
    detail: string,
    extra: Record<string, JsonBodyType>,
  ) {
    return HttpResponse.json(
      { type: 'about:blank', title: 'Conflict', status, code, detail, fieldErrors: [], ...extra },
      { status, headers: { 'Content-Type': 'application/problem+json' } },
    );
  }

  const unauthenticated = () =>
    problem({ status: 401, code: 'UNAUTHENTICATED', message: 'Sign in again' });
  const forbidden = (message = 'You do not have access to this member') =>
    problem({ status: 403, code: 'FORBIDDEN', message });
  const memberNotFound = () => notFound('MEMBER_NOT_FOUND', 'Member not found');
  const unprocessable = (code: string, message: string) => problem({ status: 422, code, message });
  const erasedProblem = () =>
    unprocessable(
      'MEMBER_ERASED',
      "This member's personal data was erased, so the record can't be changed.",
    );

  // -------------------------------------------------------------------------
  // Seed data
  // -------------------------------------------------------------------------

  const FIRST_M = [
    'Ruwan',
    'Kasun',
    'Tharindu',
    'Dinesh',
    'Chathura',
    'Sameera',
    'Lahiru',
    'Isuru',
    'Nuwan',
  ];
  const FIRST_F = [
    'Sanduni',
    'Dilhani',
    'Nadeesha',
    'Hiruni',
    'Ishara',
    'Kavindi',
    'Malsha',
    'Tharushi',
    'Piumi',
  ];
  const LAST = [
    'Bandara',
    'Perera',
    'Fernando',
    'Silva',
    'Jayawardena',
    'Gunawardena',
    'Rajapaksha',
    'Wijesinghe',
    'Herath',
    'Dissanayake',
    'Ekanayake',
    'Senanayake',
  ];
  const STREETS = [
    'Galle Rd',
    'Duplication Rd',
    'High Level Rd',
    'Stanley Thilakaratne Mw',
    'Havelock Rd',
    'Baseline Rd',
  ];
  const RELATIONS = ['Mother', 'Father', 'Spouse', 'Brother', 'Sister', 'Friend'];
  const CONDITIONS: [string, Severity, string | null][] = [
    ['Asthma', 'MEDIUM', 'Carries an inhaler'],
    ['Knee injury (ACL repair)', 'HIGH', 'No deep squats or jumping until cleared by physio'],
    ['High blood pressure', 'MEDIUM', null],
    ['Lower back pain', 'LOW', 'Avoid heavy deadlifts'],
    ['Type 1 diabetes', 'HIGH', 'Keep glucose tablets at reception'],
  ];

  const ATLAS_COUNT = 36;
  const INACTIVE = new Set([5, 17, 29]);
  const ARCHIVED = new Set([9, 23]);
  /** Fixed seed clock so tests are deterministic. */
  const SEED_NOW = Date.parse('2026-10-15T04:30:00Z');
  const daysAgo = (days: number) => new Date(SEED_NOW - days * 86_400_000).toISOString();

  function seedMember(i: number, tenantId: UUID, number: number, branchId: UUID): StoredMember {
    const female = i % 2 === 1;
    const firstName = pick(female ? FIRST_F : FIRST_M, i * 5 + 3);
    const lastName = pick(LAST, i * 7 + 1);
    const birthYear = 1968 + ((i * 7) % 38);
    const createdAt = daysAgo(10 + i * 19);
    const joinedOn = createdAt.slice(0, 10);
    const nic = i % 6 === 4;
    const passport = i % 13 === 7;
    const status: MemberStatus = ARCHIVED.has(i)
      ? 'ARCHIVED'
      : INACTIVE.has(i)
        ? 'INACTIVE'
        : 'ACTIVE';
    const city =
      branchId === ATLAS_NUGEGODA_BRANCH_ID
        ? 'Nugegoda'
        : branchId === PULSE_KANDY_BRANCH_ID
          ? 'Kandy'
          : 'Colombo 05';

    const healthWarnings: HealthWarning[] = [];
    if (i % 5 === 1 || i % 11 === 4) {
      const [condition, severity, notes] = pick(CONDITIONS, i);
      healthWarnings.push({
        id: `44444444-0000-0000-${pad(tenantId === ATLAS_TENANT_ID ? 1 : 2, 4)}-${pad(i, 12)}`,
        condition,
        severity,
        notes,
        active: true,
        createdAt,
        updatedAt: createdAt,
      });
    }
    if (i % 8 === 2) {
      healthWarnings.push({
        id: `44444444-0000-0001-${pad(tenantId === ATLAS_TENANT_ID ? 1 : 2, 4)}-${pad(i, 12)}`,
        condition: 'Sprained ankle',
        severity: 'LOW',
        notes: 'Recovered',
        active: false,
        createdAt,
        updatedAt: daysAgo(5 + i),
      });
    }

    const emergencyContacts: EmergencyContact[] = [
      {
        id: `55555555-0000-0000-${pad(tenantId === ATLAS_TENANT_ID ? 1 : 2, 4)}-${pad(i, 12)}`,
        name: `${pick(female ? FIRST_M : FIRST_F, i + 2)} ${lastName}`,
        relationship: pick(RELATIONS, i),
        phone: `+9471${pad(2_000_000 + i * 7919, 7)}`,
        alternatePhone: i % 4 === 0 ? `+9411${pad(2_500_000 + i, 7)}` : null,
      },
    ];

    return {
      tenantId,
      id:
        i === 0 && tenantId === ATLAS_TENANT_ID
          ? '22222222-0000-0000-0000-000000000001' // the auth mocks' MEMBER account
          : `33333333-0000-0000-${pad(tenantId === ATLAS_TENANT_ID ? 1 : 2, 4)}-${pad(i, 12)}`,
      memberNumber: `MEM-${pad(number, 6)}`,
      firstName,
      lastName,
      preferredName: i % 9 === 6 ? firstName.slice(0, 4) : null,
      gender: female ? 'FEMALE' : 'MALE',
      dateOfBirth: `${birthYear}-${pad((i % 12) + 1, 2)}-${pad(((i * 3) % 27) + 1, 2)}`,
      phone: `+9477${pad(1_000_000 + i * 104_729, 7).slice(-7)}`,
      email:
        i === 0 && tenantId === ATLAS_TENANT_ID
          ? 'member@atlasfitness.lk'
          : i % 6 === 5
            ? null
            : `${firstName}.${lastName}${i}@example.lk`.toLowerCase(),
      photoUrl: null,
      status,
      homeBranchId: branchId,
      assignedTrainerId: tenantId === ATLAS_TENANT_ID && i % 4 === 0 ? KASUN_ID : null,
      joinedOn,
      address: { line1: `${12 + i * 3} ${pick(STREETS, i)}`, line2: null, city, postalCode: null },
      idType: passport ? 'PASSPORT' : 'NIC',
      idNumber: passport
        ? `N${pad(4_100_000 + i * 31, 7)}`
        : nic
          ? `${pad(birthYear % 100, 2)}${pad(((i * 37) % 365) + 1, 3)}${pad(1000 + i, 4)}V`
          : `${birthYear}${pad(((i * 37) % 365) + 1, 3)}${pad(1000 + i, 4)}${i % 10}`,
      qrToken: `qr-${tenantId === ATLAS_TENANT_ID ? 'atlas' : 'pulse'}-${pad(i, 4)}-seed`,
      portalAccess: i === 0 ? 'ACTIVE' : i % 3 === 0 ? 'INVITED' : 'NONE',
      emergencyContacts,
      healthWarnings,
      archivedAt: status === 'ARCHIVED' ? daysAgo(3 + i) : null,
      archiveReason: status === 'ARCHIVED' ? 'Moved abroad' : null,
      erasedAt: null,
      createdAt,
      updatedAt: createdAt,
    };
  }

  function seedMembers(): StoredMember[] {
    const atlas = Array.from({ length: ATLAS_COUNT }, (_, i) =>
      seedMember(
        i,
        ATLAS_TENANT_ID,
        ATLAS_COUNT - i, // newest member has the highest number
        i % 3 === 2 ? ATLAS_NUGEGODA_BRANCH_ID : ATLAS_COLOMBO_BRANCH_ID,
      ),
    );
    const pulse = Array.from({ length: 4 }, (_, i) =>
      seedMember(i + 40, PULSE_TENANT_ID, 4 - i, PULSE_KANDY_BRANCH_ID),
    );
    return [...atlas, ...pulse];
  }

  function seedNotes(members: StoredMember[]): StoredNote[] {
    const first = members[0];
    const second = members[1];
    if (!first || !second) return [];
    const owner = { authorId: roleId('OWNER'), authorName: STAFF.OWNER.fullName };
    const reception = { authorId: roleId('RECEPTIONIST'), authorName: STAFF.RECEPTIONIST.fullName };
    return [
      {
        id: '66666666-0000-0000-0000-000000000001',
        memberId: first.id,
        body: 'Prefers morning sessions. Corporate rate agreed with HR.',
        pinned: true,
        ...owner,
        createdAt: daysAgo(30),
        updatedAt: daysAgo(30),
      },
      {
        id: '66666666-0000-0000-0000-000000000002',
        memberId: first.id,
        body: 'Asked about the yoga timetable for December.',
        pinned: false,
        ...reception,
        createdAt: daysAgo(4),
        updatedAt: daysAgo(4),
      },
      {
        id: '66666666-0000-0000-0000-000000000003',
        memberId: second.id,
        body: 'Locker 14 key handed over.',
        pinned: false,
        ...reception,
        createdAt: daysAgo(12),
        updatedAt: daysAgo(12),
      },
    ];
  }

  /** 1×1 transparent PNG. */
  const PIXEL_PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  function seedDocuments(members: StoredMember[]): StoredDocument[] {
    const first = members[0];
    if (!first) return [];
    return [
      {
        id: '77777777-0000-0000-0000-000000000001',
        memberId: first.id,
        fileName: 'nic-front.png',
        contentType: 'image/png',
        sizeBytes: 68,
        category: 'ID_COPY',
        description: 'NIC, front side',
        url: PIXEL_PNG,
        uploadedById: roleId('RECEPTIONIST'),
        uploadedByName: STAFF.RECEPTIONIST.fullName,
        uploadedAt: daysAgo(60),
      },
    ];
  }

  // Browser only: tests reset the data after each test and must not share it.
  const storage =
    import.meta.env.MODE !== 'test' && typeof window !== 'undefined' ? window.sessionStorage : null;
  const stored = storage
    ? readSnapshot<StoredMember, StoredNote, StoredDocument>(storage, MOCK_MEMBERS_STORAGE_KEY)
    : null;

  let members = stored?.members ?? seedMembers();
  let notes = stored?.notes ?? seedNotes(members);
  let documents = stored?.documents ?? seedDocuments(members);

  // Saved when the page goes away (reload, typed URL, Vite full reload), which
  // covers every write without hooking each handler.
  if (storage) {
    window.addEventListener('pagehide', () =>
      writeSnapshot(storage, MOCK_MEMBERS_STORAGE_KEY, { members, notes, documents }),
    );
  }

  onMockDbReset(() => {
    members = seedMembers();
    notes = seedNotes(members);
    documents = seedDocuments(members);
    storage?.removeItem(MOCK_MEMBERS_STORAGE_KEY);
  });

  // -------------------------------------------------------------------------
  // Views
  // -------------------------------------------------------------------------

  const branchName = (id: UUID) => db.branches.find((b) => b.id === id)?.name ?? 'Unknown branch';

  function view(m: StoredMember): Member {
    const { tenantId: _tenantId, ...rest } = m;
    const active = m.healthWarnings.filter((w) => w.active);
    const highest = active.reduce<Severity | null>(
      (top, w) => (!top || SEVERITY_RANK[w.severity] > SEVERITY_RANK[top] ? w.severity : top),
      null,
    );
    return {
      ...rest,
      healthWarnings: [...m.healthWarnings].sort((a, b) => Number(b.active) - Number(a.active)),
      homeBranchName: branchName(m.homeBranchId),
      assignedTrainerName: TRAINERS.find((t) => t.id === m.assignedTrainerId)?.fullName ?? null,
      activeHealthWarningCount: active.length,
      highestActiveSeverity: highest,
    };
  }

  function summary(m: StoredMember): MemberSummary {
    const full = view(m);
    return {
      id: full.id,
      memberNumber: full.memberNumber,
      firstName: full.firstName,
      lastName: full.lastName,
      preferredName: full.preferredName,
      phone: full.phone,
      email: full.email,
      photoUrl: full.photoUrl,
      status: full.status,
      homeBranchId: full.homeBranchId,
      homeBranchName: full.homeBranchName,
      assignedTrainerId: full.assignedTrainerId,
      assignedTrainerName: full.assignedTrainerName,
      joinedOn: full.joinedOn,
      activeHealthWarningCount: full.activeHealthWarningCount,
      highestActiveSeverity: full.highestActiveSeverity,
    };
  }

  // -------------------------------------------------------------------------
  // Access checks
  // -------------------------------------------------------------------------

  const mine = () => members.filter((m) => m.tenantId === currentTenantId());
  const canActIn = (caller: Caller, branchId: UUID) =>
    caller.branchIds.length === 0 || caller.branchIds.includes(branchId);

  /** The caller, or the 401/403 to return. `manage` = OWNER/RECEPTIONIST only. */
  function authorize(request: Request, manage = false): Caller | Response {
    const caller = callerFromRequest(request);
    if (caller === 'unauthenticated') return unauthenticated();
    if (caller === 'forbidden') return forbidden('Your role has no access to members');
    if (manage && caller.role === 'TRAINER') return forbidden('Trainers have read-only access');
    return caller;
  }

  /** X-Branch-Id, checked against the tenant and the caller. */
  function currentBranch(request: Request, caller: Caller): UUID | Response {
    const id = request.headers.get('X-Branch-Id');
    if (!id) {
      return problem({ status: 400, code: 'BRANCH_REQUIRED', message: 'Select a branch first' });
    }
    const inTenant = branchesOf(currentTenantId()).some((b) => b.id === id);
    if (!inTenant || !canActIn(caller, id)) return forbidden('You cannot act in this branch');
    return id;
  }

  /** The member if the caller may see it, otherwise the 404/403 to return. */
  function loadMember(caller: Caller, id: string | readonly string[] | undefined) {
    const member = mine().find((m) => m.id === id);
    if (!member) return memberNotFound();
    if (!canActIn(caller, member.homeBranchId)) return forbidden();
    if (caller.role === 'TRAINER' && member.assignedTrainerId !== caller.id) return forbidden();
    return member;
  }

  /** loadMember + a writable (not archived or erased) check. */
  function loadWritable(caller: Caller, id: string | readonly string[] | undefined) {
    const member = loadMember(caller, id);
    if (member instanceof Response) return member;
    if (member.status === 'ERASED') return erasedProblem();
    if (member.status === 'ARCHIVED') {
      return unprocessable('MEMBER_ARCHIVED', 'Restore this member before changing them');
    }
    return member;
  }

  // -------------------------------------------------------------------------
  // Validation (docs/api/members.md "Field rules")
  // -------------------------------------------------------------------------

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const optionalText = (value: unknown) => text(value) || null;
  const isDate = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function requireText(errors: FieldError[], field: string, value: unknown, max: number) {
    const v = text(value);
    if (!v) errors.push(fe(field, 'REQUIRED', 'Required'));
    else if (v.length > max) errors.push(fe(field, 'TOO_LONG', `At most ${max} characters`));
  }

  function validateDetails(body: Partial<UpdateMemberRequest>, today: string): FieldError[] {
    const errors: FieldError[] = [];
    requireText(errors, 'firstName', body.firstName, NAME_MAX);
    requireText(errors, 'lastName', body.lastName, NAME_MAX);
    if (text(body.preferredName).length > NAME_MAX) {
      errors.push(fe('preferredName', 'TOO_LONG', `At most ${NAME_MAX} characters`));
    }
    if (!body.gender || !GENDERS.includes(body.gender)) {
      errors.push(fe('gender', 'REQUIRED', 'Required'));
    }

    const dob = text(body.dateOfBirth);
    if (!isDate(dob)) errors.push(fe('dateOfBirth', 'REQUIRED', 'Required'));
    else if (dob > today) errors.push(fe('dateOfBirth', 'IN_FUTURE', 'Cannot be in the future'));
    else {
      const age = ageOn(dob, today);
      if (age < MIN_AGE || age > MAX_AGE) {
        errors.push(fe('dateOfBirth', 'OUT_OF_RANGE', `Age must be ${MIN_AGE}–${MAX_AGE}`));
      }
    }

    const phone = text(body.phone);
    if (!phone) errors.push(fe('phone', 'REQUIRED', 'Required'));
    else if (!isE164(phone)) errors.push(fe('phone', 'INVALID_PHONE', 'Invalid phone number'));

    const email = text(body.email);
    if (email && !EMAIL.test(email)) errors.push(fe('email', 'INVALID_EMAIL', 'Invalid email'));

    requireText(errors, 'address.line1', body.address?.line1, ADDRESS_MAX);
    requireText(errors, 'address.city', body.address?.city, ADDRESS_MAX);

    if (!body.idType || !ID_TYPES.includes(body.idType)) {
      errors.push(fe('idType', 'REQUIRED', 'Required'));
    } else if (!text(body.idNumber)) {
      errors.push(fe('idNumber', 'REQUIRED', 'Required'));
    } else if (!isValidIdNumber(body.idType, text(body.idNumber))) {
      errors.push(fe('idNumber', ID_ERROR_CODE[body.idType], 'Invalid ID number'));
    }

    const joinedOn = text(body.joinedOn);
    if (joinedOn && joinedOn > today) {
      errors.push(fe('joinedOn', 'IN_FUTURE', 'Cannot be in the future'));
    }
    return errors;
  }

  function validateContacts(list: unknown, prefix = 'emergencyContacts'): FieldError[] {
    if (!Array.isArray(list) || list.length === 0) {
      return [fe(prefix, 'MIN_ONE', 'Add at least one emergency contact')];
    }
    if (list.length > MAX_EMERGENCY_CONTACTS) {
      return [fe(prefix, 'TOO_MANY', `At most ${MAX_EMERGENCY_CONTACTS} contacts`)];
    }
    const errors: FieldError[] = [];
    (list as Partial<EmergencyContactInput>[]).forEach((c, i) => {
      const at = `${prefix}[${i}]`;
      requireText(errors, `${at}.name`, c.name, NAME_MAX);
      requireText(errors, `${at}.relationship`, c.relationship, NAME_MAX);
      const phone = text(c.phone);
      if (!phone) errors.push(fe(`${at}.phone`, 'REQUIRED', 'Required'));
      else if (!isE164(phone))
        errors.push(fe(`${at}.phone`, 'INVALID_PHONE', 'Invalid phone number'));
      const alt = text(c.alternatePhone);
      if (alt && !isE164(alt)) {
        errors.push(fe(`${at}.alternatePhone`, 'INVALID_PHONE', 'Invalid phone number'));
      }
    });
    return errors;
  }

  function validateWarnings(list: unknown, prefix = 'healthWarnings'): FieldError[] {
    if (!Array.isArray(list)) return [];
    const errors: FieldError[] = [];
    (list as Partial<HealthWarningInput>[]).forEach((w, i) => {
      const at = `${prefix}[${i}]`;
      requireText(errors, `${at}.condition`, w.condition, CONDITION_MAX);
      if (!w.severity || !SEVERITIES.includes(w.severity)) {
        errors.push(fe(`${at}.severity`, 'REQUIRED', 'Required'));
      }
      if (text(w.notes).length > HEALTH_NOTES_MAX) {
        errors.push(fe(`${at}.notes`, 'TOO_LONG', `At most ${HEALTH_NOTES_MAX} characters`));
      }
    });
    return errors;
  }

  // -------------------------------------------------------------------------
  // Builders
  // -------------------------------------------------------------------------

  const now = () => new Date().toISOString();

  function newQrToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function toContacts(list: EmergencyContactInput[], existing: EmergencyContact[] = []) {
    return list.map<EmergencyContact>((c) => ({
      id: c.id && existing.some((e) => e.id === c.id) ? c.id : crypto.randomUUID(),
      name: text(c.name),
      relationship: text(c.relationship),
      phone: text(c.phone),
      alternatePhone: optionalText(c.alternatePhone),
    }));
  }

  function toWarnings(list: HealthWarningInput[], existing: HealthWarning[] = []) {
    const at = now();
    return list.map<HealthWarning>((w) => {
      const before = w.id ? existing.find((e) => e.id === w.id) : undefined;
      return {
        id: before?.id ?? crypto.randomUUID(),
        condition: text(w.condition),
        severity: w.severity,
        notes: optionalText(w.notes),
        active: w.active !== false,
        createdAt: before?.createdAt ?? at,
        updatedAt: at,
      };
    });
  }

  function duplicateId(idType: string, idNumber: string, exceptId?: UUID) {
    const normalized = normalizeIdNumber(idNumber);
    const clash = mine().find(
      (m) =>
        m.id !== exceptId &&
        m.status !== 'ARCHIVED' &&
        m.idType === idType &&
        m.idNumber === normalized,
    );
    return clash
      ? problemWith(409, 'ID_NUMBER_ALREADY_EXISTS', 'Another member has this ID number', {
          existingMemberId: clash.id,
          existingMemberNumber: clash.memberNumber,
        })
      : null;
  }

  function emailTaken(email: string, exceptId?: UUID) {
    const lower = email.toLowerCase();
    return (
      STAFF_EMAILS.includes(lower) ||
      mine().some((m) => m.id !== exceptId && m.portalAccess !== 'NONE' && m.email === lower)
    );
  }

  const emailTakenProblem = () =>
    problemWith(409, 'EMAIL_ALREADY_EXISTS', 'A user with this email already exists', {});

  function nextMemberNumber(): string {
    const highest = mine().reduce(
      (max, m) => Math.max(max, Number(m.memberNumber.slice('MEM-'.length)) || 0),
      0,
    );
    return `MEM-${pad(highest + 1, 6)}`;
  }

  async function toDataUrl(file: File): Promise<string> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:${file.type};base64,${btoa(binary)}`;
  }

  async function readUpload(request: Request, types: string[], maxBytes: number) {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return { error: validationError([fe('file', 'REQUIRED', 'Choose a file')]) } as const;
    }
    if (!types.includes(file.type)) {
      return {
        error: problem({
          status: 400,
          code: 'UNSUPPORTED_FILE_TYPE',
          message: 'Unsupported file type',
        }),
      } as const;
    }
    if (file.size > maxBytes) {
      return {
        error: problem({ status: 413, code: 'FILE_TOO_LARGE', message: 'The file is too large' }),
      } as const;
    }
    return { file, form } as const;
  }

  // -------------------------------------------------------------------------
  // Search
  // -------------------------------------------------------------------------

  function matchesSearch(m: StoredMember, raw: string): boolean {
    const q = raw.trim().toLowerCase();
    if (q.length < 2) return true;
    const words = [m.firstName, m.lastName, m.preferredName ?? '', m.email ?? '', m.idNumber ?? '']
      .join(' ')
      .toLowerCase();
    if (words.includes(q) || `${m.firstName} ${m.lastName}`.toLowerCase().includes(q)) return true;
    if (m.memberNumber.toLowerCase().includes(q)) return true;

    // Member number without "MEM-", or a phone number in local or E.164 form.
    const digits = q.replace(/\D/g, '');
    if (digits.length < 2 || !/^(mem-?)?[\d\s+()-]+$/.test(q)) return false;
    const phone = m.phone ?? '';
    const localPhone = phone.startsWith('+94') ? `0${phone.slice(3)}` : phone;
    return (
      m.memberNumber.slice('MEM-'.length).includes(digits) ||
      phone.includes(digits) ||
      localPhone.includes(digits)
    );
  }

  const SORTABLE = ['memberNumber', 'lastName', 'joinedOn', 'createdAt'] as const;
  type SortField = (typeof SORTABLE)[number];

  function sortMembers(items: StoredMember[], sort: string | null): StoredMember[] {
    const [rawField, rawDir] = (sort ?? 'createdAt,desc').split(',');
    const field: SortField = (SORTABLE as readonly string[]).includes(rawField ?? '')
      ? (rawField as SortField)
      : 'createdAt';
    const dir = rawDir === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => a[field].localeCompare(b[field]) * dir);
  }

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  type IdParams = { id: string };
  type NoteParams = { id: string; noteId: string };
  type DocParams = { id: string; docId: string };

  const memberHandlers: HttpHandler[] = [
    http.get(apiUrl('/members'), ({ request }) => {
      const caller = authorize(request);
      if (caller instanceof Response) return caller;
      const branch = currentBranch(request, caller);
      if (branch instanceof Response) return branch;

      const params = new URL(request.url).searchParams;
      const branchParam = params.get('branchId');
      let inBranch = (m: StoredMember) => m.homeBranchId === branch;
      if (branchParam) {
        if (caller.role !== 'OWNER') return forbidden('Only the owner can filter across branches');
        if (branchParam === 'ALL') inBranch = () => true;
        else if (branchesOf(currentTenantId()).some((b) => b.id === branchParam)) {
          inBranch = (m) => m.homeBranchId === branchParam;
        } else {
          return problem({ status: 400, code: 'BRANCH_NOT_IN_TENANT', message: 'Unknown branch' });
        }
      }

      const statuses = params
        .getAll('status')
        .filter((s): s is MemberStatus => (MEMBER_STATUSES as readonly string[]).includes(s));
      const wanted: MemberStatus[] = statuses.length ? statuses : ['ACTIVE', 'INACTIVE'];
      const search = params.get('search') ?? '';
      const trainerId = params.get('trainerId');
      const gender = params.get('gender');
      const hasWarnings = params.get('hasHealthWarnings');
      const joinedFrom = params.get('joinedFrom');
      const joinedTo = params.get('joinedTo');

      const rows = mine().filter(
        (m) =>
          inBranch(m) &&
          (caller.role !== 'TRAINER' || m.assignedTrainerId === caller.id) &&
          wanted.includes(m.status) &&
          matchesSearch(m, search) &&
          (!trainerId ||
            (trainerId === 'none'
              ? m.assignedTrainerId === null
              : m.assignedTrainerId === trainerId)) &&
          (!gender || m.gender === gender) &&
          (hasWarnings !== 'true' || m.healthWarnings.some((w) => w.active)) &&
          (!joinedFrom || m.joinedOn >= joinedFrom) &&
          (!joinedTo || m.joinedOn <= joinedTo),
      );
      return HttpResponse.json(
        paginate(sortMembers(rows, params.get('sort')).map(summary), request),
      );
    }),

    http.post(apiUrl('/members'), async ({ request }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const branch = currentBranch(request, caller);
      if (branch instanceof Response) return branch;

      const body = (await request.json()) as Partial<RegisterMemberRequest>;
      const today = todayInColombo();
      const errors = [
        ...validateDetails(body, today),
        ...validateContacts(body.emergencyContacts),
        ...validateWarnings(body.healthWarnings),
      ];
      if (body.createPortalAccess && !text(body.email)) {
        errors.push(fe('email', 'REQUIRED', 'Email is needed for portal access'));
      }
      const homeBranchId = body.homeBranchId ?? branch;
      if (!branchesOf(currentTenantId()).some((b) => b.id === homeBranchId)) {
        return problem({
          status: 400,
          code: 'BRANCH_NOT_IN_TENANT',
          message: 'Unknown branch',
          fieldErrors: [fe('homeBranchId', 'BRANCH_NOT_IN_TENANT', 'Unknown branch')],
        });
      }
      if (errors.length) return validationError(errors);
      if (!canActIn(caller, homeBranchId)) return forbidden('You cannot act in this branch');

      const valid = body as RegisterMemberRequest;
      const dup = duplicateId(valid.idType, valid.idNumber);
      if (dup) return dup;
      const email = text(valid.email).toLowerCase() || null;
      if (valid.createPortalAccess && email && emailTaken(email)) return emailTakenProblem();

      const at = now();
      const member: StoredMember = {
        tenantId: currentTenantId(),
        id: crypto.randomUUID(),
        memberNumber: nextMemberNumber(),
        firstName: text(valid.firstName),
        lastName: text(valid.lastName),
        preferredName: optionalText(valid.preferredName),
        gender: valid.gender,
        dateOfBirth: valid.dateOfBirth,
        phone: text(valid.phone),
        email,
        photoUrl: null,
        status: 'ACTIVE',
        homeBranchId,
        assignedTrainerId: null,
        joinedOn: text(valid.joinedOn) || today,
        address: {
          line1: text(valid.address.line1),
          line2: optionalText(valid.address.line2),
          city: text(valid.address.city),
          postalCode: optionalText(valid.address.postalCode),
        },
        idType: valid.idType,
        idNumber: normalizeIdNumber(valid.idNumber),
        qrToken: newQrToken(),
        portalAccess: valid.createPortalAccess ? 'INVITED' : 'NONE',
        emergencyContacts: toContacts(valid.emergencyContacts),
        healthWarnings: toWarnings(valid.healthWarnings ?? []),
        archivedAt: null,
        archiveReason: null,
        erasedAt: null,
        createdAt: at,
        updatedAt: at,
      };
      members = [member, ...members];
      return HttpResponse.json(view(member), {
        status: 201,
        headers: { Location: `/api/v1/members/${member.id}` },
      });
    }),

    http.get<IdParams>(apiUrl('/members/:id'), ({ request, params }) => {
      const caller = authorize(request);
      if (caller instanceof Response) return caller;
      const member = loadMember(caller, params.id);
      return member instanceof Response ? member : HttpResponse.json(view(member));
    }),

    http.put<IdParams>(apiUrl('/members/:id'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;

      const body = (await request.json()) as Partial<UpdateMemberRequest>;
      const errors = validateDetails(body, todayInColombo());
      if (body.status !== 'ACTIVE' && body.status !== 'INACTIVE') {
        errors.push(fe('status', 'INVALID_STATUS', 'Use archive to archive a member'));
      }
      const homeBranchId = body.homeBranchId ?? member.homeBranchId;
      if (!branchesOf(currentTenantId()).some((b) => b.id === homeBranchId)) {
        errors.push(fe('homeBranchId', 'BRANCH_NOT_IN_TENANT', 'Unknown branch'));
      }
      if (errors.length) return validationError(errors);
      if (!canActIn(caller, homeBranchId)) return forbidden('You cannot act in this branch');

      const valid = body as UpdateMemberRequest;
      const dup = duplicateId(valid.idType, valid.idNumber, member.id);
      if (dup) return dup;
      const email = text(valid.email).toLowerCase() || null;
      if (!email && member.portalAccess !== 'NONE') {
        return unprocessable(
          'EMAIL_REQUIRED_FOR_PORTAL',
          'This member has portal access, so an email is required',
        );
      }
      if (email && member.portalAccess !== 'NONE' && emailTaken(email, member.id)) {
        return emailTakenProblem();
      }

      Object.assign(member, {
        firstName: text(valid.firstName),
        lastName: text(valid.lastName),
        preferredName: optionalText(valid.preferredName),
        gender: valid.gender,
        dateOfBirth: valid.dateOfBirth,
        phone: text(valid.phone),
        email,
        address: {
          line1: text(valid.address.line1),
          line2: optionalText(valid.address.line2),
          city: text(valid.address.city),
          postalCode: optionalText(valid.address.postalCode),
        },
        idType: valid.idType,
        idNumber: normalizeIdNumber(valid.idNumber),
        homeBranchId,
        joinedOn: text(valid.joinedOn) || member.joinedOn,
        status: valid.status,
        updatedAt: now(),
      } satisfies Partial<StoredMember>);
      return HttpResponse.json(view(member));
    }),

    http.put<IdParams>(apiUrl('/members/:id/emergency-contacts'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const body = (await request.json()) as EmergencyContactInput[];
      const errors = validateContacts(body, 'emergencyContacts');
      if (errors.length) return validationError(errors);
      member.emergencyContacts = toContacts(body, member.emergencyContacts);
      member.updatedAt = now();
      return HttpResponse.json(member.emergencyContacts);
    }),

    http.put<IdParams>(apiUrl('/members/:id/health-warnings'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const body = (await request.json()) as HealthWarningInput[];
      const errors = Array.isArray(body)
        ? validateWarnings(body, 'healthWarnings')
        : [fe('healthWarnings', 'REQUIRED', 'Send a list')];
      if (errors.length) return validationError(errors);
      member.healthWarnings = toWarnings(body, member.healthWarnings);
      member.updatedAt = now();
      return HttpResponse.json(view(member).healthWarnings);
    }),

    http.post<IdParams>(apiUrl('/members/:id/archive'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadMember(caller, params.id);
      if (member instanceof Response) return member;
      if (member.status === 'ERASED') return erasedProblem();
      if (member.status === 'ARCHIVED') {
        return unprocessable('MEMBER_ALREADY_ARCHIVED', 'This member is already archived');
      }
      const body = (await request.json().catch(() => ({}))) as { reason?: string | null };
      const reason = optionalText(body.reason);
      if (reason && reason.length > 500) {
        return validationError([fe('reason', 'TOO_LONG', 'At most 500 characters')]);
      }
      const at = now();
      Object.assign(member, {
        status: 'ARCHIVED',
        archivedAt: at,
        archiveReason: reason,
        updatedAt: at,
      } satisfies Partial<StoredMember>);
      return HttpResponse.json(view(member));
    }),

    http.post<IdParams>(apiUrl('/members/:id/restore'), ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadMember(caller, params.id);
      if (member instanceof Response) return member;
      if (member.status === 'ERASED') return erasedProblem();
      if (member.status !== 'ARCHIVED') {
        return unprocessable('MEMBER_NOT_ARCHIVED', 'This member is not archived');
      }
      const dup = duplicateId(member.idType ?? '', member.idNumber ?? '', member.id);
      if (dup) return dup;
      Object.assign(member, {
        status: 'ACTIVE',
        archivedAt: null,
        archiveReason: null,
        updatedAt: now(),
      } satisfies Partial<StoredMember>);
      return HttpResponse.json(view(member));
    }),

    http.post<IdParams>(apiUrl('/members/:id/erase'), ({ request, params }) => {
      const caller = authorize(request);
      if (caller instanceof Response) return caller;
      if (caller.role !== 'OWNER') return forbidden('Only the owner can erase personal data');
      const member = loadMember(caller, params.id);
      if (member instanceof Response) return member;
      if (member.status === 'ERASED') return erasedProblem();
      if (member.status !== 'ARCHIVED') {
        return unprocessable(
          'MEMBER_NOT_ARCHIVED',
          'Archive the member before erasing their personal data',
        );
      }
      const at = now();
      Object.assign(member, {
        status: 'ERASED',
        erasedAt: at,
        firstName: 'Erased',
        lastName: 'member',
        preferredName: null,
        dateOfBirth: null,
        phone: null,
        email: null,
        address: null,
        idType: null,
        idNumber: null,
        photoUrl: null,
        archiveReason: null,
        assignedTrainerId: null,
        portalAccess: 'NONE',
        emergencyContacts: [],
        healthWarnings: [],
        qrToken: newQrToken(),
        updatedAt: at,
      } satisfies Partial<StoredMember>);
      notes = notes.filter((n) => n.memberId !== member.id);
      documents = documents.filter((d) => d.memberId !== member.id);
      return HttpResponse.json(view(member));
    }),

    http.put<IdParams>(apiUrl('/members/:id/photo'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const upload = await readUpload(request, PHOTO_TYPES, PHOTO_MAX_BYTES);
      if ('error' in upload) return upload.error;
      member.photoUrl = await toDataUrl(upload.file);
      member.updatedAt = now();
      return HttpResponse.json({ photoUrl: member.photoUrl });
    }),

    http.delete<IdParams>(apiUrl('/members/:id/photo'), ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      member.photoUrl = null;
      member.updatedAt = now();
      return new HttpResponse(null, { status: 204 });
    }),

    http.put<IdParams>(apiUrl('/members/:id/trainer'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const { trainerId } = (await request.json()) as { trainerId: UUID | null };
      if (trainerId !== null) {
        const trainer = TRAINERS.find(
          (t) => t.id === trainerId && t.tenantId === currentTenantId(),
        );
        if (!trainer?.active || !trainer.branchIds.includes(member.homeBranchId)) {
          return problem({
            status: 422,
            code: 'TRAINER_NOT_ELIGIBLE',
            message: 'This trainer cannot take members from this branch',
            fieldErrors: [fe('trainerId', 'TRAINER_NOT_ELIGIBLE', 'Not eligible')],
          });
        }
      }
      member.assignedTrainerId = trainerId;
      member.updatedAt = now();
      return HttpResponse.json(view(member));
    }),

    http.post<IdParams>(apiUrl('/members/:id/qr-token'), ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      member.qrToken = newQrToken();
      member.updatedAt = now();
      return HttpResponse.json({ qrToken: member.qrToken });
    }),
  ];

  // Notes and documents are OWNER/RECEPTIONIST only (authorize(…, true)).
  const noteHandlers: HttpHandler[] = [
    http.get<IdParams>(apiUrl('/members/:id/notes'), ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadMember(caller, params.id);
      if (member instanceof Response) return member;
      const rows = notes
        .filter((n) => n.memberId === member.id)
        .sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt),
        )
        .map(({ memberId: _memberId, ...note }) => note);
      return HttpResponse.json(paginate(rows, request));
    }),

    http.post<IdParams>(apiUrl('/members/:id/notes'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const body = (await request.json()) as { body?: string; pinned?: boolean };
      const errors: FieldError[] = [];
      requireText(errors, 'body', body.body, NOTE_MAX);
      if (errors.length) return validationError(errors);
      const pinnedCount = notes.filter((n) => n.memberId === member.id && n.pinned).length;
      if (body.pinned && pinnedCount >= PIN_LIMIT) {
        return unprocessable('PIN_LIMIT_REACHED', `At most ${PIN_LIMIT} notes can be pinned`);
      }
      const at = now();
      const note: StoredNote = {
        id: crypto.randomUUID(),
        memberId: member.id,
        body: text(body.body),
        pinned: body.pinned === true,
        authorId: caller.id,
        authorName: caller.fullName,
        createdAt: at,
        updatedAt: at,
      };
      notes = [note, ...notes];
      const { memberId: _memberId, ...created } = note;
      return HttpResponse.json(created, { status: 201 });
    }),

    http.patch<NoteParams>(apiUrl('/members/:id/notes/:noteId'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const note = notes.find((n) => n.memberId === member.id && n.id === params.noteId);
      if (!note) return notFound('NOTE_NOT_FOUND', 'Note not found');
      const body = (await request.json()) as { body?: string; pinned?: boolean };
      if (body.body !== undefined) {
        const errors: FieldError[] = [];
        requireText(errors, 'body', body.body, NOTE_MAX);
        if (errors.length) return validationError(errors);
      }
      const pinnedCount = notes.filter((n) => n.memberId === member.id && n.pinned).length;
      if (body.pinned === true && !note.pinned && pinnedCount >= PIN_LIMIT) {
        return unprocessable('PIN_LIMIT_REACHED', `At most ${PIN_LIMIT} notes can be pinned`);
      }
      if (body.body !== undefined) note.body = text(body.body);
      if (body.pinned !== undefined) note.pinned = body.pinned;
      note.updatedAt = now();
      const { memberId: _memberId, ...updated } = note;
      return HttpResponse.json(updated);
    }),

    http.delete<NoteParams>(apiUrl('/members/:id/notes/:noteId'), ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const before = notes.length;
      notes = notes.filter((n) => !(n.memberId === member.id && n.id === params.noteId));
      return notes.length === before
        ? notFound('NOTE_NOT_FOUND', 'Note not found')
        : new HttpResponse(null, { status: 204 });
    }),
  ];

  const documentHandlers: HttpHandler[] = [
    http.get<IdParams>(apiUrl('/members/:id/documents'), ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadMember(caller, params.id);
      if (member instanceof Response) return member;
      return HttpResponse.json(
        documents
          .filter((d) => d.memberId === member.id)
          .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
          .map(({ memberId: _memberId, ...doc }) => doc),
      );
    }),

    http.post<IdParams>(apiUrl('/members/:id/documents'), async ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      if (documents.filter((d) => d.memberId === member.id).length >= DOCUMENT_LIMIT) {
        return unprocessable(
          'DOCUMENT_LIMIT_REACHED',
          `At most ${DOCUMENT_LIMIT} documents per member`,
        );
      }
      const upload = await readUpload(request, DOCUMENT_TYPES, DOCUMENT_MAX_BYTES);
      if ('error' in upload) return upload.error;
      const category = upload.form.get('category');
      const description = optionalText(upload.form.get('description'));
      const errors: FieldError[] = [];
      if (!(DOCUMENT_CATEGORIES as readonly unknown[]).includes(category)) {
        errors.push(fe('category', 'REQUIRED', 'Choose a category'));
      }
      if (description && description.length > DOCUMENT_DESCRIPTION_MAX) {
        errors.push(
          fe('description', 'TOO_LONG', `At most ${DOCUMENT_DESCRIPTION_MAX} characters`),
        );
      }
      if (errors.length) return validationError(errors);
      const doc: StoredDocument = {
        id: crypto.randomUUID(),
        memberId: member.id,
        fileName: upload.file.name,
        contentType: upload.file.type,
        sizeBytes: upload.file.size,
        category: category as DocumentCategory,
        description,
        url: await toDataUrl(upload.file),
        uploadedById: caller.id,
        uploadedByName: caller.fullName,
        uploadedAt: now(),
      };
      documents = [doc, ...documents];
      const { memberId: _memberId, ...created } = doc;
      return HttpResponse.json(created, { status: 201 });
    }),

    http.delete<DocParams>(apiUrl('/members/:id/documents/:docId'), ({ request, params }) => {
      const caller = authorize(request, true);
      if (caller instanceof Response) return caller;
      const member = loadWritable(caller, params.id);
      if (member instanceof Response) return member;
      const before = documents.length;
      documents = documents.filter((d) => !(d.memberId === member.id && d.id === params.docId));
      return documents.length === before
        ? notFound('DOCUMENT_NOT_FOUND', 'Document not found')
        : new HttpResponse(null, { status: 204 });
    }),
  ];

  return [...memberHandlers, ...noteHandlers, ...documentHandlers];
}

export const handlers: HttpHandler[] = import.meta.env.DEV ? createMembersMocks() : [];
