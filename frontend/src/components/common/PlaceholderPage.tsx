import { Construction } from 'lucide-react';

import { EmptyState } from '@/components/ui/EmptyState';
import type { FeatureMeta } from '@/lib/router/featureModule';

import { PageHeader } from './PageHeader';

export function formatFeatureMeta(meta: FeatureMeta): string {
  return `${meta.module === null ? 'Shared' : `Module ${meta.module}`} · ${meta.name} · ${meta.owner}`;
}

/**
 * Phase 0 stand-in for a feature screen. The owning developer replaces this
 * page with the real screen; the route and lazy-loading stay as they are.
 */
export function PlaceholderPage({ title, meta }: { title: string; meta: FeatureMeta }) {
  return (
    <>
      <PageHeader title={title} eyebrow={formatFeatureMeta(meta)} />
      <EmptyState
        icon={Construction}
        title="Coming soon"
        description={`This screen will be built by ${meta.owner} as part of the ${meta.name} module.`}
      />
    </>
  );
}
