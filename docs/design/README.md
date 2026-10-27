# Fitora design foundations

Source: Figma file `pbi3CGmDFdC4E1tv29oFtP`, page **01 Foundations & Components**.

**Don't call Figma for these values.** Our plan has a very small MCP call limit. The raw
responses are saved in [`tokens.json`](./tokens.json); read them there. If you do make a new
call, append its raw result under `calls` and update `callBudget.used`.
Calls used so far: **4 of ~6** (3:2 ×2, 3:95, 32:43).

| Folder / file | Contents |
| ------------- | -------- |
| `tokens.json` | Raw `get_variable_defs` / `get_design_context` responses, verbatim |
| `frames/`     | PNG exports of Figma frames (`<nodeId>-<name>.png`) |
| `logo/`       | `fitora-mark.svg` (Figma node 3:4) and `fitora-logo.svg` (mark + wordmark) |

The code source of truth is `frontend/src/styles/tokens.ts`, wired into Tailwind in
`frontend/tailwind.config.ts`. No hex values anywhere else. The only exception is the
standalone logo/favicon SVG files, which are artwork.

## Colour

| Tailwind token | Value | Figma variable |
| -------------- | ----- | -------------- |
| `carbon` / `carbon-900` | `#202124` | `neutral/carbon`, `text/primary` |
| `muted` / `carbon-500` | `#686B70` | `text/secondary` |
| `brand-primary` | `#C4511F` | `brand/primary` (burnt orange) |
| `brand-primary-hover` | `#A64018` | *png:* `button.png` primary hover; also all small brand-coloured text (contrast) |
| `brand-subtle` | `#FFF0E8` | `brand/subtle` (pale orange) |
| `page` | `#F5F5F3` | `background/page` (off-white) |
| `surface` | `#FFFFFF` | `background/surface` |
| `border` | `#E3E3E0` | `border/default` (cards, dividers, secondary buttons) |
| `border-strong` | `#85878B` | *png:* form-field outline in `search-field.png` / `select.png` |
| `success` / `success-subtle` | `#216746` / `#EAF5EE` | `status/success`, `status/success-bg` (matches `badges.png`) |
| `warning` / `warning-subtle` | `#81520A` / `#FFF5D9` | *png:* `badges.png` Pending |
| `danger` / `danger-subtle` | `#B42318` / `#FEECEB` | *png:* `button.png` destructive fill / `badges.png` Expired |
| `danger-hover` | `#9B1E15` | *derived:* danger × 0.86 (no distinct destructive hover in `button.png`) |
| `info` / `info-subtle` | unchanged | **TODO(figma):** no Info badge or frame exported yet |
| `carbon-50…950` (except 500/900) | see tokens.ts | *derived* neutral scale around carbon |

*png* means the colour was sampled from an exported frame PNG (the darkest solid pixel for
text and outlines). Sampling `badges.png` for the Active badge returned exactly `#216746`, the
Figma variable, which shows the method is reliable.

Status always needs a **text label + colour** (`<Badge>`). Colour alone never carries meaning.

## Frame PNGs (`frames/`)

| File | Figma frame | States drawn |
| ---- | ----------- | ------------ |
| `3-2-brand-foundations.png` | 3:2 Brand foundations | — |
| `badges.png` | Badge / Active, Pending, Expired, Neutral | 4 variants (no Info) |
| `button.png` | Button | primary, secondary, tertiary, destructive × default, hover, focus, disabled, loading |
| `select.png` | 32:25 Select field | default |
| `search-field.png` | 32:77 Search field | default (the yellow "Search" is a Figma find highlight, not design) |
| `checkbox.png`, `checkbox-2.png` | 32:10 / 32:15 Checkbox / Checked | checked (the two files are identical) |
| `switch.png` | 32:20 Switch / On | on (the thumb is drawn on the left, which looks like a Figma slip; the code puts it on the right when on) |
| `tabs.png` | 5:30 Tabs | selected + unselected |
| `inputs.png` | **32:68 Filter drawer**, not the input frames 3:78–3:91 | fields, primary + secondary buttons |
| `kpi-card.png` | 5:10 KPI card | label, value, caption (no delta or icon) |
| `toast.png` | 5:14 Toast | success only |
| `avatar.png` | 5:17 Avatar | initials (`brand-subtle` / `brand-primary-hover`) |
| `session-card.png` | 5:21 Session card | time • title, then trainer · room · capacity |
| `empty-state.png` | 5:25 Empty state | title + description, left-aligned, no icon or action |
| `warning-banner.png` | 5:34 Warning banner | warning only (title + body) |
| `skeleton.png` | 32:74 Loading skeleton | card with a heading and 3 rows |
| `confirm-dialog.png` | 32:52 Confirmation dialog | large title, muted description, Confirm stacked above Cancel, no dividers or close button |
| `32-43-data-table.png` | 32:43 Data table (MCP screenshot; raw code is in `tokens.json`) | section title, regular-weight header row, 1px `border` dividers, plain-text cells |
| `icons.png` | 27:3–27:24 Icons | 8 outline icons, mapped to lucide-react in [`icons.md`](./icons.md) |

