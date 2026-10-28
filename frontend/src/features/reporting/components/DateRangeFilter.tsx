import { FormField, Input } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import {
  DATE_RANGES,
  DATE_RANGE_LABEL,
  useDashboardFilters,
  type DateRangePreset,
} from '../useDashboardFilters';

import { Select } from './Select';

export interface DateRangeFilterProps {
  className?: string;
}

/**
 * Today / Last 7 days / This month / Custom (two dates), in Asia/Colombo.
 * Reads and writes the URL, so it needs no props; read the result with
 * useDashboardFilters().filters.
 */
export function DateRangeFilter({ className }: DateRangeFilterProps) {
  const { range, custom, setRange, setCustomDate } = useDashboardFilters();

  return (
    <div className={cn('flex flex-wrap items-end gap-3', className)}>
      <FormField label="Date range" className="min-w-40">
        <Select value={range} onChange={(e) => setRange(e.target.value as DateRangePreset)}>
          {DATE_RANGES.map((preset) => (
            <option key={preset} value={preset}>
              {DATE_RANGE_LABEL[preset]}
            </option>
          ))}
        </Select>
      </FormField>
      {range === 'custom' && (
        <>
          <FormField label="From">
            <Input
              type="date"
              value={custom.from}
              max={custom.to || undefined}
              onChange={(e) => setCustomDate('from', e.target.value)}
            />
          </FormField>
          <FormField
            label="To"
            error={custom.invalid ? "'To' must be on or after 'From'" : undefined}
          >
            <Input
              type="date"
              value={custom.to}
              min={custom.from || undefined}
              onChange={(e) => setCustomDate('to', e.target.value)}
            />
          </FormField>
        </>
      )}
    </div>
  );
}
