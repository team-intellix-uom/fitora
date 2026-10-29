import { NavLink } from 'react-router-dom';

import { useAuth } from '@/lib/auth';
import type { Role } from '@/lib/auth';
import { cn } from '@/lib/utils/cn';

import { CLASS_SETTINGS_ROLES, CLASSES_ROLES, canUse } from '../access';
import { CLASSES_PATHS } from '../paths';

const TABS: { label: string; to: string; roles: readonly Role[] }[] = [
  { label: 'Timetable', to: CLASSES_PATHS.root, roles: CLASSES_ROLES },
  { label: 'Settings', to: CLASSES_PATHS.settings, roles: CLASS_SETTINGS_ROLES },
];

/** Switches between the classes pages the signed-in role may open. */
export function ClassesTabs() {
  const { user } = useAuth();
  const tabs = TABS.filter((t) => canUse(user?.role, t.roles));
  if (tabs.length < 2) return null;

  return (
    <nav aria-label="Classes" className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end
          className={({ isActive }) =>
            cn(
              '-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium',
              isActive
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-muted hover:text-carbon-900',
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
