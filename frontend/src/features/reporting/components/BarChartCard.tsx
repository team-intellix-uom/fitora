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

import { formatMetricValue } from '../metricFormat';

import { ChartCardShell, type ChartCardProps } from './ChartCard';
import { CHART_THEME, formatSeriesX, formatTick, seriesColor, toChartRows } from './chartTheme';

export type BarChartCardProps = ChartCardProps;

/** Amounts per period or category (e.g. check-ins by hour) in a card. */
export function BarChartCard({ height = 240, ...props }: BarChartCardProps) {
  const { series, unit } = props;

  return (
    <ChartCardShell {...props} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={toChartRows(series)}
          barGap={2}
          barCategoryGap="20%"
          margin={{ top: 8, left: 8, right: 8 }}
        >
          <CartesianGrid vertical={false} stroke={CHART_THEME.grid} />
          <XAxis
            dataKey="x"
            tickFormatter={formatSeriesX}
            tickLine={false}
            axisLine={{ stroke: CHART_THEME.axis }}
            tick={CHART_THEME.tick}
            interval="preserveStartEnd"
            minTickGap={8}
          />
          <YAxis
            tickFormatter={(v: number) => formatTick(v, unit)}
            tickLine={false}
            axisLine={false}
            tick={CHART_THEME.tick}
            width={64}
          />
          <Tooltip
            cursor={{ fill: CHART_THEME.cursor }}
            formatter={(value) => formatMetricValue(Number(value), unit)}
            labelFormatter={(label) => (typeof label === 'string' ? formatSeriesX(label) : label)}
            contentStyle={CHART_THEME.tooltip.contentStyle}
            labelStyle={CHART_THEME.tooltip.labelStyle}
          />
          {series.length > 1 && (
            <Legend
              verticalAlign="top"
              align="right"
              iconType="square"
              iconSize={10}
              wrapperStyle={CHART_THEME.legend}
            />
          )}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={seriesColor(i)}
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCardShell>
  );
}
