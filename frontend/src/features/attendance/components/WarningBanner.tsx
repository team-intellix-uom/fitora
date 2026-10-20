import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

interface WarningBannerProps {
  title: string;
  children?: ReactNode;
  className?: string;
}

/**
 * Amber attention banner.
 * TODO(Member 3: F8): replace with the shared WarningBanner from @/components/ui.
 */
export function WarningBanner({ title, children, className }: WarningBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-subtle px-4 py-3 text-sm text-warning',
        className,
      )}
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-carbon-800">{children}</div>}
      </div>
    </div>
  );
}
