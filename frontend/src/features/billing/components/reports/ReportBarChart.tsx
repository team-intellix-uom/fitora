import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { colors } from '@/styles/tokens';

/**
 * Bar chart for billing reports (Recharts). Colours come from the design tokens:
 * one series uses brand orange; two series use brand orange then info blue, in
 * that fixed order (checked with the dataviz palette validator: CVD ΔE 26,
 * ≥ 3:1 contrast). Every report also shows its numbers in a table, so the chart
 * is never the only way to read them.
 */
const SERIES_COLORS = [colors.brand.primary, colors.info.DEFAULT] as const;

export interface BarSeries<K extends string> {
  key: K;
  label: string;
}

export type BarDatum<K extends string> = Record<K, number> & { label: string };

export interface ReportBarChartProps<K extends string> {
  /** Accessible name of the chart. */
  title: string;
  data: BarDatum<K>[];
  /** One or two series; colour follows the order given. */
  series: readonly BarSeries<K>[];
  formatValue: (value: number) => string;
  height?: number;
}

const compact = new Intl.NumberFormat('en-LK', { notation: 'compact', maximumFractionDigits: 1 });

export function ReportBarChart<K extends string>({
  title,
  data,
  series,
  formatValue,
  height = 280,
}: ReportBarChartProps<K>) {
  return (
    <figure aria-label={title} className="m-0 print:break-inside-avoid">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} barGap={2} barCategoryGap="20%" margin={{ left: 8, right: 8 }}>
          <CartesianGrid vertical={false} stroke={colors.carbon[100]} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: colors.carbon[200] }}
            tick={{ fill: colors.muted, fontSize: 12 }}
            interval="preserveStartEnd"
            minTickGap={8}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: colors.muted, fontSize: 12 }}
            tickFormatter={(v: number) => compact.format(v)}
            width={48}
          />
          <Tooltip
            cursor={{ fill: colors.carbon[50] }}
            formatter={(value) => formatValue(Number(value))}
            contentStyle={{ borderColor: colors.border, borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: colors.carbon[900], fontWeight: 600 }}
          />
          {series.length > 1 && (
            <Legend
              verticalAlign="top"
              align="right"
              iconType="square"
              iconSize={10}
              wrapperStyle={{ fontSize: 12, color: colors.carbon[700] }}
            />
          )}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={SERIES_COLORS[i]}
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
