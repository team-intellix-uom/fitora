import type { HttpHandler } from 'msw';

import { coreHandlers } from './handlers';

interface FeatureMocks {
  mockHandlers?: HttpHandler[];
}

/**
 * Every feature's public index, discovered by folder (like the ESLint boundary
 * zones), so a new feature is picked up without editing this file. Features
 * expose their handlers as `mockHandlers` from index.ts.
 */
export const featureMockModules = import.meta.glob<FeatureMocks>('../features/*/index.ts', {
  eager: true,
});

export const featureMockHandlers: HttpHandler[] = Object.values(featureMockModules).flatMap(
  (mod) => mod.mockHandlers ?? [],
);

/** All handlers, used by the browser worker and by the test server. */
export const mockHandlers: HttpHandler[] = [...coreHandlers, ...featureMockHandlers];
