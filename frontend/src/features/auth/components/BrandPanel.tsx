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
    <aside className="hidden flex-col justify-between gap-12 p-10 lg:flex xl:p-16">
      <Wordmark />
      <div className="max-w-2xl">
        <p className="font-display text-5xl font-bold leading-tight text-white xl:text-6xl">
          Run your gym,
          <br />
          not your <span className="text-brand-primary">spreadsheets.</span>
        </p>
        <p className="mt-6 max-w-md text-lg text-carbon-300">
          Fitora makes gym management simple — so you can focus on what really matters.
        </p>
        <ul className="mt-12 grid grid-cols-3 divide-x divide-carbon-700">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="px-6 first:pl-0">
              <Icon className="h-8 w-8 text-brand-primary" aria-hidden />
              <p className="mt-4 font-display font-semibold text-white">{title}</p>
              <p className="mt-2 text-sm text-carbon-400">{text}</p>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-carbon-500">© {new Date().getFullYear()} Fitora</p>
    </aside>
  );
}
