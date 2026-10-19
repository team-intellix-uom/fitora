// @vitest-environment node
/**
 * Proves the feature-boundary lint rules fire. Uses the ESLint Node API with
 * in-memory fixture code linted *as if* it lived at a real file path.
 */
import path from 'node:path';

import { ESLint } from 'eslint';

const root = path.resolve(__dirname, '../..');
const BOUNDARY_RULES = new Set(['no-restricted-imports', 'import/no-restricted-paths']);

let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({ cwd: root });
});

async function boundaryErrors(code: string, relativeFile: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, relativeFile) });
  return (result?.messages ?? [])
    .filter((m) => m.ruleId && BOUNDARY_RULES.has(m.ruleId))
    .map((m) => `${m.ruleId}: ${m.message}`);
}

// Real files are used as the lint target so type-aware rules can resolve them.
const BILLING_FILE = 'src/features/billing/api.ts';
const APP_FILE = 'src/app/features.ts';
const LIB_FILE = 'src/lib/utils/cn.ts';

describe('feature boundary lint rules', () => {
  it('rejects a deep alias import into another feature', async () => {
    const errors = await boundaryErrors(
      "export { featureMeta } from '@/features/members/meta';\n",
      BILLING_FILE,
    );
    expect(errors.some((e) => e.startsWith('no-restricted-imports'))).toBe(true);
  });

  it('rejects a relative import into another feature', async () => {
    const errors = await boundaryErrors(
      "export { featureMeta } from '../members/meta';\n",
      BILLING_FILE,
    );
    expect(errors.some((e) => e.startsWith('import/no-restricted-paths'))).toBe(true);
  });

  it('rejects deep imports from the app shell too', async () => {
    const errors = await boundaryErrors(
      "export { routes } from '@/features/billing/routes';\n",
      APP_FILE,
    );
    expect(errors).not.toHaveLength(0);
  });

  it("allows another feature's public index", async () => {
    const errors = await boundaryErrors(
      "export { registerMemberProfileTab } from '@/features/members';\n",
      BILLING_FILE,
    );
    expect(errors).toEqual([]);
  });

  it('allows features to use the route constants but nothing else from src/app', async () => {
    expect(
      await boundaryErrors("export { ROUTES } from '@/app/router/routes';\n", BILLING_FILE),
    ).toEqual([]);
    expect(
      await boundaryErrors("export { FEATURES } from '@/app/features';\n", BILLING_FILE),
    ).not.toHaveLength(0);
  });

  it('keeps src/lib independent of features', async () => {
    const errors = await boundaryErrors(
      "export { membersFeature } from '@/features/members';\n",
      LIB_FILE,
    );
    expect(errors).not.toHaveLength(0);
  });
});
