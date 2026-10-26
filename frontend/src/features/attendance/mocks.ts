/**
 * MSW handlers for the attendance module (docs/api/attendance.md), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts: they run in tests and,
 * with VITE_USE_MOCKS=true, in the browser.
 *
 * Demo members (Atlas Fitness, QR token = what you type into the scanner box):
 *   QR-MEM-0101 Nadeesha Perera     OK, with health warnings
 *   QR-MEM-0102 Ruwan Bandara       OK
 *   QR-MEM-0103 Kamal Silva         NO_MEMBERSHIP
 *   QR-MEM-0104 Ishani Fernando     NOT_STARTED
 *   QR-MEM-0105 Sunil Rajapaksa     EXPIRED
 *   QR-MEM-0106 Dilani Jayawardena  FROZEN
 *   QR-MEM-0107 Pradeep Kumara      CANCELLED
 *   QR-MEM-0108 Tharindu Wijesinghe BRANCH_NOT_ALLOWED (valid at Nugegoda only)
 *   QR-MEM-0109 Malsha Gunawardena  OUTSIDE_ALLOWED_TIME (off-peak 10:00–16:00)
 *   QR-MEM-0110 Chathura Dissanayake MEMBER_ARCHIVED
 *   QR-MEM-0111 Anjali Ratnayake    already checked in at Colombo → 409 ALREADY_CHECKED_IN
 *   QR-MEM-0201 Kasun Herath        Pulse Studio member → 404 MEMBER_NOT_FOUND for Atlas
 *   anything else                   → 404 MEMBER_NOT_FOUND
 * Decisions are fixture-driven (not clock-dependent) so tests are stable;
 * dates are relative to today in Asia/Colombo. History: ~45 days of visits at
 * Colombo and Nugegoda. Role checks are left to the route guards.
 * GET /me/attendance returns the portal demo member's 5 own visits.
 */
import { http, HttpResponse, type HttpHandler } from 'msw';

import type { UUID } from '@/lib/api/types';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  apiUrl,
  branchFromRequest,
  currentTenantId,
  db,
  notFound,
  onMockDbReset,
  paginate,
  problem,
  validationError,
  type MockBranch,
} from '@/mocks/db';

import {
  addDays,
  colomboDate,
  colomboHour,
  colomboToday,
  formatTime,
  startOfColomboDay,
} from './dates';
import {
  ALREADY_CHECKED_IN,
  MEMBER_NOT_FOUND,
  type AccessReasonCode,
  type CheckInMethod,
  type CheckInResult,
  type DailySummary,
  type MemberSummary,
  type MembershipSnapshot,
  type Occupancy,
  type Visit,
} from './types';

export interface MockAttendanceMember {
  tenantId: UUID;
  qrToken: string;
  summary: MemberSummary;
  /** The decision MembershipValidationApi would give (BRANCH_NOT_ALLOWED is computed). */
  scenario: AccessReasonCode;
  membership: MembershipSnapshot | null;
  hasHealthWarnings: boolean;
}

interface StoredVisit extends Visit {
  tenantId: UUID;
}

/** GET /me/attendance row (docs/api/portal.md). */
interface MyVisit {
  id: UUID;
  checkInAt: string;
  checkOutAt: string | null;
  branchName: string;
}

const BRANCH_CAPACITY: Record<UUID, number> = {
  [ATLAS_COLOMBO_BRANCH_ID]: 120,
  [ATLAS_NUGEGODA_BRANCH_ID]: 60,
  [PULSE_KANDY_BRANCH_ID]: 40,
};

/** Fixed ids so tests and the member profile tab can refer to members. */
export const mockMemberId = (n: number) => `66666666-0000-0000-0000-${String(n).padStart(12, '0')}`;

