/**
 * Fitora design tokens — the ONLY place colour hex values live.
 *
 * Source: Figma file pbi3CGmDFdC4E1tv29oFtP, page "01 Foundations & Components".
 * Raw responses are in docs/design/tokens.json — read them there instead of calling Figma.
 *   [figma]   exact Figma variable (name in brackets)
 *   derived:  not a Figma variable; how the value was obtained is noted
 *   TODO(figma): not in any frame fetched so far — still a placeholder
 */
export const colors = {
  /** neutral/carbon — `carbon` / `carbon-900` is the Figma value; the rest of the scale is derived. */
  carbon: {
    DEFAULT: '#202124', // [figma] neutral/carbon, text/primary
    50: '#F6F6F7', // derived: neutral tint for hover/disabled fills
    100: '#E9EAEC', // derived
    200: '#D3D5D9', // derived
    300: '#B1B5BC', // derived
    400: '#878D97', // derived
    500: '#686B70', // [figma] text/secondary
    600: '#55585D', // derived: between 500 and 700
    700: '#43464B', // derived
    800: '#2E3034', // derived
    900: '#202124', // [figma] neutral/carbon
    950: '#121315', // derived: carbon darkened for overlays
  },
  brand: {
    /** brand/primary — burnt orange */
    primary: '#C4511F', // [figma] brand/primary
    'primary-hover': '#A64018', // [figma png] button.png, primary hover
    /** brand/subtle — pale orange */
    subtle: '#FFF0E8', // [figma] brand/subtle
  },
  /** background/page — off-white */
  page: '#F5F5F3', // [figma] background/page
  /** background/surface — white */
  surface: '#FFFFFF', // [figma] background/surface
  border: '#E3E3E0', // [figma] border/default — cards, dividers, secondary buttons
  /** Form-control outline (Input, Select, SearchField, unchecked Checkbox, Switch off). */
  'border-strong': '#85878B', // [figma png] search-field.png / select.png field outline (darkest edge pixel)
  /** Secondary text — same value as carbon-500. */
  muted: '#686B70', // [figma] text/secondary
  success: {
    DEFAULT: '#216746', // [figma] status/success
    subtle: '#EAF5EE', // [figma] status/success-bg
  },
  warning: {
    DEFAULT: '#81520A', // [figma png] badges.png, Pending text (darkest glyph pixel)
    subtle: '#FFF5D9', // [figma png] badges.png, Pending background
  },
  danger: {
    DEFAULT: '#B42318', // [figma png] button.png, destructive fill (also Expired badge text)
    subtle: '#FEECEB', // [figma png] badges.png, Expired background
    hover: '#9B1E15', // derived: danger × 0.86 (button.png shows no distinct destructive hover)
  },
  info: { DEFAULT: '#1D63C9', subtle: '#E3EDFB' }, // TODO(figma): no Info badge/frame exported yet
} as const;

/** Inter for all UI text (Figma "Fitora/*" text styles); Poppins ExtraBold only for the logo wordmark. */
export const fonts = {
  sans: ['Inter', 'system-ui', 'sans-serif'],
  /** Headings — Figma uses Inter for Display/Heading/Section. */
  display: ['Inter', 'system-ui', 'sans-serif'],
  /** Logo wordmark only (Poppins ExtraBold 800). */
  logo: ['Poppins', 'Inter', 'system-ui', 'sans-serif'],
};

/** Figma text styles "Fitora/*" — all use line-height 1.4. Weight is applied with font-* utilities. */
export const fontSize = {
  display: ['48px', { lineHeight: '1.4', fontWeight: '700' }], // Fitora/Display
  heading: ['28px', { lineHeight: '1.4', fontWeight: '700' }], // Fitora/Heading
  section: ['20px', { lineHeight: '1.4', fontWeight: '600' }], // Fitora/Section
  body: ['14px', { lineHeight: '1.4' }], // Fitora/Body (Fitora/Label = body + font-semibold)
  caption: ['12px', { lineHeight: '1.4' }], // Fitora/Caption
} satisfies Record<string, [string, { lineHeight: string; fontWeight?: string }]>;

/** Figma radius-8 / radius-12 (match Tailwind's rounded-lg / rounded-xl). */
export const borderRadius = { 8: '8px', 12: '12px' };

/** `rgb(r g b / alpha)` from a token hex, so derived colours never repeat a hex literal. */
export function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alpha})`;
}

export const boxShadow = {
  card: `0 1px 2px 0 ${withAlpha(colors.carbon[900], 0.06)}, 0 1px 3px 0 ${withAlpha(colors.carbon[900], 0.08)}`,
  overlay: `0 8px 24px -4px ${withAlpha(colors.carbon[900], 0.16)}, 0 2px 6px 0 ${withAlpha(colors.carbon[900], 0.08)}`,
};
