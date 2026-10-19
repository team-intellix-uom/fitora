import { NavLink } from 'react-router-dom';

import type { NavItem } from '@/lib/router';
import { cn } from '@/lib/utils/cn';

/** Vertical sidebar navigation. NavLink sets aria-current="page" on the active item. */
export function NavList({ items, label }: { items: NavItem[]; label: string }) {
  return (
    <nav aria-label={label} className="flex-1 overflow-y-auto px-3 py-4">
      <ul className="flex flex-col gap-1">
        {items.map(({ path, label: itemLabel, icon: Icon, end }) => (
          <li key={path}>
            <NavLink
              to={path}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-subtle text-brand-primary'
                    : 'text-carbon-300 hover:bg-carbon-800 hover:text-white',
                )
              }
            >
              <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
              {itemLabel}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