/** Everything stateful lives in here and is only built on first use (see auth mocks). */
function createAttendanceMocks() {
  function snapshot(
    planName: string,
    startDate: string,
    endDate: string,
    extra: Partial<MembershipSnapshot> = {},
  ): MembershipSnapshot {
    const today = colomboToday();
    const daysLeft = Math.max(
      0,
      Math.round((Date.parse(endDate) - Date.parse(today)) / 86_400_000),
    );
    return {
      planName,
      startDate,
      endDate,
      daysLeft,
      frozenUntil: null,
      allowedBranchNames: [],
      allowedHours: null,
      ...extra,
    };
  }

  function member(
    n: number,
    fullName: string,
    scenario: AccessReasonCode,
    membership: MembershipSnapshot | null,
    extra: Partial<MockAttendanceMember> = {},
  ): MockAttendanceMember {
    return {
      tenantId: ATLAS_TENANT_ID,
      qrToken: `QR-MEM-${String(n).padStart(4, '0')}`,
      summary: {
        id: mockMemberId(n),
        memberNumber: `MEM-${String(n).padStart(6, '0')}`,
        fullName,
        phone: `+9477${String(1000000 + n * 137).padStart(7, '0')}`,
        photoUrl: null,
      },
      scenario,
      membership,
      hasHealthWarnings: false,
      ...extra,
    };
  }

  const REGULAR_NAMES = [
    'Hasini Weerasinghe',
    'Nuwan Pathirana',
    'Sachini Abeysekara',
    'Lakmal Senanayake',
    'Gayani Herath',
    'Roshan de Silva',
    'Imesha Karunaratne',
    'Dinesh Mendis',
    'Piumi Samarasinghe',
    'Asanka Jayasinghe',
    'Oshadi Ranasinghe',
    'Chamara Wickremasinghe',
  ];

  function seedMembers(): MockAttendanceMember[] {
    const today = colomboToday();
    const d = (days: number) => addDays(today, days);
    return [
      member(101, 'Nadeesha Perera', 'OK', snapshot('Gold Annual', d(-245), d(120)), {
        hasHealthWarnings: true,
      }),
      member(102, 'Ruwan Bandara', 'OK', snapshot('Monthly Standard', d(-18), d(12))),
      member(103, 'Kamal Silva', 'NO_MEMBERSHIP', null),
      member(104, 'Ishani Fernando', 'NOT_STARTED', snapshot('Quarterly', d(5), d(95))),
      member(105, 'Sunil Rajapaksa', 'EXPIRED', snapshot('Monthly Standard', d(-38), d(-8))),
      member(
        106,
        'Dilani Jayawardena',
        'FROZEN',
        snapshot('Gold Annual', d(-100), d(265), { frozenUntil: d(10) }),
      ),
      member(107, 'Pradeep Kumara', 'CANCELLED', snapshot('Monthly Standard', d(-20), d(10))),
      member(
        108,
        'Tharindu Wijesinghe',
        'OK',
        snapshot('Nugegoda Basic', d(-40), d(50), { allowedBranchNames: ['Nugegoda'] }),
      ),
      member(
        109,
        'Malsha Gunawardena',
        'OUTSIDE_ALLOWED_TIME',
        snapshot('Off-Peak Monthly', d(-10), d(20), {
          allowedHours: { from: '10:00', to: '16:00' },
        }),
      ),
      member(110, 'Chathura Dissanayake', 'MEMBER_ARCHIVED', null),
      member(111, 'Anjali Ratnayake', 'OK', snapshot('Gold Annual', d(-30), d(335))),
      ...REGULAR_NAMES.map((name, i) =>
        member(112 + i, name, 'OK', snapshot('Monthly Standard', d(-10 - i), d(20 + i))),
      ),
      {
        ...member(201, 'Kasun Herath', 'OK', snapshot('Studio Pass', d(-5), d(25))),
        tenantId: PULSE_TENANT_ID,
      },
    ];
  }

  const branchName = (id: UUID) => db.branches.find((b) => b.id === id)?.name ?? 'Unknown';

  /** ~45 days of visits, newest first. Today's visits all lie before "now". */
  function seedVisits(members: MockAttendanceMember[]): StoredVisit[] {
    const now = Date.now();
    const today = colomboToday();
    const atlas = members.filter(
      (m) =>
        m.tenantId === ATLAS_TENANT_ID &&
        m.scenario === 'OK' &&
        !m.membership?.allowedBranchNames.length &&
        m.summary.id !== mockMemberId(111),
    );
    const visits: StoredVisit[] = [];
    let seq = 0;

    function add(m: MockAttendanceMember, branchId: UUID, inAt: number, outAt: number | null) {
      visits.push({
        id: `77777777-0000-0000-0000-${String(seq++).padStart(12, '0')}`,
        tenantId: m.tenantId,
        member: m.summary,
        branchId,
        branchName: branchName(branchId),
        checkedInAt: new Date(inAt).toISOString(),
        checkedOutAt: outAt === null ? null : new Date(outAt).toISOString(),
        method: (seq % 4 === 0 ? 'MANUAL' : 'QR') satisfies CheckInMethod,
      });
    }

    // Today: a few people in the gym, a few already gone (Colombo).
    const dayStart = startOfColomboDay(today).getTime();
    const anjali = members.find((m) => m.summary.id === mockMemberId(111));
    if (anjali)
      add(anjali, ATLAS_COLOMBO_BRANCH_ID, Math.max(dayStart + 60_000, now - 40 * 60_000), null);
    // Only the "regulars" (MEM-000112+), so the named demo members can still check in.
    const regulars = atlas.filter((m) => m.summary.id >= mockMemberId(112));
    regulars.slice(0, 8).forEach((m, i) => {
      const inAt = now - (i * 35 + 15) * 60_000;
      if (inAt < dayStart) return;
      const out = i >= 3 ? Math.min(now - 60_000, inAt + 75 * 60_000) : null;
      add(m, i % 3 === 2 ? ATLAS_NUGEGODA_BRANCH_ID : ATLAS_COLOMBO_BRANCH_ID, inAt, out);
    });

    // Past days.
    for (let day = 1; day <= 45; day++) {
      const date = addDays(today, -day);
      const start = startOfColomboDay(date).getTime();
      const count = 5 + ((day * 7) % 6);
      for (let i = 0; i < count; i++) {
        const m = atlas[(day + i * 3) % atlas.length];
        if (!m) continue;
        // 05:30 to ~21:00 local time
        const inAt = start + (330 + ((i * 97 + day * 41) % 930)) * 60_000;
        add(
          m,
          i % 3 === 0 ? ATLAS_NUGEGODA_BRANCH_ID : ATLAS_COLOMBO_BRANCH_ID,
          inAt,
          inAt + (50 + ((i * 13) % 60)) * 60_000,
        );
      }
    }
    return visits.sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));
  }

  /** Denied attempts per `${branchId}|${date}`. */
  function seedDenied(): Map<string, number> {
    const today = colomboToday();
    const denied = new Map<string, number>();
    for (let day = 1; day <= 45; day++) {
      denied.set(`${ATLAS_COLOMBO_BRANCH_ID}|${addDays(today, -day)}`, day % 4);
      denied.set(`${ATLAS_NUGEGODA_BRANCH_ID}|${addDays(today, -day)}`, day % 3);
    }
    return denied;
  }

  let members = seedMembers();
  let visits = seedVisits(members);
  let denied = seedDenied();

  onMockDbReset(() => {
    members = seedMembers();
    visits = seedVisits(members);
    denied = seedDenied();
  });

  // -------------------------------------------------------------------------

  const tenantMembers = () => members.filter((m) => m.tenantId === currentTenantId());
  const tenantVisits = () => visits.filter((v) => v.tenantId === currentTenantId());

  const branchRequired = () =>
    problem({ status: 400, code: 'BRANCH_REQUIRED', message: 'Select a branch first' });

  function decide(m: MockAttendanceMember, branch: MockBranch): AccessReasonCode {
    const allowed = m.membership?.allowedBranchNames ?? [];
    if (m.scenario === 'OK' && allowed.length > 0 && !allowed.includes(branch.name)) {
      return 'BRANCH_NOT_ALLOWED';
    }
    return m.scenario;
  }

  const MESSAGES: Record<AccessReasonCode, string> = {
    OK: 'Access granted',
    NO_MEMBERSHIP: 'No active membership',
    NOT_STARTED: 'Membership has not started',
    EXPIRED: 'Membership expired',
    FROZEN: 'Membership is frozen',
    CANCELLED: 'Membership was cancelled',
    BRANCH_NOT_ALLOWED: 'Membership is not valid at this branch',
    OUTSIDE_ALLOWED_TIME: 'Outside the allowed hours of the plan',
    MEMBER_ARCHIVED: 'Member is archived',
  };

  function readFilters(request: Request) {
    const params = new URL(request.url).searchParams;
    return {
      from: params.get('from'),
      to: params.get('to'),
      search: params.get('search')?.trim().toLowerCase(),
      memberId: params.get('memberId'),
      method: params.get('method'),
      status: params.get('status'),
    };
  }

  function matches(m: MemberSummary, search: string) {
    return (
      m.fullName.toLowerCase().includes(search) ||
      m.memberNumber.toLowerCase().includes(search) ||
      (m.phone ?? '').includes(search)
    );
  }

  function filterVisits(request: Request, branch: MockBranch) {
    const f = readFilters(request);
    return tenantVisits().filter((v) => {
      const day = colomboDate(v.checkedInAt);
      return (
        v.branchId === branch.id &&
        (!f.from || day >= f.from) &&
        (!f.to || day <= f.to) &&
        (!f.search || matches(v.member, f.search)) &&
        (!f.memberId || v.member.id === f.memberId) &&
        (!f.method || v.method === f.method) &&
        (!f.status || (f.status === 'IN') === (v.checkedOutAt === null))
      );
    });
  }

  const toVisit = ({ tenantId: _tenantId, ...visit }: StoredVisit): Visit => visit;

  /**
   * The portal demo member's own 5 visits, newest first: one open today, the
   * rest closed over the last 10 days. Built per request so dates stay relative.
   */
  function myVisits(): MyVisit[] {
    const today = colomboToday();
    const now = Date.now();
    const past = [
      { day: 2, startMin: 6 * 60 + 30, length: 75, branchId: ATLAS_COLOMBO_BRANCH_ID },
      { day: 4, startMin: 18 * 60, length: 60, branchId: ATLAS_NUGEGODA_BRANCH_ID },
      { day: 7, startMin: 7 * 60 + 15, length: 90, branchId: ATLAS_COLOMBO_BRANCH_ID },
      { day: 9, startMin: 17 * 60 + 45, length: 45, branchId: ATLAS_COLOMBO_BRANCH_ID },
    ];
    const openStart = Math.max(startOfColomboDay(today).getTime() + 60_000, now - 40 * 60_000);
    return [
      {
        id: '77777777-2222-0000-0000-000000000001',
        checkInAt: new Date(openStart).toISOString(),
        checkOutAt: null,
        branchName: branchName(ATLAS_COLOMBO_BRANCH_ID),
      },
      ...past.map((v, i) => {
        const inAt = startOfColomboDay(addDays(today, -v.day)).getTime() + v.startMin * 60_000;
        return {
          id: `77777777-2222-0000-0000-${String(i + 2).padStart(12, '0')}`,
          checkInAt: new Date(inAt).toISOString(),
          checkOutAt: new Date(inAt + v.length * 60_000).toISOString(),
          branchName: branchName(v.branchId),
        };
      }),
    ];
  }

  const csvCell = (value: string) =>
    /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  const csvTime = (instant: string | null) =>
    instant ? `${colomboDate(instant)} ${formatTime(instant)}` : '';

  const handlers = [
    http.post(apiUrl('/attendance/check-in'), async ({ request }) => {
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();
      const body = (await request.json()) as { qrToken?: string; memberId?: string };
      const qrToken = body.qrToken?.trim();
      if (!qrToken === !body.memberId) {
        return validationError([
          { field: 'qrToken', message: 'Send exactly one of qrToken or memberId' },
        ]);
      }
      const m = tenantMembers().find((x) =>
        qrToken
          ? x.qrToken.toUpperCase() === qrToken.toUpperCase()
          : x.summary.id === body.memberId,
      );
      if (!m) return notFound(MEMBER_NOT_FOUND, 'No member matches this card');

      const open = tenantVisits().find(
        (v) => v.member.id === m.summary.id && v.branchId === branch.id && v.checkedOutAt === null,
      );
      if (open) {
        return HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Conflict',
            status: 409,
            code: ALREADY_CHECKED_IN,
            detail: 'Member is already checked in',
            visitId: open.id,
            checkedInAt: open.checkedInAt,
            member: open.member,
          },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }

      const reasonCode = decide(m, branch);
      const allowed = reasonCode === 'OK';
      const now = new Date().toISOString();
      let visitId: UUID | null = null;
      if (allowed) {
        visitId = `77777777-1111-0000-0000-${String(visits.length).padStart(12, '0')}`;
        visits = [
          {
            id: visitId,
            tenantId: m.tenantId,
            member: m.summary,
            branchId: branch.id,
            branchName: branch.name,
            checkedInAt: now,
            checkedOutAt: null,
            method: qrToken ? 'QR' : 'MANUAL',
          },
          ...visits,
        ];
      } else {
        const key = `${branch.id}|${colomboToday()}`;
        denied.set(key, (denied.get(key) ?? 0) + 1);
      }
      const result: CheckInResult = {
        allowed,
        reasonCode,
        message: MESSAGES[reasonCode],
        visitId,
        checkedInAt: allowed ? now : null,
        member: m.summary,
        membership: m.membership,
        hasHealthWarnings: m.hasHealthWarnings,
      };
      return HttpResponse.json(result);
    }),

    http.post(apiUrl('/attendance/:visitId/check-out'), ({ request, params }) => {
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();
      const visit = tenantVisits().find((v) => v.id === params.visitId && v.branchId === branch.id);
      if (!visit) return notFound('NOT_FOUND', 'Visit not found');
      if (visit.checkedOutAt) {
        return problem({
          status: 409,
          code: 'ALREADY_CHECKED_OUT',
          message: 'Visit already closed',
        });
      }
      const closed: StoredVisit = { ...visit, checkedOutAt: new Date().toISOString() };
      visits = visits.map((v) => (v.id === closed.id ? closed : v));
      return HttpResponse.json(toVisit(closed));
    }),

    http.get(apiUrl('/attendance/occupancy'), ({ request }) => {
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();
      const occupancy: Occupancy = {
        branchId: branch.id,
        current: tenantVisits().filter((v) => v.branchId === branch.id && v.checkedOutAt === null)
          .length,
        capacity: BRANCH_CAPACITY[branch.id] ?? null,
        asOf: new Date().toISOString(),
      };
      return HttpResponse.json(occupancy);
    }),

    http.get(apiUrl('/attendance/today'), ({ request }) => {
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();
      const today = colomboToday();
      const status = new URL(request.url).searchParams.get('status');
      const rows = tenantVisits()
        .filter((v) => v.branchId === branch.id && colomboDate(v.checkedInAt) === today)
        .filter((v) => !status || (status === 'IN') === (v.checkedOutAt === null))
        .map(toVisit);
      return HttpResponse.json(paginate(rows, request));
    }),

    http.get(apiUrl('/attendance/visits'), ({ request }) => {
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();
      const { from, to } = readFilters(request);
      if (from && to && from > to) {
        return validationError([{ field: 'to', message: "'to' must be on or after 'from'" }]);
      }
      return HttpResponse.json(paginate(filterVisits(request, branch).map(toVisit), request));
    }),

    http.get(apiUrl('/attendance/visits/export'), ({ request }) => {
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();
      const lines = [
        'Member number,Member name,Branch,Checked in,Checked out,Method',
        ...filterVisits(request, branch).map((v) =>
          [
            v.member.memberNumber,
            v.member.fullName,
            v.branchName,
            csvTime(v.checkedInAt),
            csvTime(v.checkedOutAt),
            v.method,
          ]
            .map(csvCell)
            .join(','),
        ),
      ];
      const { from, to } = readFilters(request);
      return new HttpResponse(`${lines.join('\n')}\n`, {
        headers: {
          'Content-Type': 'text/csv; charset=UTF-8',
          'Content-Disposition': `attachment; filename="attendance-${from ?? 'all'}-${to ?? 'all'}.csv"`,
        },
      });
    }),

    http.get(apiUrl('/attendance/summary/daily'), ({ request }) => {
      const branch = branchFromRequest(request);
      if (!branch) return branchRequired();
      const date = new URL(request.url).searchParams.get('date') ?? colomboToday();
      const day = tenantVisits().filter(
        (v) => v.branchId === branch.id && colomboDate(v.checkedInAt) === date,
      );
      const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
      day.forEach((v) => {
        const slot = byHour[colomboHour(v.checkedInAt)];
        if (slot) slot.count += 1;
      });
      const peak = byHour.reduce((best, h) => (h.count > best.count ? h : best), byHour[0]!);
      const summary: DailySummary = {
        date,
        totalVisits: day.length,
        uniqueMembers: new Set(day.map((v) => v.member.id)).size,
        deniedAttempts: denied.get(`${branch.id}|${date}`) ?? 0,
        peakHour: day.length > 0 ? peak.hour : null,
        byHour,
      };
      return HttpResponse.json(summary);
    }),

    http.get(apiUrl('/attendance/member-lookup'), ({ request }) => {
      const q = new URL(request.url).searchParams.get('q')?.trim().toLowerCase() ?? '';
      if (q.length < 2) {
        return validationError([{ field: 'q', message: 'Type at least 2 characters' }]);
      }
      const rows = tenantMembers()
        .map((m) => m.summary)
        .filter((m) => matches(m, q))
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .slice(0, 10);
      return HttpResponse.json(rows);
    }),

    // Member self-service (docs/api/portal.md). Only the Atlas demo member has visits.
    http.get(apiUrl('/me/attendance'), ({ request }) => {
      const rows = currentTenantId() === ATLAS_TENANT_ID ? myVisits() : [];
      return HttpResponse.json(paginate(rows, request));
    }),
  ];

  return { handlers, members: () => members };
}

let attendanceMocks: ReturnType<typeof createAttendanceMocks> | undefined;

function getAttendanceMocks() {
  attendanceMocks ??= createAttendanceMocks();
  return attendanceMocks;
}

export const handlers: HttpHandler[] = import.meta.env.DEV ? getAttendanceMocks().handlers : [];

/** Test helper: the seeded demo members. */
export function mockAttendanceMembers(): MockAttendanceMember[] {
  return getAttendanceMocks().members();
}
