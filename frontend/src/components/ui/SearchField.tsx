import { X } from 'lucide-react';
import { forwardRef, useImperativeHandle, useRef } from 'react';

import { cn } from '@/lib/utils/cn';

import { Input, type InputProps } from './Input';

type SearchLabel = { 'aria-label': string } | { 'aria-labelledby': string };

export type SearchFieldProps = Omit<InputProps, 'type'> &
  SearchLabel & {
    /** Shows a clear (×) button while the field has a value. */
    onClear?: () => void;
  };

/**
 * Search input (Figma search-field.png: plain field, placeholder only, no icon).
 * Controlled by the caller; debounce the value with `useDebounce` from `@/lib/hooks`.
 *
 *   <SearchField aria-label="Search members" value={q} onChange={(e) => setQ(e.target.value)}
 *     onClear={() => setQ('')} placeholder="Search members, classes, invoices..." />
 */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { onClear, className, value, ...rest },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);
  const showClear = Boolean(onClear) && value !== undefined && String(value) !== '';

  return (
    <div className="relative w-full">
      <Input
        ref={inputRef}
        type="search"
        value={value}
        className={cn(
          // one clear button only: hide the browser's own
          '[&::-webkit-search-cancel-button]:appearance-none',
          showClear && 'pr-9',
          className,
        )}
        {...rest}
      />
      {showClear && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onClear?.();
            inputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-carbon-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
    </div>
  );
});
