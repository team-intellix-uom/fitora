import { Suspense, type CSSProperties } from 'react';
import { Outlet, useMatch } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { RouteLoader } from '@/components/common';
import { cn } from '@/lib/utils/cn';

import heroUrl from '../assets/login-hero.webp';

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

/**
 * Decorative hero photo, lg+ only. The URL sits in a CSS variable and is used as
 * background-image only inside the lg media query, so smaller screens never
 * download it. The overlay keeps text over it at 4.5:1 or better even over the
 * photo's brightest (window) pixels: ~92% carbon-950 under the brand copy, and
 * ~82% under the card, whose own carbon-900/80 fill sits on top of that.
 */
function HeroPhoto() {
  return (
    <>
      <div
        className="absolute inset-0 hidden bg-cover bg-center lg:block lg:bg-[image:var(--auth-hero)]"
        style={{ '--auth-hero': `url(${heroUrl})` } as CSSProperties}
      />
      <div className="absolute inset-0 hidden bg-[linear-gradient(to_right,#111214ed_0%,#111214eb_40%,#1112148c_50%,#1112148c_54%,#111214d1_60%,#111214d9_100%)] lg:block" />
    </>
  );
}

/**
 * Page decoration: gradient (or the hero photo), orange glows and curved lines.
 * The main SVG stretches with the viewport, so the curves keep clear of the
 * bottom-centre footer at every width. On large screens the top-right curve is a
 * fixed-size SVG pinned to the corner instead, so it always passes between the
 * tagline and the card, whatever the viewport height.
 */
function Backdrop({ photo }: { photo: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-carbon-900 via-carbon-950 to-carbon-950" />
      {photo && <HeroPhoto />}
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
          d="M1050 930 C 1220 780, 1400 700, 1620 640"
          stroke="currentColor"
          strokeWidth="3"
          opacity="0.55"
        />
        <path
          className="lg:hidden"
          d="M1380 -20 C 1480 60, 1560 120, 1620 140"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
      {/* Drawn in px: the tagline's text sits at y 38-58, the card starts at y 96+. */}
      <svg
        className="absolute right-0 top-0 hidden h-[130px] w-[760px] text-brand-primary lg:block"
        viewBox="0 0 760 130"
        fill="none"
      >
        <path
          d="M40 -10 C 160 64, 300 76, 460 78 S 680 84, 770 90"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

/**
 * Layout route of the public auth screens: brand panel + form card (card only on
 * mobile), with the skip link, <main> and footer. On large screens the login page
 * gets the hero photo behind it.
 */
export function AuthLayout() {
  const photo = useMatch(ROUTES.auth.login) !== null;

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-carbon-950 text-carbon-100">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <Backdrop photo={photo} />
      {/* Level with the BrandPanel's Wordmark (same top offset, h-10 line box). */}
      <p className="absolute right-10 top-7 hidden text-sm leading-10 text-carbon-400 lg:block xl:right-16">
        Stronger <span className="mx-2 text-brand-primary">•</span> Healthier{' '}
        <span className="mx-2 text-brand-primary">•</span> Together
      </p>
      {/*
        Sized to fit one screen down to ~1366x650; smaller viewports scroll. On lg the
        card column's top padding keeps the card below the tagline and its curve.
      */}
      <main
        id="main-content"
        tabIndex={-1}
        className="relative grid flex-1 focus:outline-none lg:grid-cols-[1.2fr_1fr]"
      >
        <BrandPanel />
        <div className="flex items-center justify-center px-4 pb-2 pt-6 sm:px-6 lg:pb-0 lg:pr-10 lg:pt-24 xl:pr-16">
          <div
            className={cn(
              'w-full max-w-md rounded-2xl border border-carbon-700/60 bg-carbon-900/80 px-5 py-5 shadow-2xl backdrop-blur sm:px-7 lg:py-4',
              DARK_FORM,
            )}
          >
            <Suspense fallback={<RouteLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </div>
      </main>
      <footer className="relative py-3 text-center text-xs text-carbon-400 lg:py-2">
        © {new Date().getFullYear()} Fitora
      </footer>
    </div>
  );
}