`inputs.png` (32:68) is also the reference for **FilterDrawer**: title, fields, then
"Apply filters" (primary) above "Reset" (secondary).

Every colour sampled from the 2b PNGs matched an existing token, so they added no new tokens.

**PageHeader has no Figma reference.** Its title uses Fitora/Heading on tablet and up, and
Fitora/Section on mobile. Its description uses Fitora/Body muted, and its spacing comes from
the space tokens.

### Corner radius where Figma leaves it unset

Avatar, Toast, Warning banner, Empty state and the Loading skeleton card are drawn with sharp,
square corners. That reads as "radius not set", not a design decision, so the code uses:

| Component | Radius | Why |
| --------- | ------ | --- |
| KpiCard, SessionCard | 12 (`rounded-xl`) | drawn rounded in Figma; same as `Card` |
| EmptyState, SkeletonCard | 12 (`rounded-xl`) | *derived*: surface card, same as `Card` |
| Toast, WarningBanner | 8 (`rounded-lg`) | *derived*: thin bar, same as Badge/inputs |
| Avatar | circle | *derived*: same as the members feature's `MemberAvatar` |

### States not drawn in Figma (derived in code, marked `// derived:`)

| Component | Derived state | Rule |
| --------- | ------------- | ---- |
| Input, Select, SearchField | focus / disabled / error | brand border + soft brand ring / `carbon-50` fill + muted text / `danger` border |
| Checkbox | unchecked, indeterminate, error, disabled | surface + `border-strong` / brand fill + minus / `danger` border / 50% opacity |
| Switch | off, disabled | surface track, `border-strong` outline + thumb / 50% opacity |
| Tabs | hover, disabled | carbon-900 text / 50% opacity |
| KpiCard | change vs last period, icon, loading | arrow + text in `success` / `danger` / `muted` (the trend is spelled out, e.g. "up 12%", or "No change"); icon in a brand-subtle chip; skeletons + `aria-busy` |
| SessionCard | end time, status, actions | "09:00–10:00"; Badge and actions on the right |
| WarningBanner | danger / info / success, action, dismiss | same layout with that variant's colours (`info` is still TODO); a close (×) button |
| Toast | error / warning / info, title, dismiss | same layout with that variant's colours and their existing icons; dismiss button kept for accessibility |
| EmptyState | icon, action | icon in a brand-subtle chip above the title; action below |
| Skeleton (bar) | colour | stays `carbon-100`, so it shows up on the page background too; `SkeletonCard` uses Figma's `page` grey on white |
| DataTable | sorting, paging, row actions, loading, empty, error, toolbar, radius | header button with an arrow icon (`aria-sort`); `Pagination` below the table; "More actions" menu button; skeleton rows; the empty-state copy from `empty-state.png`; a danger `WarningBanner` with "Try again"; a search/filter slot above the table; radius 12 like `Card`. Status cells use `Badge` (Figma shows plain text). |
| Pagination | everything | not drawn: "Showing 21–40 of 312", "Page 2 of 16", secondary Prev/Next buttons, optional "Rows per page" select |
| FilterDrawer | overlay, close button, slide-in, mobile | slides in from the right (`max-w-sm`); full width on mobile; Esc, overlay click or × closes it |
| ConfirmDialog | destructive, loading, mobile | red Confirm button / spinner + Cancel disabled / buttons full width under 640px |
| All of the above | keyboard focus | 2px `carbon-900` ring, as in `button.png` focus column (see Contrast and focus) |

Disabled = 50% opacity follows the disabled column of `button.png`.

## Contrast and focus

`frontend/src/styles/tokens.test.ts` computes WCAG 2 contrast ratios straight from `tokens.ts`,
so a token change that breaks contrast fails CI. Body-size text must reach **4.5:1**;
control outlines, focus rings and icons must reach **3:1**.

