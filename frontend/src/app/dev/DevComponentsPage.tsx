import { Link } from 'react-router-dom';

import { HealthStatus, PageHeader } from '@/components/common';

import { ROUTES } from '../router/routes';

import { AvatarsSection } from './sections/AvatarsSection';
import { BadgesSection } from './sections/BadgesSection';
import { ButtonsSection } from './sections/ButtonsSection';
import { CardsSection } from './sections/CardsSection';
import { DataTableSection } from './sections/DataTableSection';
import { FeedbackSection } from './sections/FeedbackSection';
import { FormSection } from './sections/FormSection';
import { IconsSection } from './sections/IconsSection';
import { OverlaysSection } from './sections/OverlaysSection';
import { SECTIONS } from './sections/Section';
import { SelectionSection } from './sections/SelectionSection';
import { TabsSection } from './sections/TabsSection';
import { TokensSection } from './sections/TokensSection';
import { UtilitiesSection } from './sections/UtilitiesSection';

export default function DevComponentsPage() {
  return (
    <main id="main-content" className="mx-auto max-w-content px-4 py-8 sm:px-8">
      <PageHeader
        title="Component gallery"
        eyebrow="Member 3"
        description="Every design-system component in every state. Not bundled in production."
        actions={
          <>
            <HealthStatus />
            <Link to={ROUTES.root} className="text-sm font-medium text-brand-primary-hover underline">
              Back to app
            </Link>
          </>
        }
      />

      <p className="mb-6 max-w-3xl rounded-lg border border-border bg-surface p-4 text-body">
        <span className="font-semibold">Before you merge a UI change:</span> check this page at{' '}
        <strong>1440</strong>, <strong>768</strong> and <strong>375 px</strong> wide (no sideways
        page scroll; the table scrolls inside its own box), then Tab through each section and
        confirm every stop shows the focus ring.
      </p>

      <nav aria-label="Gallery sections" className="mb-10">
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-body">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-brand-primary-hover underline">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <TokensSection />
      <IconsSection />
      <ButtonsSection />
      <FormSection />
      <SelectionSection />
      <BadgesSection />
      <TabsSection />
      <AvatarsSection />
      <CardsSection />
      <FeedbackSection />
      <OverlaysSection />
      <DataTableSection />
      <UtilitiesSection />
    </main>
  );
}
