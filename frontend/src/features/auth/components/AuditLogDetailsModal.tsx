import { Modal } from '@/components/ui';
import { formatDateTime } from '@/lib/utils/date';

import { humanize } from '../auditDisplay';
import type { AuditLogEntry } from '../types';

interface AuditLogDetailsModalProps {
  entry: AuditLogEntry | null;
  onClose: () => void;
}

export function AuditLogDetailsModal({ entry, onClose }: AuditLogDetailsModalProps) {
  return (
    <Modal
      open={entry !== null}
      onClose={onClose}
      size="lg"
      title={entry ? humanize(entry.action) : 'Audit entry'}
      description={entry ? formatDateTime(entry.at) : undefined}
    >
      {entry && (
        <div className="flex flex-col gap-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Detail label="User" value={entry.userName ?? 'System'} />
            <Detail label="IP address" value={entry.ip ?? '—'} mono />
            <Detail label="Entity" value={humanize(entry.entityType)} />
            <Detail label="Entity ID" value={entry.entityId ?? '—'} mono />
            <Detail label="Action code" value={entry.action} mono />
            <Detail label="Entry ID" value={entry.id} mono />
          </dl>
          <div>
            <h3 className="mb-1.5 text-sm font-medium text-carbon-900">Details</h3>
            <pre
              aria-label="Details JSON"
              className="max-h-80 overflow-auto rounded-lg bg-carbon-900 p-4 font-mono text-xs leading-relaxed text-carbon-50"
            >
              {JSON.stringify(entry.details, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{label}</dt>
      <dd className={mono ? 'break-all font-mono text-xs text-carbon-900' : 'text-carbon-900'}>
        {value}
      </dd>
    </div>
  );
}
