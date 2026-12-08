import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

import { BrandLogo, RouteLoader } from '@/components/common';
import { cn } from '@/lib/utils/cn';

import { featureNav } from '../features';

import { MockDataBadge } from './components/MockDataBadge';
import { UserMenu } from './components/UserMenu';

const portalNav = featureNav('portal');

/** Mobile-first: bottom tab bar below md, top navigation from md up. */
export function MemberPortalLayout() {
  return (
    <div className="min-h-screen bg-page">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-content items-center gap-6 px-4 sm:px-6">
          <BrandLogo />
          <nav aria-label="Portal" className="hidden flex-1 md:block">
            <ul className="flex items-center gap-1">
              {portalNav.map(({ path, label, end }) => (
                <li key={path}>
                  <NavLink
                    to={path}
                    end={end}
                    className={({ isActive }) =>
                      cn(
                        'rounded-lg px-3 py-2 text-sm font-medium',
                        isActive
                          ? 'bg-brand-subtle text-brand-primary'
                          : 'text-carbon-700 hover:bg-carbon-50',
                      )
                    }
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <MockDataBadge />
            <UserMenu />
          </div>
        </div>
      </header>

      {/* pb-20 keeps content clear of the bottom tab bar on mobile */}
      <main id="main-content" tabIndex={-1} className="pb-20 focus:outline-none md:pb-0">
        <div className="mx-auto w-full max-w-content px-4 py-6 sm:px-6">
          <Suspense fallback={<RouteLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <nav
        aria-label="Portal tabs"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {portalNav.map(({ path, label, icon: Icon, end }) => (
            <li key={path}>
              <NavLink
                to={path}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-1 py-2 text-[11px] font-medium',
                    isActive ? 'text-brand-primary' : 'text-muted',
                  )
                }
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
