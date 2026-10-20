import { cn } from '@/lib/utils/cn';

/** Figma node 3:4 — the "F" symbol (28 × 34). Standalone files: src/assets/logo*.svg. */
const MARK_PATH = 'M3 14C4 5 8 1 16 1H28L24 9H14C10 9 7 12 3 14ZM2 18L12 12H24L20 20H12L7 33H0L2 18Z';

/**
 * Fitora logo, drawn inline so its colours come from tokens. The wordmark is Poppins
 * ExtraBold (Figma 3:6) and follows `currentColor` (carbon by default), so it works on
 * dark backgrounds with e.g. `text-white`. Size it with a height class (`h-8`, `h-10`, …).
 */
export function Logo({
  variant = 'full',
  className,
}: {
  variant?: 'full' | 'mark';
  className?: string;
}) {
  if (variant === 'mark') {
    return (
      <svg
        viewBox="0 0 28 34"
        role="img"
        aria-label="Fitora"
        className={cn('h-8 w-auto shrink-0', className)}
      >
        <path d={MARK_PATH} className="fill-brand-primary" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 122 42"
      role="img"
      aria-label="Fitora"
      overflow="visible"
      className={cn('h-8 w-auto shrink-0 text-carbon-900', className)}
    >
      <path d={MARK_PATH} transform="translate(0 4)" className="fill-brand-primary" />
      <text x="36" y="31.5" fontSize="30" className="fill-current font-logo font-extrabold">
        fitora
      </text>
    </svg>
  );
}
