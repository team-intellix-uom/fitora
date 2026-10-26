import type { ReactNode } from 'react';

import { AuthHeading } from './AuthHeading';
import { AuthLink } from './AuthLink';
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
      <AuthLink to={actionHref} className="self-center">
        {actionLabel}
      </AuthLink>
    </div>
  );
}
