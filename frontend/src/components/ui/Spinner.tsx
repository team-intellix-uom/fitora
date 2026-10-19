import { cn } from '@/lib/utils/cn';

import { variants } from './variants';

const spinner = variants({
  base: 'inline-block animate-spin rounded-full border-2 border-current border-r-transparent',
  variants: {
    size: { sm: 'h-4 w-4', md: 'h-6 w-6', lg: 'h-10 w-10 border-[3px]' },
  },
  defaultVariants: { size: 'md' },
});

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  /** Accessible text announced to screen readers. */
  label?: string;
  /** Hide from assistive tech when a parent already announces loading (e.g. Button). */
  decorative?: boolean;
  className?: string;
}

export function Spinner({ size, label = 'Loading', decorative = false, className }: SpinnerProps) {
  if (decorative) {
    return <span aria-hidden="true" className={spinner({ size, className })} />;
  }
  return (
    <span role="status" className={cn('inline-flex items-center', className)}>
      <span aria-hidden="true" className={spinner({ size })} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
