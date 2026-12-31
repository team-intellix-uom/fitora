import { ChevronRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { PageHeader } from '@/components/common';
import { Card } from '@/components/ui';

const SECTIONS = [
  {
    title: 'Branches',
    description: 'Add branches, edit their contact details, and activate or deactivate them.',
    path: ROUTES.app.branches,
    icon: MapPin,
  },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Set up your gym." />
      <ul className="grid gap-4 md:grid-cols-2">
        {SECTIONS.map(({ title, description, path, icon: Icon }) => (
          <li key={path}>
            <Card className="relative flex items-start gap-4 p-5 hover:border-brand-primary">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-carbon-900">
                  {/* The link covers the whole card. */}
                  <Link to={path} className="after:absolute after:inset-0">
                    {title}
                  </Link>
                </h2>
                <p className="mt-1 text-sm text-muted">{description}</p>
              </div>
              <ChevronRight
                aria-hidden="true"
                className="h-5 w-5 shrink-0 self-center text-muted"
              />
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
