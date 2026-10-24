import { CalendarCheck, ShieldCheck, UsersRound } from 'lucide-react';

import { Wordmark } from './Wordmark';

const FEATURES = [
  {
    icon: UsersRound,
    title: 'Members',
    text: 'Manage members, subscriptions and billing in one place.',
  },
  {
    icon: CalendarCheck,
    title: 'Fast check-ins',
    text: 'Quick and easy front-desk check-ins for every branch.',
  },
  {
    icon: ShieldCheck,
    title: 'Access control',
    text: 'Give the right access to owners, staff, trainers and members.',
  },
] as const;

/** Left column of the auth layout on large screens. */
export function BrandPanel() {
  return (
    <aside className="hidden flex-col justify-between gap-8 px-10 py-7 lg:flex xl:px-16">
      <Wordmark />
      <div className="max-w-2xl">
        {/* Scales with both width and height so the page fits short laptop screens. */}
        <p className="font-display text-[clamp(2rem,min(3.4vw,6.5dvh),3.5rem)] font-bold leading-[1.1] text-white">
          Run your gym,
          <br />
          not your <span className="text-brand-primary">spreadsheets.</span>
        </p>
        <p className="mt-4 max-w-md text-base text-carbon-300 xl:text-lg">
          Fitora makes gym management simple — so you can focus on what really matters.
        </p>
        <ul className="mt-8 grid max-w-xl grid-cols-3 divide-x divide-carbon-700">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="px-5 first:pl-0">
              <Icon className="h-7 w-7 text-brand-primary" aria-hidden />
              <p className="mt-3 font-display font-semibold text-white">{title}</p>
              <p className="mt-1 text-sm text-carbon-400">{text}</p>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-carbon-400">© {new Date().getFullYear()} Fitora</p>
    </aside>
  );
}