| Pair | Ratio |
| ---- | ----- |
| `carbon-900` on `page` / `surface` | 14.75 / 16.10 |
| `muted` on `page` / `surface` / `carbon-50` | 4.90 / 5.35 / 4.95 |
| white on `brand-primary` / `brand-primary-hover` | 4.62 / 6.24 |
| white on `danger` / `danger-hover` | 6.57 / 8.11 |
| `brand-primary-hover` on `page` / `surface` / `brand-subtle` | 5.71 / 6.24 / 5.61 |
| status text on its `-subtle` (success / warning / danger / info) | 6.08 / 6.14 / 5.76 / 4.83 |
| `border-strong` on `surface` / `page` (non-text) | 3.60 / 3.30 |
| focus ring `carbon-900` on `page` / `surface` (non-text) | 14.75 / 16.10 |

**Brand-coloured text uses `brand-primary-hover`.** Figma's `brand/primary` (`#C4511F`) is
only 4.23:1 on `page` and 4.16:1 on `brand-subtle`, so it fails as small text. The token is
unchanged and is still used for fills, checked controls and icons (≥ 3:1). Small brand text
uses `text-brand-primary-hover` (`#A64018`): the active Tab (`tabs.png` draws `brand/primary`)
and the tertiary Button.

**Focus ring = `button.png` focus column.** Every keyboard stop in `ui/` draws a 2px
`carbon-900` ring with a 2px offset (Figma draws it on the edge; the offset keeps it at 14:1+
next to the page even around the red destructive button, where carbon on red is only 2.45:1).
Fields use a 2px carbon outline (border + 1px ring), or `danger` when invalid. Toast and
WarningBanner close buttons use the text colour (`ring-current`). `components/ui/focusRing.test.tsx`
tabs through every component and fails if a stop has no ring.

Follow-ups outside the design-system files (owners' call):
- `styles/globals.css` still has the global `:focus-visible` rule in `brand-primary`. It
  should be `ring-carbon-900` to match; it only affects elements without their own ring.
- `text-brand-primary` as small text on `page` in `NavList`, `MemberPortalLayout`, `UserMenu`,
  `NotFound`, `ProfileTabs` and the auth page links should become `text-brand-primary-hover`.
- Feature-local inputs (`features/*/components/Select.tsx`, `Textarea.tsx`, `StaffUserFormModal`,
  `ContactStep`, `PhotoPicker`, the members pages) still use the old `ring-brand-primary/30`
  focus; moving them to the shared `Select`/`Input` fixes this.

## Checking `/dev/components`

The gallery (`frontend/src/app/dev/`, one file per section in `sections/`) shows every
component in every state it supports, each with a caption. Before merging a UI change:

1. Open `/dev/components` (`npm run dev`) at **1440**, **768** and **375 px** wide.
   Nothing should make the page scroll sideways. The DataTable scrolls inside its own
   wrapper, and its `hideBelow` columns drop out at the smaller widths.
2. Tab through each section. Every stop must show the focus ring (see Contrast and focus).
3. Open the overlays (Modal, ConfirmDialog, FilterDrawer) and close them with Esc.

Hover and focus are left live rather than faked, so point at and Tab to the buttons.

## Typography

Figma uses **Inter** for all UI text. The line-height is always 1.4.

| Tailwind | Figma style | Size / weight |
| -------- | ----------- | ------------- |
| `text-display font-bold` | Fitora/Display | 48 / 700 |
| `text-heading font-bold` | Fitora/Heading | 28 / 700 |
| `text-section font-semibold` | Fitora/Section | 20 / 600 |
| `text-body font-semibold` | Fitora/Label | 14 / 600 |
| `text-body` | Fitora/Body | 14 / 400 |
| `text-caption` | Fitora/Caption | 12 / 400 |

- `font-sans` and `font-display` are both Inter.
- `font-logo` is **Poppins ExtraBold (800)**, only for the logo wordmark. `index.html` loads only that weight.

## Spacing and radius

- Spacing variables `space-8/16/24/32` = Tailwind `2 / 4 / 6 / 8`.
- Radius variables: `radius-8` (badges, inputs, buttons) = `rounded-lg`, and `radius-12` (cards) = `rounded-xl`. Both are also available as `rounded-8` and `rounded-12`.

## Logo

- The F symbol comes from Figma node 3:4.
- The wordmark "fitora" is Poppins ExtraBold 30px with an 8px gap. Figma notes that it's an approximation, because the original vector and font weren't supplied.
- In the app, always use `<Logo />` / `<Logo variant="mark" />` from `@/components/common`. It is drawn inline with token colours, and the wordmark follows `currentColor`.
