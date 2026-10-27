import { BrandLogo } from './BrandLogo';

/** @deprecated Use BrandLogo. Kept so existing feature imports keep working. */
export function Logo({
  variant = 'full',
  className,
}: {
  variant?: 'full' | 'mark';
  className?: string;
}) {
  return (
    <BrandLogo variant={variant === 'mark' ? 'icon' : 'full'} size="sm" className={className} />
  );
}
