import { CalendarDays, CalendarX, Plus, SearchX } from 'lucide-react';
import { useState } from 'react';

import { formatFeatureMeta, PageHeader } from '@/components/common';
import { Button, EmptyState, WarningBanner } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';

import { canUse, CLASS_SCHEDULE_ROLES } from '../access';
import { MAX_PAGE_SIZE, useSessionsQuery } from '../api';
import { ClassesTabs } from '../components/ClassesTabs';
import { ScheduleFormDialog } from '../components/timetable/ScheduleFormDialog';
import { TimetableToolbar } from '../components/timetable/TimetableToolbar';
import { useTimetableParams } from '../components/timetable/useTimetableParams';
import { WeekTimetable, WeekTimetableSkeleton } from '../components/timetable/WeekTimetable';
import { addDays } from '../lib/dates';
import { featureMeta } from '../meta';

/** Weekly timetable of the current branch. */
export default function ClassesPage() {
  const { user } = useAuth();
  const { selectedBranch } = useBranch();
  const params = useTimetableParams();
  const [creating, setCreating] = useState(false);
  const canSchedule = canUse(user?.role, CLASS_SCHEDULE_ROLES);

  const query = useSessionsQuery({
    from: params.monday,
    to: addDays(params.monday, 6),
    classTypeId: params.filters.type || undefined,
    instructorId: params.filters.instructor || undefined,
    roomId: params.filters.room || undefined,
    size: MAX_PAGE_SIZE,
  });

  const newClassButton = canSchedule && (
    <Button
      leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
      onClick={() => setCreating(true)}
    >
      New class
    </Button>
  );

  function renderWeek() {
    if (query.isPending) return <WeekTimetableSkeleton />;
    if (query.isError)
      return (
        <EmptyState
          icon={CalendarX}
          title="Could not load the timetable"
          description={getErrorMessage(query.error)}
          action={
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        />
      );
    const { content, totalElements } = query.data;
    if (content.length === 0)
      return params.filtered ? (
        <EmptyState
          icon={SearchX}
          title="No classes match"
          description="Try another week or clear the filters."
          action={
            <Button variant="secondary" onClick={params.clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={CalendarDays}
          title="No classes this week"
          description="Nothing is scheduled at this branch for the week shown."
        />
      );
    return (
      <>
        {totalElements > content.length && (
          <WarningBanner title="Some classes are not shown" className="mb-4">
            Showing the first {content.length} of {totalElements}. Use the filters to narrow the
            week.
          </WarningBanner>
        )}
        <WeekTimetable monday={params.monday} sessions={content} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Classes"
        eyebrow={formatFeatureMeta(featureMeta)}
        description={selectedBranch && `Weekly timetable of ${selectedBranch.name}.`}
        actions={newClassButton || undefined}
      />
      <ClassesTabs />
      <TimetableToolbar params={params} />
      {renderWeek()}
      {creating && (
        <ScheduleFormDialog
          branchName={selectedBranch?.name}
          onClose={() => setCreating(false)}
          onCreated={params.showWeekOf}
        />
      )}
    </>
  );
}
