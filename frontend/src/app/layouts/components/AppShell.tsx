import { Bell, Menu, X } from 'lucide-react';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Outlet, useLocation, useNavigation } from 'react-router-dom';

import { Logo, RouteLoader } from '@/components/common';
import { useAuth } from '@/lib/auth';
import type { NavItem } from '@/lib/router';
import { cn } from '@/lib/utils/cn';

import { MockDataBadge } from './MockDataBadge';
import { NavList } from './NavList';
import { UserMenu } from './UserMenu';

export interface AppShellProps {
  /** Full nav config; filtered here by the signed-in user's role. */
  navItems: NavItem[];
  /** aria-label of the navigation landmark. */
  navLabel: string;
  /** Small caption under the logo (e.g. "Platform admin"). */
  areaLabel?: string;
  /** Extra controls on the left of the top bar (e.g. branch switcher). */
  topbarStart?: ReactNode;
  /** Full-width strip above the content (e.g. dev banner). */
  banner?: ReactNode;
}

/**
 * Shared shell for Staff and Platform layouts:
 *  - ≥1024px: fixed 240px sidebar
 *  - <1024px: sidebar becomes a modal drawer opened from the top bar
 */
export function AppShell({ navItems, navLabel, areaLabel, topbarStart, banner }: AppShellProps) {
  const { hasRole } = useAuth();
  const location = useLocation();
  const navigation = useNavigation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  const visibleItems = navItems.filter((item) => hasRole(...item.roles));

  // Close the drawer whenever the route changes.
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const menuButton = menuButtonRef.current;
    drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setDrawerOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      menuButton?.focus();
    };
  }, [drawerOpen]);

  const sidebarBody = (
    <>
      <div className="flex h-16 items-center gap-3 px-6">
        <Logo variant="mark" />
        <div>
          <p className="font-display text-lg font-semibold leading-tight text-white">Fitora</p>
          {areaLabel && <p className="text-xs leading-tight text-carbon-400">{areaLabel}</p>}
        </div>
      </div>
      <NavList items={visibleItems} label={navLabel} />
    </>
  );

  return (
    <div className="min-h-screen bg-page">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-sidebar flex-col bg-carbon-900 lg:flex">
        {sidebarBody}
      </aside>

      {/* Tablet / mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-fade-in bg-carbon-950/50"
            onClick={() => setDrawerOpen(false)}
          />
          <div
            ref={drawerRef}
            id="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label={navLabel}
            className="relative flex h-full w-sidebar animate-slide-in-left flex-col bg-carbon-900"
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 rounded-md p-1.5 text-carbon-300 hover:bg-carbon-800 hover:text-white"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
            {sidebarBody}
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-sidebar">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav"
            className="rounded-md p-2 text-carbon-700 hover:bg-carbon-50 lg:hidden"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3">{topbarStart}</div>
          <div className="flex items-center gap-1 sm:gap-3">
            <MockDataBadge />
            {/* PLACEHOLDER: notifications module will own the bell + unread count. */}
            <button
              type="button"
              aria-label="Notifications (coming soon)"
              className="rounded-md p-2 text-carbon-700 hover:bg-carbon-50"
            >
              <Bell aria-hidden="true" className="h-5 w-5" />
            </button>
            <UserMenu />
          </div>
        </header>

        {banner}

        {/* Thin progress bar while a lazy route chunk loads. */}
        <div
          aria-hidden="true"
          className={cn(
            'h-0.5 bg-brand-primary transition-opacity',
            navigation.state === 'loading' ? 'animate-pulse opacity-100' : 'opacity-0',
          )}
        />

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          <div className="mx-auto w-full max-w-content px-4 py-6 sm:px-6 lg:px-8">
            <Suspense fallback={<RouteLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
