import type { Config } from 'tailwindcss';

import { colors, fonts } from './src/styles/tokens';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors,
      fontFamily: fonts,
      spacing: { sidebar: '240px' },
      maxWidth: { content: '1280px' },
      boxShadow: {
        card: '0 1px 2px 0 rgb(17 18 20 / 0.06), 0 1px 3px 0 rgb(17 18 20 / 0.08)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-in-left': { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'slide-in-left': 'slide-in-left 200ms ease-out',
      },
    },
  },
  plugins: [],
} satisfies Config;
