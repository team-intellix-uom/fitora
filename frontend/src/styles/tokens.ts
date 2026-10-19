/**
 * Fitora design tokens — the ONLY place colour hex values live.
 *
 * ⚠️ PLACEHOLDER VALUES. Names follow the Figma variables; the exact hex values
 * will be replaced from Figma via task P0-4. Change them here and nowhere else.
 */
export const colors = {
  /** neutral/carbon */
  carbon: {
    50: '#F6F6F7',
    100: '#E9EAEC',
    200: '#D3D5D9',
    300: '#B1B5BC',
    400: '#878D97',
    500: '#6B717C',
    600: '#555A63',
    700: '#43474E',
    800: '#2D3035',
    900: '#1C1E21',
    950: '#111214',
  },
  brand: {
    /** brand/primary — burnt orange */
    primary: '#D9531E',
    'primary-hover': '#BF4716',
    /** brand/subtle — pale orange */
    subtle: '#FDEDE4',
  },
  /** background/page — off-white */
  page: '#FAF8F6',
  /** background/surface — white */
  surface: '#FFFFFF',
  border: '#E4E2DF',
  /** muted text */
  muted: '#6B717C',
  success: { DEFAULT: '#1F8A4C', subtle: '#E3F4EA' },
  warning: { DEFAULT: '#B26B00', subtle: '#FFF3DC' },
  danger: { DEFAULT: '#C62828', subtle: '#FDE7E7', hover: '#A51F1F' },
  info: { DEFAULT: '#1D63C9', subtle: '#E3EDFB' },
} as const;

export const fonts = {
  sans: ['Inter', 'system-ui', 'sans-serif'],
  display: ['Poppins', 'Inter', 'system-ui', 'sans-serif'],
};
