import { cn } from '@/lib/utils/cn';

import { CLASS_COLOR_CLASSES, CLASS_COLOR_LABEL } from '../labels';
import type { ClassColor } from '../types';

export interface ClassColorSwatchProps {
  color: ClassColor;
  className?: string;
}

/** Coloured dot of a class type; the colour name is read out for screen readers. */
export function ClassColorSwatch({ color, className }: ClassColorSwatchProps) {
  return (
    <span
      role="img"
      aria-label={`${CLASS_COLOR_LABEL[color]} colour`}
      className={cn(
        'inline-block h-3 w-3 shrink-0 rounded-full',
        CLASS_COLOR_CLASSES[color].swatch,
        className,
      )}
    />
  );
}
