import { getHealth } from '@/lib/api/health';

describe('core mock handlers', () => {
  it('serves GET /api/v1/health', async () => {
    await expect(getHealth()).resolves.toEqual({ status: 'UP' });
  });
});
