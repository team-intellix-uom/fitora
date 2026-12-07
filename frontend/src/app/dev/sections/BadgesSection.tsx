import { Badge } from '@/components/ui';

import { Section, State, StateGrid } from './Section';

/** Figma badges.png: four variants only, always with a text label. */
export function BadgesSection() {
  return (
    <Section id="badges">
      <StateGrid className="grid-cols-2 lg:grid-cols-4">
        <State label="active">
          <Badge variant="active">Active</Badge>
        </State>
        <State label="pending">
          <Badge variant="pending">Pending</Badge>
        </State>
        <State label="expired">
          <Badge variant="expired">Expired</Badge>
        </State>
        <State label="neutral (default)">
          <Badge>Neutral</Badge>
        </State>
      </StateGrid>
    </Section>
  );
}
