/**
 * Shared mock "database" and helpers for feature mocks (src/features/<module>/mocks.ts).
 * Everything here mirrors the real API: tenant scoping, PageResponse paging and
 * RFC 7807 ProblemDetail errors. Keep shapes in line with docs/api/<module>.md.
 */
import { HttpResponse } from 'msw';

import type { FieldError, PageResponse, ProblemDetail, UUID } from '@/lib/api/types';

/** Matches any origin so it works with the relative dev baseURL and absolute prod URLs. */
export const apiUrl = (path: string) => `*/api/v1${path}`;

// ---------------------------------------------------------------------------
// Demo tenants and branches
// ---------------------------------------------------------------------------

export interface MockTenant {
  id: UUID;
  name: string;
  slug: string;
}

export interface MockBranch {
  id: UUID;
  tenantId: UUID;
  name: string;
}

/** Same tenant id that createMockUser (lib/auth/mockAuth.ts) gives, so mock-auth users land here. */
export const ATLAS_TENANT_ID = '00000000-0000-0000-0000-0000000000aa';
export const PULSE_TENANT_ID = '00000000-0000-0000-0000-0000000000bb';

export const ATLAS_COLOMBO_BRANCH_ID = '00000000-0000-0000-0000-0000000000b1';
export const ATLAS_NUGEGODA_BRANCH_ID = '00000000-0000-0000-0000-0000000000b2';
export const PULSE_KANDY_BRANCH_ID = '00000000-0000-0000-0000-0000000000b3';

function seedTenants(): MockTenant[] {
  return [
    { id: ATLAS_TENANT_ID, name: 'Atlas Fitness', slug: 'atlas-fitness' },
    { id: PULSE_TENANT_ID, name: 'Pulse Studio', slug: 'pulse-studio' },
  ];
}

function seedBranches(): MockBranch[] {
  return [
    { id: ATLAS_COLOMBO_BRANCH_ID, tenantId: ATLAS_TENANT_ID, name: 'Colombo' },
    { id: ATLAS_NUGEGODA_BRANCH_ID, tenantId: ATLAS_TENANT_ID, name: 'Nugegoda' },
    { id: PULSE_KANDY_BRANCH_ID, tenantId: PULSE_TENANT_ID, name: 'Kandy' },
  ];
}

/** Mutable in-memory data. Feature mocks keep their own collections and register a reset. */
export const db = {
  tenants: seedTenants(),
  branches: seedBranches(),
};

let currentTenant: UUID = ATLAS_TENANT_ID;
const resetHooks = new Set<() => void>();

/** Register a function that re-seeds a feature's own mock collection. */
export function onMockDbReset(reset: () => void): void {
  resetHooks.add(reset);
}

/** Restore the seed data (tests call this after each test). */
export function resetMockDb(): void {
  db.tenants = seedTenants();
  db.branches = seedBranches();
  currentTenant = ATLAS_TENANT_ID;
  resetHooks.forEach((reset) => reset());
}

/** The tenant the mock "JWT" belongs to. Defaults to Atlas Fitness. */
export function currentTenantId(): UUID {
  return currentTenant;
}

/** Act as another tenant, e.g. to test that tenant A gets 404 for tenant B's data. */
export function setMockTenant(tenantId: UUID): void {
  currentTenant = tenantId;
}

export function branchesOf(tenantId: UUID): MockBranch[] {
  return db.branches.filter((b) => b.tenantId === tenantId);
}

/** X-Branch-Id if it belongs to the current tenant, otherwise null (like the backend check). */
export function branchFromRequest(request: Request): MockBranch | null {
  const id = request.headers.get('X-Branch-Id');
  return branchesOf(currentTenant).find((b) => b.id === id) ?? null;
}

// ---------------------------------------------------------------------------
// Paging
// ---------------------------------------------------------------------------

export const DEFAULT_PAGE_SIZE = 20;

function readInt(value: string | null, fallback: number, min: number): number {
  const n = value === null ? NaN : Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

/** Slice `items` by the request's zero-based `page` and `size` query params. */
export function paginate<T>(items: readonly T[], request: Request): PageResponse<T> {
  const params = new URL(request.url).searchParams;
  const page = readInt(params.get('page'), 0, 0);
  const size = readInt(params.get('size'), DEFAULT_PAGE_SIZE, 1);
  return {
    content: items.slice(page * size, page * size + size),
    page,
    size,
    totalElements: items.length,
    totalPages: Math.ceil(items.length / size),
  };
}

// ---------------------------------------------------------------------------
// RFC 7807 errors
// ---------------------------------------------------------------------------

const STATUS_TITLE: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
};

export interface MockProblem {
  status: number;
  code: string;
  message: string;
  fieldErrors?: FieldError[];
}

/** A ProblemDetail response shaped like the backend's (`message` becomes `detail`). */
export function problem({ status, code, message, fieldErrors = [] }: MockProblem) {
  const body: ProblemDetail = {
    type: 'about:blank',
    title: STATUS_TITLE[status] ?? 'Error',
    status,
    code,
    detail: message,
    fieldErrors,
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

/** 404 — also what the backend returns for another tenant's record. */
export function notFound(code = 'NOT_FOUND', message = 'Resource not found') {
  return problem({ status: 404, code, message });
}

/** 400 with field errors. */
export function validationError(fieldErrors: FieldError[], message = 'Validation failed') {
  return problem({ status: 400, code: 'VALIDATION_FAILED', message, fieldErrors });
}

/** 422 — a BusinessRuleException on the backend. */
export function businessRule(code: string, message: string) {
  return problem({ status: 422, code, message });
}
