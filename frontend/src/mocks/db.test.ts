import { http } from 'msw';

import { apiClient } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { server } from '@/test/msw/server';

import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  apiUrl,
  branchFromRequest,
  branchesOf,
  currentTenantId,
  db,
  paginate,
  problem,
  resetMockDb,
  setMockTenant,
  validationError,
} from './db';

const req = (query = '', headers: Record<string, string> = {}) =>
  new Request(`http://localhost/api/v1/things${query}`, { headers });

describe('mock db', () => {
  it('seeds Atlas Fitness (Colombo, Nugegoda) and Pulse Studio (Kandy)', () => {
    expect(db.tenants.map((t) => t.name)).toEqual(['Atlas Fitness', 'Pulse Studio']);
    expect(branchesOf(ATLAS_TENANT_ID).map((b) => b.name)).toEqual(['Colombo', 'Nugegoda']);
    expect(branchesOf(PULSE_TENANT_ID).map((b) => b.name)).toEqual(['Kandy']);
  });

  it('only accepts an X-Branch-Id of the current tenant', () => {
    expect(branchFromRequest(req('', { 'X-Branch-Id': ATLAS_COLOMBO_BRANCH_ID }))?.name).toBe(
      'Colombo',
    );
    expect(branchFromRequest(req('', { 'X-Branch-Id': PULSE_KANDY_BRANCH_ID }))).toBeNull();
  });

  it('resets the tenant and data', () => {
    setMockTenant(PULSE_TENANT_ID);
    db.tenants = [];
    resetMockDb();
    expect(currentTenantId()).toBe(ATLAS_TENANT_ID);
    expect(db.tenants).toHaveLength(2);
  });
});

describe('paginate', () => {
  const items = Array.from({ length: 45 }, (_, i) => i);

  it('slices by zero-based page and size', () => {
    expect(paginate(items, req('?page=2&size=20'))).toEqual({
      content: [40, 41, 42, 43, 44],
      page: 2,
      size: 20,
      totalElements: 45,
      totalPages: 3,
    });
  });

  it('defaults to page 0, size 20', () => {
    const result = paginate(items, req());
    expect(result.content).toHaveLength(20);
    expect(result).toMatchObject({ page: 0, size: 20, totalPages: 3 });
  });
});

describe('problem', () => {
  it('produces a ProblemDetail the api client understands', async () => {
    server.use(
      http.get(apiUrl('/broken'), () =>
        problem({ status: 422, code: 'PLAN_INACTIVE', message: 'Plan is inactive' }),
      ),
    );
    const error = await apiClient.get('/broken').catch(toApiError);
    expect(error).toMatchObject({
      status: 422,
      code: 'PLAN_INACTIVE',
      detail: 'Plan is inactive',
      fieldErrors: [],
    });
  });

  it('carries field errors for validation failures', async () => {
    server.use(
      http.post(apiUrl('/broken'), () =>
        validationError([{ field: 'email', message: 'must be a valid email' }]),
      ),
    );
    const error = await apiClient.post('/broken', {}).catch(toApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'email', message: 'must be a valid email' }],
    });
  });
});
