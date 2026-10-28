import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { tokenStore } from '@/lib/auth/tokenStore';
import { branchStore } from '@/lib/branch/branchStore';
import { toast } from '@/lib/toast/toastStore';
import { resetMockDb } from '@/mocks/db';

import { server } from './msw/server';

// jsdom has no matchMedia.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  });
}

// React Router's data routers build a Node (undici) Request using jsdom's
// AbortSignal, which undici rejects. Strip the foreign signal in tests only.
if (typeof window !== 'undefined') {
  const NativeRequest = globalThis.Request;
  globalThis.Request = class extends NativeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      if (init?.signal) {
        const { signal: _signal, ...rest } = init;
        super(input, rest);
      } else {
        super(input, init);
      }
    }
  };
}

// Node 25+ ships its own global localStorage/sessionStorage (undefined without
// --localstorage-file), and Vitest's jsdom env won't replace an existing
// global. Point both back at jsdom's Storage; a no-op on older Node.
const dom = (globalThis as { jsdom?: { window: Window } }).jsdom;
if (dom) {
  for (const key of ['localStorage', 'sessionStorage'] as const) {
    if (globalThis[key] !== dom.window[key]) {
      Object.defineProperty(globalThis, key, {
        value: dom.window[key],
        configurable: true,
        writable: true,
      });
    }
  }
}

// CI runners are slower than dev machines: give findBy*/waitFor more time there.
// Locally keep Testing Library's 1000 ms default so slow tests still show up.
if (process.env.CI) configure({ asyncUtilTimeout: 5000 });

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockDb();
  toast.clear();
  tokenStore.clear();
  branchStore.set(null);
  if (typeof window !== 'undefined') {
    window.localStorage.clear();
    window.sessionStorage.clear();
  }
});

afterAll(() => server.close());
