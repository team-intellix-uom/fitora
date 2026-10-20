import { cn } from '@/lib/utils/cn';

import type { MemberSummary } from '../types';

const SIZES = { sm: 'h-9 w-9 text-xs', lg: 'h-20 w-20 text-xl' } as const;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] ?? ''}${parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : ''}`.toUpperCase();
}

/** Member photo, or their initials when there is none. */
export function MemberAvatar({
  member,
  size = 'sm',
  className,
}: {
  member: Pick<MemberSummary, 'fullName' | 'photoUrl'>;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const classes = cn('shrink-0 rounded-full object-cover', SIZES[size], className);
  if (member.photoUrl) {
    return <img src={member.photoUrl} alt={member.fullName} className={classes} />;
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        classes,
        'flex items-center justify-center bg-brand-subtle font-semibold text-brand-primary',
      )}
    >
      {initials(member.fullName)}
    </span>
  );
}
