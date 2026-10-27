import { Logo } from '@/components/common';
import { colors } from '@/styles/tokens';

import { Group, Section, State, StateGrid } from './Section';

/** Every colour token, flattened to Tailwind names (`carbon-500`, `brand-primary`, `success-subtle`, …). */
const COLOR_TOKENS: [string, string][] = Object.entries(colors).flatMap(([group, value]) =>
  typeof value === 'string'
    ? [[group, value] as [string, string]]
    : Object.entries(value).map(
        ([shade, hex]) =>
          [shade === 'DEFAULT' ? group : `${group}-${shade}`, hex] as [string, string],
      ),
);

function Swatch({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className="h-10 w-10 shrink-0 rounded-lg border border-border"
        style={{ backgroundColor: value }}
      />
      <div className="text-xs">
        <p className="font-medium">{name}</p>
        <p className="text-muted">{value}</p>
      </div>
    </div>
  );
}

export function TokensSection() {
  return (
    <Section id="tokens" note="Values come from Figma; see docs/design/README.md.">
      <Group title="Logo">
        <StateGrid>
          <State label="Full">
            <Logo className="h-10" />
          </State>
          <State label="Mark">
            <Logo variant="mark" className="h-10" />
          </State>
          <State label="On dark">
            <span className="inline-block rounded-lg bg-carbon-900 p-3 text-white">
              <Logo className="h-8 text-white" />
            </span>
          </State>
        </StateGrid>
      </Group>

      <Group title="Colour">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {COLOR_TOKENS.map(([name, value]) => (
            <Swatch key={name} name={name} value={value} />
          ))}
        </div>
      </Group>

      <Group title="Typography (Inter · Fitora/* text styles)">
        <div className="space-y-2">
          <p className="text-display font-bold">Display 48 / Bold</p>
          <p className="text-heading font-bold">Heading 28 / Bold</p>
          <p className="text-section font-semibold">Section 20 / Semi Bold</p>
          <p className="text-body font-semibold">Label 14 / Semi Bold</p>
          <p className="text-body">Body 14 / Regular — manage members, bookings and payments.</p>
          <p className="text-caption text-muted">Caption 12 / Regular — secondary text.</p>
          <p className="font-logo text-section font-extrabold">Poppins ExtraBold — logo only</p>
        </div>
      </Group>
    </Section>
  );
}
