import { colors } from './tokens';

/** WCAG 2.x relative luminance of a `#RRGGBB` token. */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [16, 8, 0].map((shift) => {
    const v = ((n >> shift) & 255) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const white = colors.surface;

/**
 * Text pairs used in the UI kit — body-size text needs 4.5:1 (WCAG 1.4.3 AA).
 * Figma brand/primary is only 4.23:1 on page and 4.16:1 on brand-subtle, so small
 * brand-coloured text uses brand-primary-hover (see docs/design/README.md).
 */
const TEXT: [name: string, fg: string, bg: string][] = [
  ['body text on page', colors.carbon[900], colors.page],
  ['body text on surface', colors.carbon[900], colors.surface],
  ['muted text on page (Badge neutral, captions)', colors.muted, colors.page],
  ['muted text on surface', colors.muted, colors.surface],
  ['muted text on disabled field', colors.muted, colors.carbon[50]],
  ['primary Button label', white, colors.brand.primary],
  ['primary Button label (hover)', white, colors.brand['primary-hover']],
  ['destructive Button label', white, colors.danger.DEFAULT],
  ['destructive Button label (hover)', white, colors.danger.hover],
  ['brand text on page (active Tab, tertiary Button)', colors.brand['primary-hover'], colors.page],
  ['brand text on surface', colors.brand['primary-hover'], colors.surface],
  [
    'brand text on brand-subtle (Avatar, tertiary hover)',
    colors.brand['primary-hover'],
    colors.brand.subtle,
  ],
  [
    'success on success-subtle (Badge, Toast, Banner)',
    colors.success.DEFAULT,
    colors.success.subtle,
  ],
  ['warning on warning-subtle', colors.warning.DEFAULT, colors.warning.subtle],
  ['danger on danger-subtle', colors.danger.DEFAULT, colors.danger.subtle],
  ['info on info-subtle', colors.info.DEFAULT, colors.info.subtle],
  ['success on surface (KpiCard delta)', colors.success.DEFAULT, colors.surface],
  ['danger on surface (KpiCard delta, error text)', colors.danger.DEFAULT, colors.surface],
];

/** Non-text pairs — control boundaries, focus indicators and icons need 3:1 (WCAG 1.4.11 AA). */
const NON_TEXT: [name: string, fg: string, bg: string][] = [
  ['field outline on surface', colors['border-strong'], colors.surface],
  ['field outline on page', colors['border-strong'], colors.page],
  ['focus ring on page', colors.carbon[900], colors.page],
  ['focus ring on surface', colors.carbon[900], colors.surface],
  ['checked Checkbox / Switch on surface', colors.brand.primary, colors.surface],
  ['brand icon on brand-subtle (icon chips)', colors.brand.primary, colors.brand.subtle],
];

describe('token contrast (WCAG AA)', () => {
  it.each(TEXT)('%s ≥ 4.5:1', (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(NON_TEXT)('%s ≥ 3:1', (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
