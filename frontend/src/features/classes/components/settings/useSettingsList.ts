import { useState } from 'react';

import { useDebounce } from '@/lib/hooks/useDebounce';

import type { SettingsListParams } from '../../types';

export const SETTINGS_PAGE_SIZE = 10;

export const STATUS_FILTERS = ['ALL', 'ACTIVE', 'INACTIVE'] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export const STATUS_FILTER_LABEL: Record<StatusFilter, string> = {
  ALL: 'Active and inactive',
  ACTIVE: 'Active only',
  INACTIVE: 'Inactive only',
};

const ACTIVE_PARAM: Record<StatusFilter, boolean | undefined> = {
  ALL: undefined,
  ACTIVE: true,
  INACTIVE: false,
};

/** Search, status filter and page of one settings list. */
export function useSettingsList() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(0);
  const term = useDebounce(search, 300).trim();

  const params: SettingsListParams = {
    search: term || undefined,
    active: ACTIVE_PARAM[status],
    page,
    size: SETTINGS_PAGE_SIZE,
  };

  return {
    search,
    setSearch: (value: string) => {
      setSearch(value);
      setPage(0);
    },
    status,
    setStatus: (value: StatusFilter) => {
      setStatus(value);
      setPage(0);
    },
    setPage,
    params,
    filtered: !!term || status !== 'ALL',
    clear: () => {
      setSearch('');
      setStatus('ALL');
      setPage(0);
    },
  };
}

export type SettingsList = ReturnType<typeof useSettingsList>;
