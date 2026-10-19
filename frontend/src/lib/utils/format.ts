const lkrFormatter = new Intl.NumberFormat('en-LK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * formatLKR(12500) -> "LKR 12,500.00".
 * The "LKR " prefix is explicit so output does not depend on the runtime's ICU data.
 */
export function formatLKR(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  return `${sign}LKR ${lkrFormatter.format(Math.abs(amount))}`;
}

export function formatNumber(value: number | null | undefined, maximumFractionDigits = 0): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-LK', { maximumFractionDigits }).format(value);
}

/** formatPercent(0.125) -> "12.5%". Input is a ratio (0–1). */
export function formatPercent(ratio: number | null | undefined, maximumFractionDigits = 1): string {
  if (ratio == null || Number.isNaN(ratio)) return '—';
  return new Intl.NumberFormat('en-LK', { style: 'percent', maximumFractionDigits }).format(ratio);
}
