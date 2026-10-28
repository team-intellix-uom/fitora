import { useState } from 'react';

import { cn } from '@/lib/utils/cn';

import type { SeriesPoint } from '../../../types';

/**
 * Temporary bar chart in plain HTML (Recharts is not installed).
 * TODO(M5-4 PR2) replace with shared components (chart cards).
 *
 * One series: grey bars with the highest one in brand orange (as in the Figma).
 * Two series: grouped bars in brand orange and blue, with a legend. That pair
 * passes the dataviz palette validator (CVD ΔE 19, contrast >= 3:1).
 */

/** Fixed series order; never cycled. */
const SERIES_COLORS = ['#D9531E', '#3A6EA5'] as const;
const SINGLE_COLOR = '#B1B5BC'; // carbon-300
const SINGLE_HIGHLIGHT = '#D9531E'; // brand/primary

export interface BarSeries {
  key: string;
  label: string;
  points: SeriesPoint[];
}

interface BarChartProps {
  /** One or two series sharing the same x values. */
  series: BarSeries[];
  formatValue: (y: number) => string;
  /** Short form for the y-axis ticks. Defaults to formatValue. */
  formatTick?: (y: number) => string;
  formatX?: (x: string) => string;
  /** Accessible name, e.g. "Revenue per day". */
  label: string;
  height?: number;
}

/** 0 → 1, 87 → 100, 96_000 → 100_000, 1_240_000 → 1_500_000. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.5, 2, 2.5, 5, 10].find((s) => s * magnitude >= value) ?? 10;
  return step * magnitude;
}

/** Show about `target` x labels, evenly spaced, always the last one. */
function showXLabel(index: number, count: number, target = 8): boolean {
  const every = Math.max(1, Math.ceil(count / target));
  return index === count - 1 || (index % every === 0 && count - 1 - index >= every / 2);
}

export function BarChart({
  series,
  formatValue,
  formatTick = formatValue,
  formatX = (x) => x,
  label,
  height = 200,
}: BarChartProps) {
  const [active, setActive] = useState<number | null>(null);

  const xs = series[0]?.points.map((p) => p.x) ?? [];
  const yAt = (s: BarSeries, i: number) => s.points[i]?.y ?? 0;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.points.map((p) => p.y))));
  const single = series.length === 1;
  // Index of the highest bar (first one on a tie); only highlighted for one series.
  const values = single ? (series[0]?.points.map((p) => p.y) ?? []) : [];
  const peak = values.length ? values.indexOf(Math.max(...values)) : -1;
  const ticks = [max, max / 2, 0];

  return (
    <figure aria-label={label} className="m-0">
      {!single && (
        <ul className="mb-3 flex flex-wrap gap-4 text-xs text-muted" aria-label="Legend">
          {series.map((s, i) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: SERIES_COLORS[i] }}
              />
              {s.label}
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2" aria-hidden="true">
        {/* y-axis ticks */}
        <div
          className="flex flex-col justify-between text-right text-[11px] text-muted"
          style={{ height }}
        >
          {ticks.map((t) => (
            <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">
              {formatTick(t)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height }}>
            {/* recessive grid */}
            {ticks.map((t) => (
              <div
                key={t}
                className={cn(
                  'absolute inset-x-0 border-t',
                  t === 0 ? 'border-carbon-300' : 'border-carbon-100',
                )}
                style={{ bottom: `${(t / max) * 100}%` }}
              />
            ))}

            <div className="absolute inset-0 flex items-end gap-[2px]">
              {xs.map((x, i) => (
                <div
                  key={x}
                  className="relative flex h-full flex-1 items-end justify-center gap-[2px] px-[8%]"
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                >
                  {series.map((s, si) => {
                    const y = yAt(s, i);
                    const color = single
                      ? i === peak
                        ? SINGLE_HIGHLIGHT
                        : SINGLE_COLOR
                      : SERIES_COLORS[si];
                    return (
                      <div
                        key={s.key}
                        className={cn(
                          'w-full max-w-12 rounded-t transition-opacity',
                          active !== null && active !== i && 'opacity-50',
                        )}
                        style={{
                          height: `${(y / max) * 100}%`,
                          minHeight: y > 0 ? 2 : 0,
                          backgroundColor: color,
                        }}
                      />
                    );
                  })}

                  {active === i && (
                    <div className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs shadow-card">
                      <p className="font-medium text-carbon-900">{formatX(x)}</p>
                      {series.map((s) => (
                        <p key={s.key} className="text-muted">
                          {single ? '' : `${s.label}: `}
                          <span className="font-medium text-carbon-900">
                            {formatValue(yAt(s, i))}
                          </span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* x labels */}
          <div className="mt-2 flex gap-[2px] text-[11px] text-muted">
            {xs.map((x, i) => (
              <span key={x} className="flex-1 truncate text-center">
                {showXLabel(i, xs.length) ? formatX(x) : ''}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* table view for screen readers */}
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {xs.map((x, i) => (
            <tr key={x}>
              <th scope="row">{formatX(x)}</th>
              {series.map((s) => (
                <td key={s.key}>{formatValue(yAt(s, i))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
