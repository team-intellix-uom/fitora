import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

/** Gallery sections, in page order. `id` is the anchor used by the jump list. */
export const SECTIONS = [
  { id: 'tokens', title: 'Brand, tokens and type' },
  { id: 'icons', title: 'Icons' },
  { id: 'buttons', title: 'Buttons' },
  { id: 'form', title: 'Inputs and form' },
  { id: 'selection', title: 'Selection controls' },
  { id: 'badges', title: 'Badges' },
  { id: 'tabs', title: 'Tabs' },
  { id: 'avatars', title: 'Avatars' },
  { id: 'cards', title: 'Cards' },
  { id: 'feedback', title: 'Feedback' },
  { id: 'overlays', title: 'Overlays' },
  { id: 'datatable', title: 'DataTable' },
  { id: 'utilities', title: 'Formatting utilities' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

/** One gallery section: an h2 (anchor target), an optional note, then its examples. */
export function Section({
  id,
  note,
  children,
}: {
  id: SectionId;
  note?: ReactNode;
  children: ReactNode;
}) {
  const title = SECTIONS.find((s) => s.id === id)?.title ?? id;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mb-12 scroll-mt-6">
      <h2 id={`${id}-title`} className="text-section font-semibold">
        {title}
      </h2>
      {note && <p className="mt-1 max-w-3xl text-body text-muted">{note}</p>}
      <div className="mt-4 flex flex-col gap-8">{children}</div>
    </section>
  );
}

/** A named component inside a section. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 text-body font-semibold">{title}</h3>
      {children}
    </div>
  );
}

/** Lays out labelled states side by side; one column on phones. */
export function StateGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid gap-6 sm:grid-cols-2 lg:grid-cols-3', className)}>{children}</div>
  );
}

/** One labelled state: a caption ("Disabled", "Error"…) above the example. */
export function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-caption text-muted">{label}</p>
      <div>{children}</div>
    </div>
  );
}
