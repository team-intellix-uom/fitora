import { cn } from '@/lib/utils/cn';

import { memberInitials } from '../display';
import type { MemberSummary } from '../types';

interface MemberAvatarProps {
  member: Pick<MemberSummary, 'firstName' | 'lastName' | 'photoUrl'>;
  className?: string;
}

/** Photo, or initials when there is none. Decorative: the name is always shown next to it. */
export function MemberAvatar({ member, className }: MemberAvatarProps) {
  return member.photoUrl ? (
    <img
      src={member.photoUrl}
      alt=""
      className={cn('h-10 w-10 shrink-0 rounded-full object-cover', className)}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-sm font-semibold text-brand-primary',
        className,
      )}
    >
      {memberInitials(member)}
    </span>
  );
}
