import { Link, type LinkProps } from 'react-router-dom';

import { cn } from '@/lib/utils/cn';

/** Text link for auth screens: brand colour with a visible keyboard focus ring. */
export function AuthLink({ className, ...rest }: LinkProps) {
  return (
    <Link
      className={cn(
        'rounded text-sm font-medium text-brand-primary hover:underline',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-carbon-900',
        className,
      )}
      {...rest}
    />
  );
}
