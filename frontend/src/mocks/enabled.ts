/**
 * True when the browser mock API (MSW) should run: dev server AND
 * VITE_USE_MOCKS=true. Never true in a production build, where
 * import.meta.env.DEV is false. A function (not a constant) so tests can
 * flip it with vi.stubEnv.
 */
export function isMockApiEnabled(): boolean {
  return import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true';
}
