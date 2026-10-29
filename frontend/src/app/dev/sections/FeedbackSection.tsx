import { Inbox, Plus } from 'lucide-react';
import { useState } from 'react';

import {
  Button,
  EmptyState,
  Skeleton,
  SkeletonCard,
  Spinner,
  WarningBanner,
  toast,
} from '@/components/ui';

import { Group, Section, State, StateGrid } from './Section';

/** Figma warning-banner.png, toast.png, empty-state.png, skeleton.png. */
export function FeedbackSection() {
  const [bannerVisible, setBannerVisible] = useState(true);

  return (
    <Section id="feedback">
      <Group title="WarningBanner">
        <div className="grid max-w-3xl gap-6">
          <State label="warning (default, Figma)">
            <WarningBanner title="Review required">
              Check the details before continuing.
            </WarningBanner>
          </State>
          <State label="danger (announced immediately)">
            <WarningBanner variant="danger" title="Payment failed">
              The card was declined. Try another payment method.
            </WarningBanner>
          </State>
          <State label="success, title only">
            <WarningBanner variant="success" title="Import complete" />
          </State>
          <State label="info (colour still TODO(figma)), action + dismiss">
            {bannerVisible ? (
              <WarningBanner
                variant="info"
                title="New timetable next week"
                onDismiss={() => setBannerVisible(false)}
                action={
                  <Button size="sm" variant="secondary">
                    View timetable
                  </Button>
                }
              />
            ) : (
              <Button size="sm" variant="tertiary" onClick={() => setBannerVisible(true)}>
                Show dismissed banner again
              </Button>
            )}
          </State>
        </div>
      </Group>

      <Group title="Toast">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => toast.success('Member saved')}>
            Success
          </Button>
          <Button variant="secondary" onClick={() => toast.error('Payment failed')}>
            Error
          </Button>
          <Button variant="secondary" onClick={() => toast.warning('Membership expires in 3 days')}>
            Warning
          </Button>
          <Button variant="secondary" onClick={() => toast.info('Sync started')}>
            Info
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast.warning('Membership expires in 3 days', { title: 'Heads up' })}
          >
            With title
          </Button>
        </div>
      </Group>

      <Group title="EmptyState">
        <StateGrid className="lg:grid-cols-2">
          <State label="Default (Figma)">
            <EmptyState
              title="Nothing here yet"
              description="Your records will appear here once you add them."
            />
          </State>
          <State label="Icon + action">
            <EmptyState
              icon={Inbox}
              title="No members yet"
              description="Members you add will show up here."
              action={
                <Button leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}>
                  Add member
                </Button>
              }
            />
          </State>
        </StateGrid>
      </Group>

      <Group title="Loading">
        <StateGrid>
          <State label="Spinner sm / md / lg">
            <div className="flex items-center gap-6 text-brand-primary">
              <Spinner size="sm" />
              <Spinner size="md" />
              <Spinner size="lg" />
            </div>
          </State>
          <State label="Skeleton bars">
            <div className="grid gap-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-16 w-full" />
            </div>
          </State>
          <State label="SkeletonCard (Figma)">
            <SkeletonCard title="Loading records…" />
          </State>
          <State label="SkeletonCard, 5 rows">
            <SkeletonCard title="Loading payments…" rows={5} />
          </State>
        </StateGrid>
      </Group>
    </Section>
  );
}
