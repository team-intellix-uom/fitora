import { variants } from './variants';

export const badgeVariants = variants({
  base: 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
  variants: {
    variant: {
      active: 'bg-success-subtle text-success',
      pending: 'bg-warning-subtle text-warning',
      expired: 'bg-danger-subtle text-danger',
      neutral: 'bg-carbon-100 text-carbon-700',
    },
  },
  defaultVariants: { variant: 'neutral' },
});

export type BadgeVariant = 'active' | 'pending' | 'expired' | 'neutral';

export interface BadgeProps {
  variant?: BadgeVariant;
  /**
   * Status text is REQUIRED — colour alone must never carry meaning (WCAG 1.4.1).
   */
  children: string;
  className?: string;
}

export function Badge({ variant = 'neutral', children, className }: BadgeProps) {
  return (
    <span className={badgeVariants({ variant, className })} data-variant={variant}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
