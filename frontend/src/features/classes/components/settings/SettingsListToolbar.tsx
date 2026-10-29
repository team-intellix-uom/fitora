import { useState } from 'react';

import {
  Button,
  FilterButton,
  FilterDrawer,
  FormField,
  SearchField,
  Select,
} from '@/components/ui';

import {
  STATUS_FILTER_LABEL,
  STATUS_FILTERS,
  type SettingsList,
  type StatusFilter,
} from './useSettingsList';

export interface SettingsListToolbarProps {
  list: SettingsList;
  /** Plural noun, e.g. "rooms". */
  noun: string;
}

/** Search field + status filter drawer shared by the rooms and class types lists. */
export function SettingsListToolbar({ list, noun }: SettingsListToolbarProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<StatusFilter>(list.status);

  return (
    <>
      <div className="w-full sm:max-w-sm sm:flex-1">
        <SearchField
          aria-label={`Search ${noun}`}
          placeholder={`Search ${noun} by name`}
          value={list.search}
          onChange={(e) => list.setSearch(e.target.value)}
          onClear={() => list.setSearch('')}
        />
      </div>
      <FilterButton
        activeCount={list.status === 'ALL' ? 0 : 1}
        onClick={() => {
          setDraft(list.status);
          setOpen(true);
        }}
      />
      {list.filtered && (
        <Button variant="tertiary" onClick={list.clear}>
          Clear all
        </Button>
      )}
      <FilterDrawer
        open={open}
        onClose={() => setOpen(false)}
        title={`Filter ${noun}`}
        onApply={() => {
          list.setStatus(draft);
          setOpen(false);
        }}
        onReset={() => setDraft('ALL')}
      >
        <FormField label="Status">
          <Select value={draft} onChange={(e) => setDraft(e.target.value as StatusFilter)}>
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                {STATUS_FILTER_LABEL[s]}
              </option>
            ))}
          </Select>
        </FormField>
      </FilterDrawer>
    </>
  );
}
