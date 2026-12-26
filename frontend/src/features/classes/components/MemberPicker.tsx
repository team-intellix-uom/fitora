import { X } from 'lucide-react';
import { forwardRef, useId, useState, type KeyboardEvent } from 'react';

import { Input } from '@/components/ui';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils/cn';

import { useMemberSearchQuery } from '../api';
import type { MemberRef } from '../types';

export interface MemberPickerProps {
  value: MemberRef | null;
  onChange: (member: MemberRef | null) => void;
  /** The rest is set by FormField. */
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
  invalid?: boolean;
}

/**
 * Member search combobox over GET /members. Results open below the field in the normal
 * flow (not floating), so a dialog never clips them.
 */
// TODO(classes): replace with a shared member picker once @/features/members exports one.
export const MemberPicker = forwardRef<HTMLInputElement, MemberPickerProps>(function MemberPicker(
  { value, onChange, ...field },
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
        <Input ref={ref} readOnly value={`${value.fullName} · ${value.memberNumber}`} {...field} />
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`Clear member ${value.fullName}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-carbon-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900"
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

  const showList = open && term.trim().length > 0;
  const activeMember = showList ? results[active] : undefined;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.max(0, Math.min(i + 1, results.length - 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && activeMember) {
      event.preventDefault();
      choose(activeMember);
    } else if (event.key === 'Escape' && showList) {
      event.stopPropagation(); // close the list, not the dialog around it
      setOpen(false);
    }
  }

  const message = query.isError
    ? 'Could not search members'
    : query.isPending
      ? 'Searching…'
      : 'No members found in this branch';

  return (
    <div>
      <Input
        ref={ref}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeMember && `${listId}-${active}`}
        autoComplete="off"
        placeholder="Search name or member number"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        {...field}
      />
      {showList && results.length === 0 && (
        <p role="status" className="px-3 py-2 text-sm text-muted">
          {message}
        </p>
      )}
      <ul
        id={listId}
        role="listbox"
        aria-label="Members"
        hidden={!showList || results.length === 0}
        className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-surface py-1 text-sm"
      >
        {results.map((m, i) => (
          <li
            key={m.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            tabIndex={-1}
            // mousedown, not click: keeps focus in the field.
            onMouseDown={(e) => {
              e.preventDefault();
              choose(m);
            }}
            className={cn(
              'flex cursor-pointer justify-between gap-3 px-3 py-2 hover:bg-carbon-50',
              i === active && 'bg-brand-subtle',
            )}
          >
            <span className="text-carbon-900">{m.fullName}</span>
            <span className="text-muted">{m.memberNumber}</span>
          </li>
        ))}
      </ul>
    </div>
  );
});
