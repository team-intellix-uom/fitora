import { variants } from './variants';

/** Figma badges.png: radius-8 tint with coloured text, caption size, no dot. */
export const badgeVariants = variants({
  base: 'inline-flex items-center justify-center rounded-lg px-2.5 py-0.5 text-caption font-medium',
  variants: {
    variant: {
      active: 'bg-success-subtle text-success',
      pending: 'bg-warning-subtle text-warning',
      expired: 'bg-danger-subtle text-danger',
      neutral: 'bg-page text-muted',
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
      {children}
    </span>
  );
}
