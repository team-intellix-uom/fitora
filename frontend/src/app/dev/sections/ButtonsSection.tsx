import { ArrowRight, Plus } from 'lucide-react';

import { Button } from '@/components/ui';

import { Group, Section, State, StateGrid } from './Section';

const BUTTON_VARIANTS = ['primary', 'secondary', 'tertiary', 'destructive'] as const;

/** Figma button.png. */
export function ButtonsSection() {
  return (
    <Section id="buttons" note="Hover and focus are live: point at a button or Tab to it.">
      {BUTTON_VARIANTS.map((variant) => (
        <Group key={variant} title={`Button · ${variant}`}>
          <StateGrid className="grid-cols-2 lg:grid-cols-4">
            <State label="Small">
              <Button variant={variant} size="sm">
                Small
              </Button>
            </State>
            <State label="Medium (default)">
              <Button variant={variant}>Medium</Button>
            </State>
            <State label="Large">
              <Button variant={variant} size="lg">
                Large
              </Button>
            </State>
            <State label="Icon only">
              <Button variant={variant} size="icon" aria-label={`Add (${variant})`}>
                <Plus aria-hidden="true" className="h-4 w-4" />
              </Button>
            </State>
            <State label="Left icon">
              <Button variant={variant} leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}>
                Add
              </Button>
            </State>
            <State label="Right icon">
              <Button
                variant={variant}
                rightIcon={<ArrowRight aria-hidden="true" className="h-4 w-4" />}
              >
                Next
              </Button>
            </State>
            <State label="Loading">
              <Button variant={variant} loading>
                Saving
              </Button>
            </State>
            <State label="Disabled">
              <Button variant={variant} disabled>
                Disabled
              </Button>
            </State>
          </StateGrid>
        </Group>
      ))}
      <Group title="Full width">
        <div className="max-w-sm">
          <Button fullWidth>Full width</Button>
        </div>
      </Group>
    </Section>
  );
}
