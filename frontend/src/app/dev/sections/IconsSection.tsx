import {
  Bell,
  Calendar,
  ChartColumn,
  CircleCheck,
  CreditCard,
  House,
  Sun,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { Section } from './Section';

/** Figma icons 27:3–27:24 (docs/design/frames/icons.png), left to right. See docs/design/icons.md. */
const FIGMA_ICONS: [string, LucideIcon][] = [
  ['House', House],
  ['Users', Users],
  ['Calendar', Calendar],
  ['CreditCard', CreditCard],
  ['Sun', Sun],
  ['ChartColumn', ChartColumn],
  ['CircleCheck', CircleCheck],
  ['Bell', Bell],
];

export function IconsSection() {
  return (
    <Section id="icons" note="lucide-react equivalents of the Figma icon set (docs/design/icons.md).">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
        {FIGMA_ICONS.map(([name, Icon]) => (
          <li key={name} className="flex flex-col items-center gap-2 text-caption text-muted">
            <Icon aria-hidden="true" className="h-6 w-6 text-carbon-900" />
            {name}
          </li>
        ))}
      </ul>
    </Section>
  );
}
