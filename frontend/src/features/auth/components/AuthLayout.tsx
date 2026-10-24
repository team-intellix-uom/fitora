import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

import { BrandPanel } from './BrandPanel';

/**
 * Dark styling for the shared form controls (FormField, Input, PasswordInput,
 * PasswordPolicyChecklist), which stay light on the in-app pages. Descendant
 * selectors outrank their own single-class colours; focus styles still win.
 */
const DARK_FORM = cn(
  '[&_label]:text-carbon-100',
  '[&_input]:bg-carbon-950/60 [&_input]:text-white [&_input::placeholder]:text-carbon-500',
  '[&_input:not([aria-invalid=true])]:border-carbon-700',
  '[&_.text-muted]:text-carbon-400 [&_[aria-pressed]:hover]:text-white',
  '[&_button]:ring-offset-carbon-900',
);

/** Page decoration: gradient, orange glows and a curved line. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-carbon-900 via-carbon-950 to-carbon-950" />
      <div className="absolute -bottom-48 -right-32 h-[36rem] w-[36rem] rounded-full bg-brand-primary/25 blur-3xl" />
      <div className="absolute -right-24 -top-32 h-80 w-80 rounded-full bg-brand-primary/15 blur-3xl" />
      <svg
        className="absolute inset-0 h-full w-full text-brand-primary"
        viewBox="0 0 1600 900"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d="M-20 760 C 60 700, 110 860, 210 800 S 380 760, 520 820"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.8"
        />
        <path
          d="M700 930 C 900 760, 1150 700, 1620 640"
          stroke="currentColor"
          strokeWidth="3"
          opacity="0.55"
        />
        <path d="M1380 -20 C 1480 60, 1560 120, 1620 140" stroke="currentColor" strokeWidth="2" />
      </svg>
    </div>
  );
}

/**
 * Layout of the public auth screens: brand panel + form card (card only on mobile).
 *
 * The router renders auth pages inside the app's narrow AuthLayout card (owned by
 * src/app), so this layout covers the viewport with a fixed layer instead of
 * replacing it. It deliberately renders no <main> or skip link: it sits inside the
 * app layout's <main id="main-content">, which already provides both.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-10 h-[100dvh] overflow-y-auto bg-carbon-950 text-carbon-100">
      <Backdrop />
      {/* Only on tall screens: on short ones the card reaches the top edge. */}
      <p className="absolute right-10 top-7 hidden text-sm text-carbon-400 xl:right-16 lg:[@media(min-height:760px)]:block">
        Stronger <span className="mx-2 text-brand-primary">•</span> Healthier{' '}
        <span className="mx-2 text-brand-primary">•</span> Together
      </p>
      {/* Sized to fit one screen down to ~1366x650; smaller viewports scroll. */}
      <div className="relative grid min-h-[100dvh] lg:grid-cols-[1.2fr_1fr]">
        <BrandPanel />
        <div className="flex items-center justify-center px-4 py-6 sm:px-6 lg:py-4 lg:pr-10 xl:pr-16">
          <div
            className={cn(
              'w-full max-w-md rounded-2xl border border-carbon-700/60 bg-carbon-900/80 px-5 py-5 shadow-2xl backdrop-blur sm:px-7',
              DARK_FORM,
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
