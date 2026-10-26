import { Download } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { Button, toast } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import { useExportVisitsMutation } from '../api';
import { DailySummaryView } from '../components/DailySummaryView';
import { useHistoryFilters, VisitHistory } from '../components/VisitHistory';
import { colomboToday } from '../dates';

type View = 'history' | 'summary';

const VIEWS: { id: View; label: string }[] = [
  { id: 'history', label: 'History' },
  { id: 'summary', label: 'Daily summary' },
];

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function AttendancePage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'summary' ? 'summary' : 'history';
  const date = params.get('date') ?? colomboToday();
  const { filters } = useHistoryFilters();
  const exportCsv = useExportVisitsMutation();

  function showView(next: View) {
    // History filters and the summary date don't carry over between views.
    setParams(next === 'summary' ? { view: 'summary' } : {}, { replace: true });
  }

  function onExport() {
    exportCsv.mutate(filters, {
      onSuccess: (blob) => {
        downloadBlob(blob, `attendance-${filters.from ?? 'all'}-${filters.to ?? 'all'}.csv`);
        toast.success('Attendance exported');
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Attendance"
        description="Visits at the selected branch. Times are Sri Lanka time."
        actions={
          view === 'history' && (
            <Button
              variant="secondary"
              loading={exportCsv.isPending}
              leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}
              onClick={onExport}
            >
              Export CSV
            </Button>
          )
        }
      />

      <div
        role="tablist"
        aria-label="Attendance view"
        className="mb-6 flex gap-1 border-b border-border"
      >
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            onClick={() => showView(v.id)}
            className={cn(
              '-mb-px border-b-2 px-4 py-2.5 text-sm font-medium',
              view === v.id
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-muted hover:text-carbon-900',
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={VIEWS.find((v) => v.id === view)?.label}>
        {view === 'history' ? (
          <VisitHistory />
        ) : (
          <DailySummaryView
            date={date}
            onDateChange={(next) => setParams({ view: 'summary', date: next }, { replace: true })}
          />
        )}
      </div>
    </>
  );
}
