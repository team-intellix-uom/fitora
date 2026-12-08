import { useState } from 'react';

import { cn } from '@/lib/utils/cn';

import { variants } from './variants';

/** Figma avatar.png: initials on brand-subtle. Circle shape is derived (Figma radius unset). */
const avatar = variants({
  base: 'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-brand-subtle font-semibold text-brand-primary-hover',
  variants: {
    size: { sm: 'h-8 w-8 text-caption', md: 'h-10 w-10 text-body', lg: 'h-12 w-12 text-base' },
  },
  defaultVariants: { size: 'md' },
});

export interface AvatarProps {
  /** Full name — used for the initials and the accessible label. */
  name: string;
  /** Photo URL. Falls back to initials if missing or it fails to load. */
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
  /** Hide from assistive tech when the name is already shown next to the avatar. */
  decorative?: boolean;
  className?: string;
}

/** "Ana Perera" → "AP", "madonna" → "M". */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export function Avatar({ name, src, size, decorative = false, className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && src !== failedSrc;

  if (showImage && src) {
    return (
      <img
        src={src}
        alt={decorative ? '' : name}
        aria-hidden={decorative || undefined}
        onError={() => setFailedSrc(src)}
        className={avatar({ size, className: cn('object-cover', className) })}
      />
    );
  }

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      className={avatar({ size, className })}
    >
      {initialsOf(name)}
    </span>
  );
}
