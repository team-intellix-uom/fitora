import { UserX } from 'lucide-react';
import { useState } from 'react';

import { Button, EmptyState, FormField, Input, Skeleton } from '@/components/ui';
import type { UUID } from '@/lib/api/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

import { MEMBER_LOOKUP_MIN_LENGTH, useMemberLookupQuery } from '../api';

import { MemberAvatar } from './MemberAvatar';

interface MemberSearchProps {
  onCheckIn: (memberId: UUID) => void;
  disabled?: boolean;
}

/** Find a member without their card (forgot it, phone dead…) and check them in. */
export function MemberSearch({ onCheckIn, disabled }: MemberSearchProps) {
  const [query, setQuery] = useState('');
  const q = useDebounce(query.trim(), 300);
  const lookup = useMemberLookupQuery(q);
  const tooShort = q.length < MEMBER_LOOKUP_MIN_LENGTH;

  return (
    <div className="flex flex-col gap-3">
      <FormField label="Search member" hint="Name, member number (MEM-…) or phone">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          className="h-12 text-base"
        />
      </FormField>

      {tooShort ? null : lookup.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Searching members">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : lookup.isError ? (
        <p role="alert" className="text-sm text-danger">
          Search failed.{' '}
          <button type="button" className="underline" onClick={() => void lookup.refetch()}>
            Try again
          </button>
        </p>
      ) : lookup.data.length === 0 ? (
        <EmptyState
          icon={UserX}
          title="No members found"
          description="Check the spelling, or search by member number or phone."
        />
      ) : (
        <ul
          aria-label="Search results"
          className="divide-y divide-border rounded-xl border border-border"
        >
          {lookup.data.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <MemberAvatar member={m} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-carbon-900">{m.fullName}</p>
                <p className="truncate text-xs text-muted">
                  {m.memberNumber}
                  {m.phone ? ` · ${m.phone}` : ''}
                </p>
              </div>
              <Button
                size="md"
                disabled={disabled}
                aria-label={`Check in ${m.fullName}`}
                onClick={() => onCheckIn(m.id)}
              >
                Check in
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
