import { useState } from 'react';

import { Checkbox, FormField, SearchField, Select, Switch } from '@/components/ui';

import { Group, Section, State, StateGrid } from './Section';

const PLAN_OPTIONS = (
  <>
    <option value="monthly">Premium monthly</option>
    <option value="annual">Premium annual</option>
    <option value="day">Day pass</option>
  </>
);

/** Figma select.png, search-field.png, checkbox.png, switch.png. */
export function SelectionSection() {
  const [query, setQuery] = useState('Ana');
  const [notifications, setNotifications] = useState(true);
  const [sms, setSms] = useState(false);

  return (
    <Section id="selection">
      <Group title="Select">
        <StateGrid className="lg:grid-cols-4">
          <State label="Default">
            <FormField label="Membership plan">
              <Select defaultValue="monthly">{PLAN_OPTIONS}</Select>
            </FormField>
          </State>
          <State label="Placeholder">
            <FormField label="Plan (placeholder)">
              <Select placeholder="Choose a plan">{PLAN_OPTIONS}</Select>
            </FormField>
          </State>
          <State label="Error">
            <FormField label="Plan (error)" error="Choose a plan">
              <Select placeholder="Choose a plan">{PLAN_OPTIONS}</Select>
            </FormField>
          </State>
          <State label="Disabled">
            <FormField label="Plan (disabled)">
              <Select disabled defaultValue="annual">
                {PLAN_OPTIONS}
              </Select>
            </FormField>
          </State>
        </StateGrid>
      </Group>

      <Group title="SearchField">
        <StateGrid>
          <State label="Empty">
            <SearchField aria-label="Search classes" placeholder="Search classes…" />
          </State>
          <State label="With value + clear">
            <SearchField
              aria-label="Search people"
              placeholder="Search people…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery('')}
            />
          </State>
          <State label="Disabled">
            <SearchField aria-label="Search (disabled)" placeholder="Search…" disabled />
          </State>
        </StateGrid>
      </Group>

      <Group title="Checkbox">
        <StateGrid className="grid-cols-2 lg:grid-cols-4">
          <State label="Unchecked">
            <Checkbox label="Enable reminders" />
          </State>
          <State label="Checked">
            <Checkbox label="Weekly summary" defaultChecked />
          </State>
          <State label="Indeterminate">
            <Checkbox label="Select all" indeterminate />
          </State>
          <State label="Description">
            <Checkbox label="Email me" description="Sent 24 hours before a class" />
          </State>
          <State label="Error">
            <Checkbox label="Accept the terms" invalid />
          </State>
          <State label="Disabled">
            <Checkbox label="Disabled" disabled />
          </State>
          <State label="Disabled checked">
            <Checkbox label="Disabled checked" disabled defaultChecked />
          </State>
        </StateGrid>
      </Group>

      <Group title="Switch">
        <StateGrid className="grid-cols-2 lg:grid-cols-4">
          <State label="On">
            <Switch
              label="Notifications"
              checked={notifications}
              onCheckedChange={setNotifications}
            />
          </State>
          <State label="Off + description">
            <Switch
              label="SMS reminders"
              description="Charged per message"
              checked={sms}
              onCheckedChange={setSms}
            />
          </State>
          <State label="Disabled on">
            <Switch label="Auto-renew" checked disabled onCheckedChange={() => undefined} />
          </State>
          <State label="Disabled off">
            <Switch
              label="Freeze membership"
              checked={false}
              disabled
              onCheckedChange={() => undefined}
            />
          </State>
        </StateGrid>
      </Group>
    </Section>
  );
}
