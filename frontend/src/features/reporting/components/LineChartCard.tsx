import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { formatMetricValue } from '../metricFormat';

import { ChartCardShell, type ChartCardProps } from './ChartCard';
import { CHART_THEME, formatSeriesX, formatTick, seriesColor, toChartRows } from './chartTheme';

export type LineChartCardProps = ChartCardProps;

/** A trend over time (e.g. revenue per day) in a card. */
export function LineChartCard({ height = 240, ...props }: LineChartCardProps) {
  const { series, unit } = props;

  return (
    <ChartCardShell {...props} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={toChartRows(series)} margin={{ top: 8, left: 8, right: 8 }}>
          <CartesianGrid vertical={false} stroke={CHART_THEME.grid} />
          <XAxis
            dataKey="x"
            tickFormatter={formatSeriesX}
            tickLine={false}
            axisLine={{ stroke: CHART_THEME.axis }}
            tick={CHART_THEME.tick}
            interval="preserveStartEnd"
            minTickGap={16}
          />
          <YAxis
            tickFormatter={(v: number) => formatTick(v, unit)}
            tickLine={false}
            axisLine={false}
            tick={CHART_THEME.tick}
            width={64}
          />
          <Tooltip
            formatter={(value) => formatMetricValue(Number(value), unit)}
            labelFormatter={(label) => (typeof label === 'string' ? formatSeriesX(label) : label)}
            contentStyle={CHART_THEME.tooltip.contentStyle}
            labelStyle={CHART_THEME.tooltip.labelStyle}
          />
          {series.length > 1 && (
            <Legend
              verticalAlign="top"
              align="right"
              iconSize={10}
              wrapperStyle={CHART_THEME.legend}
            />
          )}
          {series.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={seriesColor(i)}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCardShell>
  );
}
