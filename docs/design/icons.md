# Fitora icons → lucide-react

Source: Figma icons 27:3–27:24, exported as [`frames/icons.png`](./frames/icons.png).
The app draws every icon with **lucide-react** (already a dependency). There are no icon
files in the repo and none should be added. Only the range 27:3–27:24 is recorded, not each
icon's own node id; the table follows the PNG from left to right.

| # | Drawn in Figma | lucide-react | Typical use | Note |
| - | -------------- | ------------ | ----------- | ---- |
| 1 | House outline | `House` | Dashboard / home | `Home` is the older alias of the same icon |
| 2 | Two people | `Users` | Members | |
| 3 | Calendar | `Calendar` | Classes, sessions, bookings | |
| 4 | Card with a stripe | `CreditCard` | Billing, payments | |
| 5 | Sun with eight rays | `Sun` | — | Exact visual match. If the slot is meant for settings, use `Settings`; owners' call |
| 6 | Three bars on a baseline | `ChartColumn` | Reports, analytics | Closest match; lucide also draws a left axis. `ChartNoAxesColumn` drops both axes |
| 7 | Tick in a circle | `CircleCheck` | Check-ins, completed | |
| 8 | Bell | `Bell` | Notifications | |

The **Icons** section on `/dev/components` renders these eight next to their names.

## Using icons

```tsx
import { Users } from 'lucide-react';

<Users aria-hidden="true" className="h-5 w-5" />
```

- Import each icon by name from `lucide-react`. Components that take an icon (`EmptyState`,
  `KpiCard`, `rowActions`) take the component itself: `icon={Users}`.
- Icons are drawn in `currentColor`, so colour them with a text token (`text-muted`,
  `text-brand-primary`…), never a hex value. Keep lucide's default stroke width.
- Sizes: `h-4 w-4` inline with body text and in buttons, `h-5 w-5` in navigation, `h-6 w-6`
  on their own.
- Next to visible text, an icon is decorative: `aria-hidden="true"`.
- An icon-only button needs an accessible name: `<Button size="icon" aria-label="Add member">`.
- An icon never carries meaning on its own. Status uses a `Badge` with text.
