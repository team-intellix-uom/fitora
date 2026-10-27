import { useState } from 'react';

import { Tab, TabList, TabPanel, Tabs } from '@/components/ui';

import { Group, Section } from './Section';

const PERIODS = ['day', 'week', 'month'] as const;

/** Figma tabs.png. */
export function TabsSection() {
  const [period, setPeriod] = useState<string>('week');

  return (
    <Section id="tabs" note="Focus a tab, then use ←/→, Home and End.">
      <Group title="Uncontrolled, with a disabled tab">
        <Tabs defaultValue="overview">
          <TabList aria-label="Member sections">
            <Tab value="overview">Overview</Tab>
            <Tab value="history">History</Tab>
            <Tab value="settings">Settings</Tab>
            <Tab value="archived" disabled>
              Archived
            </Tab>
          </TabList>
          <TabPanel value="overview" className="mt-4 text-body">
            Overview panel
          </TabPanel>
          <TabPanel value="history" className="mt-4 text-body">
            History panel
          </TabPanel>
          <TabPanel value="settings" className="mt-4 text-body">
            Settings panel
          </TabPanel>
        </Tabs>
      </Group>

      <Group title="Controlled">
        <Tabs value={period} onValueChange={setPeriod}>
          <TabList aria-label="Report period">
            {PERIODS.map((p) => (
              <Tab key={p} value={p}>
                {p[0]!.toUpperCase() + p.slice(1)}
              </Tab>
            ))}
          </TabList>
          {PERIODS.map((p) => (
            <TabPanel key={p} value={p} className="mt-4 text-body text-muted">
              Selected value: <code>{period}</code>
            </TabPanel>
          ))}
        </Tabs>
      </Group>
    </Section>
  );
}
