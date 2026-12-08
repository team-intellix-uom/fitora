import { useSearchParams } from 'react-router-dom';

import { formatFeatureMeta, PageHeader } from '@/components/common';
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui';

import { ClassesTabs } from '../components/ClassesTabs';
import { ClassTypesPanel } from '../components/settings/ClassTypesPanel';
import { RoomsPanel } from '../components/settings/RoomsPanel';
import { featureMeta } from '../meta';

const SETTINGS_TABS = ['types', 'rooms'] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];

/** Class types (tenant-wide) and rooms (current branch), OWNER only. */
export default function ClassSettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const tab: SettingsTab = (SETTINGS_TABS as readonly string[]).includes(requested ?? '')
    ? (requested as SettingsTab)
    : 'types';

  return (
    <>
      <PageHeader
        title="Class settings"
        eyebrow={formatFeatureMeta(featureMeta)}
        description="The classes the gym runs and the rooms they take place in."
      />
      <ClassesTabs />
      <Tabs
        value={tab}
        onValueChange={(value) =>
          setSearchParams(value === 'types' ? {} : { tab: value }, { replace: true })
        }
      >
        <TabList aria-label="Class settings" className="mb-4">
          <Tab value="types">Class types</Tab>
          <Tab value="rooms">Rooms</Tab>
        </TabList>
        <TabPanel value="types">
          <ClassTypesPanel />
        </TabPanel>
        <TabPanel value="rooms">
          <RoomsPanel />
        </TabPanel>
      </Tabs>
    </>
  );
}
