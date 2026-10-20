import { Suspense, useId, useRef, type KeyboardEvent } from 'react';

import { ErrorBoundary } from '@/components/common';
import { Button, Skeleton } from '@/components/ui';
import type { UUID } from '@/lib/api/types';
import { cn } from '@/lib/utils/cn';

import type { MemberProfileTab } from '../profileTabs';

interface ProfileTabsProps {
  memberId: UUID;
  tabs: MemberProfileTab[];
  activeId: string;
  onSelect: (id: string) => void;
}

/**
 * Tab strip + panel for the registered profile tabs (WAI-ARIA tabs pattern:
 * arrows/Home/End move between tabs, only the active tab is in the Tab order).
 * Each panel gets its own error boundary so a broken tab from another feature
 * can't take the profile down.
 */
export function ProfileTabs({ memberId, tabs, activeId, onSelect }: ProfileTabsProps) {
  const baseId = useId();
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const active = tabs.find((t) => t.id === activeId) ?? tabs[0];
  if (!active) return null;

  const tabId = (id: string) => `${baseId}-tab-${id}`;
  const panelId = `${baseId}-panel`;

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.findIndex((t) => t.id === active?.id);
    const target =
      e.key === 'ArrowRight'
        ? tabs[(index + 1) % tabs.length]
        : e.key === 'ArrowLeft'
          ? tabs[(index - 1 + tabs.length) % tabs.length]
          : e.key === 'Home'
            ? tabs[0]
            : e.key === 'End'
              ? tabs[tabs.length - 1]
              : undefined;
    if (!target) return;
    e.preventDefault();
    onSelect(target.id);
    tabRefs.current.get(target.id)?.focus();
  }

  const Panel = active.component;

  return (
    <div>
      <div
        role="tablist"
        aria-label="Member profile sections"
        className="mb-4 flex gap-1 overflow-x-auto border-b border-border"
      >
        {tabs.map((tab) => {
          const selected = tab.id === active.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                if (el) tabRefs.current.set(tab.id, el);
                else tabRefs.current.delete(tab.id);
              }}
              id={tabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(tab.id)}
              onKeyDown={onKeyDown}
              className={cn(
                '-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
                selected
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-transparent text-muted hover:text-carbon-900',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div id={panelId} role="tabpanel" aria-labelledby={tabId(active.id)} tabIndex={0}>
        <ErrorBoundary
          key={active.id}
          fallback={({ reset }) => (
            <div role="alert" className="rounded-xl border border-border p-6 text-center text-sm">
              <p className="font-medium text-carbon-900">This section could not be shown.</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={reset}>
                Try again
              </Button>
            </div>
          )}
        >
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <Panel memberId={memberId} />
          </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  );
}
