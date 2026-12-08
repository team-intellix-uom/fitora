import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';

import { BrandLogo, RouteLoader } from '@/components/common';

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-10">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <main id="main-content" tabIndex={-1} className="w-full max-w-md focus:outline-none">
        <div className="mb-8 flex justify-center">
          <BrandLogo size="lg" />
        </div>
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
          <Suspense fallback={<RouteLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      <footer className="mt-8 text-xs text-muted">© {new Date().getFullYear()} fitora</footer>
    </div>
  );
}
