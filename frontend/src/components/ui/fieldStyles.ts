import { cn } from '@/lib/utils/cn';

/**
 * Shared look of single-line form fields (Input, Select, SearchField).
 * Figma: inputs.png / select.png / search-field.png — radius 8, border-strong, muted placeholder.
 * Focus, disabled and error states are not drawn in Figma; they follow the existing ring pattern.
 */
export function fieldClasses(invalid?: boolean, className?: string) {
  return cn(
    'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-carbon-900',
    'placeholder:text-muted',
    // derived: focus = 2px carbon outline (border + 1px ring), matching button.png focus
    'focus-visible:border-carbon-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-carbon-900 focus-visible:ring-offset-0',
    // derived: disabled = carbon-50 fill + muted text
    'disabled:cursor-not-allowed disabled:bg-carbon-50 disabled:text-muted',
    invalid && 'border-danger focus-visible:border-danger focus-visible:ring-danger',
    className,
  );
}
