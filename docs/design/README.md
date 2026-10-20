# Fitora design foundations

Source: Figma file `pbi3CGmDFdC4E1tv29oFtP`, page **01 Foundations & Components**.

**Don't call Figma for these values.** Our plan has a very small MCP call limit. The raw
responses are saved in [`tokens.json`](./tokens.json); read them there. If you do make a new
call, append its raw result under `calls` and update `callBudget.used`.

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
| `brand-primary-hover` | `#A9461B` | *derived:* primary × 0.86 |
| `brand-subtle` | `#FFF0E8` | `brand/subtle` (pale orange) |
| `page` | `#F5F5F3` | `background/page` (off-white) |
| `surface` | `#FFFFFF` | `background/surface` |
| `border` | `#E3E3E0` | `border/default` |
| `success` / `success-subtle` | `#216746` / `#EAF5EE` | `status/success`, `status/success-bg` |
| `warning`, `danger`, `info` (+ `-subtle`, `danger-hover`) | unchanged | **TODO(figma):** not in any frame fetched yet |
| `carbon-50…950` (except 500/900) | see tokens.ts | *derived* neutral scale around carbon |

Status always needs a **text label + colour** (`<Badge>`). Colour alone never carries meaning.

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
