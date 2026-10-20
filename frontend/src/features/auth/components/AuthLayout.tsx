import type { ReactNode } from 'react';

import { Logo } from '@/components/common';

import { BrandPanel } from './BrandPanel';

/**
 * Layout of the public auth screens: brand panel + form card (one column on mobile).
 *
 * The router renders auth pages inside the app's narrow AuthLayout card (owned by
 * src/app), so this layout covers the viewport with a fixed layer instead of
 * replacing it. It deliberately renders no <main> or skip link: it sits inside the
 * app layout's <main id="main-content">, which already provides both.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-10 grid overflow-y-auto bg-page lg:grid-cols-2">
      <BrandPanel />
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo className="h-10" />
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
            {children}
          </div>
        </div>
        <footer className="mt-8 text-xs text-muted lg:hidden">
          © {new Date().getFullYear()} Fitora
        </footer>
      </div>
    </div>
  );
}
