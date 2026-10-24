import { cn } from '@/lib/utils/cn';

import iconUrl from '../assets/fitora-icon.png';
import wordmarkUrl from '../assets/fitora-wordmark.png';

/**
 * Fitora icon + white "fitora" wordmark for the dark auth screens. The icon is
 * decorative and the wordmark's alt text names the brand, so it is read once.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <img src={iconUrl} alt="" width={40} height={40} className="h-10 w-10" />
      <img src={wordmarkUrl} alt="Fitora" width={86} height={26} className="h-[26px] w-auto" />
    </div>
  );
}
