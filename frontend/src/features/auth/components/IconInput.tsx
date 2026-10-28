import type { LucideIcon } from 'lucide-react';
import { forwardRef } from 'react';

import { Input, type InputProps } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

/** Decorative icon at the left edge of a `relative` input wrapper (pair with `pl-10`). */
export function LeadingIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <Icon
      aria-hidden
      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-carbon-400"
    />
  );
}

export interface IconInputProps extends InputProps {
  icon: LucideIcon;
}

/** Input with a leading icon. Drop-in inside FormField: id, aria-* and `invalid` pass through. */
export const IconInput = forwardRef<HTMLInputElement, IconInputProps>(function IconInput(
  { icon, className, ...rest },
  ref,
) {
  return (
    <div className="relative">
      <LeadingIcon icon={icon} />
      <Input ref={ref} className={cn('h-11 pl-10', className)} {...rest} />
    </div>
  );
});
