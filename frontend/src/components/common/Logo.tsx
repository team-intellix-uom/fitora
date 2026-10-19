import logoMarkUrl from '@/assets/logo-mark.svg';
import logoUrl from '@/assets/logo.svg';
import { cn } from '@/lib/utils/cn';

/** PLACEHOLDER artwork in src/assets — swap the SVGs when the Figma export lands. */
export function Logo({
  variant = 'full',
  className,
}: {
  variant?: 'full' | 'mark';
  className?: string;
}) {
  return (
    <img
      src={variant === 'full' ? logoUrl : logoMarkUrl}
      alt="Fitora"
      className={cn(variant === 'full' ? 'h-8 w-auto' : 'h-8 w-8', className)}
    />
  );
}
