import { CalendarCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge, Card, CardBody, CardHeader, EmptyState, Spinner } from '@/components/ui';
import { formatDateTime } from '@/lib/utils/date';

import { useFollowUpQueueQuery } from '../api';
import { CHANNEL_LABEL } from '../display';
import { formatPhone } from '../fieldRules';
import { leadPath } from '../paths';

const SHOWN = 8;

/** Reception's work queue: scheduled follow-ups that are overdue or due today. */
export function FollowUpQueueCard({ branchId }: { branchId?: string }) {
  const queue = useFollowUpQueueQuery({ due: 'DUE', size: SHOWN, branchId });
  const total = queue.data?.totalElements ?? 0;

  return (
    <Card>
      <CardHeader
        title="Follow-ups due"
        description={
          queue.data
            ? total === 0
              ? 'Nothing due today.'
              : `${total} overdue or due today${total > SHOWN ? `, showing the first ${SHOWN}` : ''}.`
            : undefined
        }
      />
      <CardBody>
        {queue.isPending ? (
          <Spinner />
        ) : queue.isError ? (
          <p className="text-sm text-danger">Could not load the follow-ups.</p>
        ) : !queue.data.content.length ? (
          <EmptyState icon={CalendarCheck} title="All caught up" />
        ) : (
          <ul aria-label="Follow-ups due" className="divide-y divide-border">
            {queue.data.content.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <Link
                    to={leadPath(f.lead.id)}
                    className="font-medium text-carbon-900 hover:text-brand-primary hover:underline"
                  >
                    {f.lead.fullName}
                  </Link>
                  <p className="text-muted">
                    {CHANNEL_LABEL[f.channel]} · {formatPhone(f.lead.phone)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="whitespace-nowrap text-muted">{formatDateTime(f.dueAt)}</span>
                  {f.overdue && <Badge variant="expired">Overdue</Badge>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
