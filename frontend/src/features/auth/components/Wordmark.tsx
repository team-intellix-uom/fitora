import { Logo } from '@/components/common';
import { cn } from '@/lib/utils/cn';

/**
 * Logo mark + light "Fitora" text for the dark auth screens (the full logo.svg
 * has dark text). The mark's alt text names the brand, so the text is hidden.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <Logo variant="mark" className="h-10 w-10" />
      <span aria-hidden className="font-display text-2xl font-bold text-white">
        Fitora
      </span>
    </div>
  );
}
