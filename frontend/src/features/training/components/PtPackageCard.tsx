import { Archive, ArchiveRestore, Pencil, ShoppingCart, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
} from '@/components/ui';
import { formatLKR, formatNumber } from '@/lib/utils/format';

import { sessionsLabel, validityLabel } from '../labels';
import { packagePricing, pricePerSession } from '../lib/rules';
import { TRAINING_PATHS } from '../paths';
import type { PackagePermissions } from '../permissions';
import type { PtPackage } from '../types';

export interface PtPackageCardProps {
  pkg: PtPackage;
  permissions: PackagePermissions;
  onEdit: (pkg: PtPackage) => void;
  onToggleArchived: (pkg: PtPackage) => void;
  onDelete: (pkg: PtPackage) => void;
}

export function PtPackageCard({
  pkg,
  permissions,
  onEdit,
  onToggleArchived,
  onDelete,
}: PtPackageCardProps) {
  const { total, taxAmount } = packagePricing(pkg.price, pkg.taxRatePercent);
  const details: [string, string][] = [
    ['Sessions', sessionsLabel(pkg.sessionCount, pkg.sessionDurationMinutes)],
    ['Validity', validityLabel(pkg.validityDays)],
    ['Tax', taxAmount ? `${pkg.taxRatePercent}% (${formatLKR(taxAmount)})` : 'None'],
    ['Per session', formatLKR(pricePerSession(total, pkg.sessionCount))],
    ['Sold', `${formatNumber(pkg.soldCount)} time${pkg.soldCount === 1 ? '' : 's'}`],
  ];
  const { canManage, canSell } = permissions;
  const hasActions = (canSell && pkg.active) || canManage;

  return (
    <Card role="article" className="flex flex-col" aria-labelledby={`pt-package-${pkg.id}-name`}>
      <CardHeader
        title={<span id={`pt-package-${pkg.id}-name`}>{pkg.name}</span>}
        description={pkg.description ?? undefined}
        actions={
          <Badge variant={pkg.active ? 'active' : 'neutral'}>
            {pkg.active ? 'Active' : 'Archived'}
          </Badge>
        }
      />
      <CardBody className="flex-1">
        <p className="mb-4 text-2xl font-semibold text-carbon-900">
          {formatLKR(total)}
          {taxAmount > 0 && <span className="ml-1 text-sm font-normal text-muted">incl. tax</span>}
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
      {hasActions && (
        <CardFooter className="flex flex-wrap justify-end gap-2">
          {canSell && pkg.active && (
            <Link
              to={TRAINING_PATHS.sellPackageFor({ packageId: pkg.id })}
              aria-label={`Sell ${pkg.name}`}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              <ShoppingCart aria-hidden="true" className="h-4 w-4" />
              Sell
            </Link>
          )}
          {canManage && pkg.active && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Pencil aria-hidden="true" className="h-4 w-4" />}
              onClick={() => onEdit(pkg)}
              aria-label={`Edit ${pkg.name}`}
            >
              Edit
            </Button>
          )}
          {canManage && (
            <Button
              variant={pkg.active ? 'tertiary' : 'secondary'}
              size="sm"
              leftIcon={
                pkg.active ? (
                  <Archive aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <ArchiveRestore aria-hidden="true" className="h-4 w-4" />
                )
              }
              onClick={() => onToggleArchived(pkg)}
              aria-label={`${pkg.active ? 'Archive' : 'Restore'} ${pkg.name}`}
            >
              {pkg.active ? 'Archive' : 'Restore'}
            </Button>
          )}
          {canManage && pkg.soldCount === 0 && (
            <Button
              variant="tertiary"
              size="sm"
              leftIcon={<Trash2 aria-hidden="true" className="h-4 w-4" />}
              onClick={() => onDelete(pkg)}
              aria-label={`Delete ${pkg.name}`}
            >
              Delete
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}
