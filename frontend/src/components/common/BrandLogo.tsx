import iconPng from '@/assets/brand/fitora-icon.png';
import iconWebp from '@/assets/brand/fitora-icon.webp';
import wordmarkDarkPng from '@/assets/brand/fitora-wordmark-dark.png';
import wordmarkDarkWebp from '@/assets/brand/fitora-wordmark-dark.webp';
import wordmarkLightPng from '@/assets/brand/fitora-wordmark-light.png';
import wordmarkLightWebp from '@/assets/brand/fitora-wordmark-light.webp';
import { cn } from '@/lib/utils/cn';

export type BrandLogoVariant = 'icon' | 'wordmark' | 'full';
/** `dark` = black wordmark for light backgrounds; `light` = white wordmark for dark backgrounds. */
export type BrandLogoTone = 'dark' | 'light';
export type BrandLogoSize = 'sm' | 'md' | 'lg';

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  tone?: BrandLogoTone;
  size?: BrandLogoSize;
  className?: string;
}

// Optimised artwork (sources in docs/design/brand); intrinsic sizes avoid layout shift.
const ICON = { png: iconPng, webp: iconWebp, width: 256, height: 256 };
const WORDMARK = {
  dark: { png: wordmarkDarkPng, webp: wordmarkDarkWebp, width: 480, height: 145 },
  light: { png: wordmarkLightPng, webp: wordmarkLightWebp, width: 480, height: 146 },
};

const ICON_SIZE: Record<BrandLogoSize, string> = { sm: 'h-6 w-6', md: 'h-8 w-8', lg: 'h-10 w-10' };
const WORDMARK_SIZE: Record<BrandLogoSize, string> = { sm: 'h-4', md: 'h-5', lg: 'h-7' };

interface BrandImageProps {
  image: { png: string; webp: string; width: number; height: number };
  alt: string;
  className: string;
}

function BrandImage({ image, alt, className }: BrandImageProps) {
  return (
    <picture className="contents">
      <source srcSet={image.webp} type="image/webp" />
      <img
        src={image.png}
        alt={alt}
        width={image.width}
        height={image.height}
        decoding="async"
        className={className}
      />
    </picture>
  );
}

/**
 * The fitora logo. `full` shows the icon beside the wordmark; the icon is then
 * decorative so screen readers hear "fitora" once.
 */
export function BrandLogo({
  variant = 'full',
  tone = 'dark',
  size = 'md',
  className,
}: BrandLogoProps) {
  if (variant === 'icon') {
    return <BrandImage image={ICON} alt="fitora" className={cn(ICON_SIZE[size], className)} />;
  }

  const wordmark = (
    <BrandImage
      image={WORDMARK[tone]}
      alt="fitora"
      className={cn(WORDMARK_SIZE[size], 'w-auto', variant === 'wordmark' && className)}
    />
  );
  if (variant === 'wordmark') return wordmark;

  return (
    <span className={cn('inline-flex shrink-0 items-center gap-2', className)}>
      <BrandImage image={ICON} alt="" className={ICON_SIZE[size]} />
      {wordmark}
    </span>
  );
}
