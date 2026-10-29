import { Avatar } from '@/components/ui';

import { Section, State, StateGrid } from './Section';

/** Figma avatar.png. */
export function AvatarsSection() {
  return (
    <Section id="avatars">
      <StateGrid className="grid-cols-2 lg:grid-cols-5">
        <State label="Small">
          <Avatar name="Ana Carter" size="sm" />
        </State>
        <State label="Medium (default)">
          <Avatar name="Ana Carter" />
        </State>
        <State label="Large">
          <Avatar name="Ana Carter" size="lg" />
        </State>
        <State label="Broken image → initials">
          <Avatar name="Kasun Perera" src="/does-not-exist.jpg" />
        </State>
        <State label="Decorative (name beside it)">
          <span className="flex items-center gap-2 text-body">
            <Avatar name="Jordan Lee" decorative size="sm" /> Jordan Lee
          </span>
        </State>
      </StateGrid>
    </Section>
  );
}
