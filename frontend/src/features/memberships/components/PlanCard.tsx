import { Archive, ArchiveRestore, Pencil } from 'lucide-react';

import { Badge, Button, Card, CardBody, CardFooter, CardHeader } from '@/components/ui';
import { formatLKR } from '@/lib/utils/format';

import { describeAccess, PLAN_STATUS_LABEL } from '../labels';
import { formatDuration } from '../lib/dates';
import type { MembershipPlan } from '../types';

export interface PlanCardProps {
  plan: MembershipPlan;
  branchName: (id: string) => string;
  onEdit: (plan: MembershipPlan) => void;
  onToggleArchived: (plan: MembershipPlan) => void;
}

export function PlanCard({ plan, branchName, onEdit, onToggleArchived }: PlanCardProps) {
  const archived = plan.status === 'ARCHIVED';
  const details: [string, string][] = [
    ['Duration', formatDuration(plan.durationValue, plan.durationUnit)],
    ['Tax', `${plan.taxRatePercent}%`],
    ['Max discount', `${plan.maxDiscountPercent}%`],
    [
      'Freezing',
      plan.freezeAllowed ? `Up to ${plan.maxFreezeDaysPerTerm} days per term` : 'Not allowed',
    ],
    ['Classes', plan.includesClasses ? 'Included' : 'Not included'],
    ['Access', describeAccess(plan.access, branchName)],
  ];

  return (
    <Card role="article" className="flex flex-col" aria-labelledby={`plan-${plan.id}-name`}>
      <CardHeader
        title={<span id={`plan-${plan.id}-name`}>{plan.name}</span>}
        description={plan.description ?? undefined}
        actions={
          <Badge variant={archived ? 'neutral' : 'active'}>{PLAN_STATUS_LABEL[plan.status]}</Badge>
        }
      />
      <CardBody className="flex-1">
        <p className="mb-4 text-2xl font-semibold text-carbon-900">
          {formatLKR(plan.price)}
          <span className="ml-1 text-sm font-normal text-muted">
            / {formatDuration(plan.durationValue, plan.durationUnit)}
          </span>
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {details.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted">{term}</dt>
              <dd className="text-carbon-900">{value}</dd>
            </div>
          ))}
        </dl>
      </CardBody>
      <CardFooter className="flex flex-wrap justify-end gap-2">
        {!archived && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Pencil aria-hidden="true" className="h-4 w-4" />}
            onClick={() => onEdit(plan)}
            aria-label={`Edit ${plan.name}`}
          >
            Edit
          </Button>
        )}
        <Button
          variant={archived ? 'secondary' : 'tertiary'}
          size="sm"
          leftIcon={
            archived ? (
              <ArchiveRestore aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Archive aria-hidden="true" className="h-4 w-4" />
            )
          }
          onClick={() => onToggleArchived(plan)}
          aria-label={`${archived ? 'Restore' : 'Archive'} ${plan.name}`}
        >
          {archived ? 'Restore' : 'Archive'}
        </Button>
      </CardFooter>
    </Card>
  );
}
