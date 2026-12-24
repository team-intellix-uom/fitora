import { vi } from 'vitest';

/** Recharts' ResponsiveContainer needs ResizeObserver, which jsdom does not have. */
export function stubResizeObserver(): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
}
