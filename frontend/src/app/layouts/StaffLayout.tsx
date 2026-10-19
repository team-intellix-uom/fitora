import { Link } from 'react-router-dom';

import { HealthStatus } from '@/components/common';

import { featureNav } from '../features';
import { ROUTES } from '../router/routes';

import { AppShell } from './components/AppShell';
import { BranchSwitcher } from './components/BranchSwitcher';

const staffNav = featureNav('staff');

function DevBanner() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-warning/20 bg-warning-subtle px-4 py-1.5 text-warning sm:px-6">
      <span className="text-xs font-semibold uppercase tracking-wide">Dev</span>
      <HealthStatus />
      <Link to={ROUTES.dev.components} className="text-xs font-medium underline">
        Component gallery
      </Link>
    </div>
  );
}

export function StaffLayout() {
  return (
    <AppShell
      navItems={staffNav}
      navLabel="Main"
      topbarStart={<BranchSwitcher />}
      banner={import.meta.env.DEV ? <DevBanner /> : undefined}
    />
  );
}
