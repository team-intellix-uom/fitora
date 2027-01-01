import { X } from 'lucide-react';
import { forwardRef, useId, useState, type KeyboardEvent } from 'react';
import { Controller, type Control, type FieldPathByValue, type FieldValues } from 'react-hook-form';

import { Input } from '@/components/ui';
import { isApiError } from '@/lib/api/errors';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils/cn';

import { useMemberSearchQuery } from '../api';
import type { MemberRef } from '../types';

export interface MemberPickerProps {
  value: MemberRef | null;
  onChange: (member: MemberRef | null) => void;
  placeholder?: string;
  /** Set by FormField. */
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
  invalid?: boolean;
  /** Used when the picker has no visible label (e.g. a filter bar). */
  'aria-label'?: string;
}

const memberLabel = (m: MemberRef) =>
  m.memberNumber ? `${m.fullName} · ${m.memberNumber}` : m.fullName;

/**
 * Member search combobox over GET /members?search (Module 4, docs/api/members.md).
 * Once a member is chosen it shows read-only with a clear button.
 */
// TODO(training): replace with Member 2's member picker once exported from @/features/members
// (docs/contracts.md request). Copy of memberships/components/MemberPicker.tsx.
export const MemberPicker = forwardRef<HTMLInputElement, MemberPickerProps>(function MemberPicker(
  { value, onChange, placeholder = 'Search name or member number', invalid, ...aria },
  ref,
) {
  const listId = useId();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = useDebounce(search, 250);
  const query = useMemberSearchQuery(term);
  const results = query.data ?? [];

  if (value)
    return (
      <div className="relative">
        <Input ref={ref} readOnly value={memberLabel(value)} invalid={invalid} {...aria} />
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`Clear member ${value.fullName}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-carbon-900"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    );

  function choose(member: MemberRef) {
    onChange(member);
    setSearch('');
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && open && results[active]) {
      event.preventDefault();
      choose(results[active]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && term.trim().length > 0;
  const activeOption = showList && results[active] ? `${listId}-${active}` : undefined;

  return (
    <div className="relative">
      <Input
        ref={ref}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption}
        autoComplete="off"
        placeholder={placeholder}
        value={search}
        invalid={invalid}
        onChange={(e) => {
          setSearch(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        {...aria}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-surface py-1 text-sm shadow-card"
        >
          {query.isFetching && results.length === 0 && (
            <li className="px-3 py-2 text-muted">Searching…</li>
          )}
          {query.isError && (
            <li className="px-3 py-2 text-muted">
              {isApiError(query.error) && query.error.status === 403
                ? "You don't have access to member search"
                : 'Could not search members'}
            </li>
          )}
          {!query.isFetching && !query.isError && results.length === 0 && (
            <li className="px-3 py-2 text-muted">No members found</li>
          )}
          {results.map((m, i) => (
            <li
              key={m.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              // mousedown, not click: keeps focus in the input so onBlur does not close first.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(m);
              }}
              className={cn(
                'flex cursor-pointer justify-between gap-3 px-3 py-2',
                i === active && 'bg-brand-subtle',
              )}
            >
              <span className="text-carbon-900">{m.fullName}</span>
              <span className="text-muted">{m.memberNumber}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

/**
 * MemberPicker bound to a form field; passes FormField's id/aria wiring through to the
 * input (a bare Controller child would drop it). `onPicked` runs after every change.
 */
export function MemberPickerField<T extends FieldValues>({
  control,
  name,
  onPicked,
  ...rest
}: {
  control: Control<T>;
  name: FieldPathByValue<T, MemberRef | null>;
  onPicked?: (member: MemberRef | null) => void;
} & Omit<MemberPickerProps, 'value' | 'onChange'>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <MemberPicker
          ref={field.ref}
          value={field.value}
          onChange={(m) => {
            field.onChange(m);
            onPicked?.(m);
          }}
          {...rest}
        />
      )}
    />
  );
}
