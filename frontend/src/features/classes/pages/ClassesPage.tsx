import { Construction } from 'lucide-react';

import { formatFeatureMeta, PageHeader } from '@/components/common';
import { EmptyState } from '@/components/ui';

import { ClassesTabs } from '../components/ClassesTabs';
import { featureMeta } from '../meta';

// TODO(classes): weekly timetable (M4-5 stop c).
export default function ClassesPage() {
  return (
    <>
      <PageHeader title="Classes" eyebrow={formatFeatureMeta(featureMeta)} />
      <ClassesTabs />
      <EmptyState
        icon={Construction}
        title="Timetable coming soon"
        description="The weekly timetable is the next step of the classes module."
      />
    </>
  );
}
