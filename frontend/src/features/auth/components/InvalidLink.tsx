import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { AuthHeading } from './AuthHeading';
import { FormAlert } from './FormAlert';

interface InvalidLinkProps {
  title: string;
  detail: ReactNode;
  actionHref: string;
  actionLabel: string;
}

/** Result card for a token link that cannot be used. */
export function InvalidLink({ title, detail, actionHref, actionLabel }: InvalidLinkProps) {
  return (
    <div className="flex flex-col gap-6">
      <AuthHeading title={title} />
      <FormAlert>{detail}</FormAlert>
      <Link
        to={actionHref}
        className="text-center text-sm font-medium text-brand-primary hover:underline"
      >
        {actionLabel}
      </Link>
    </div>
  );
}
