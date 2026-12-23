# Athletic Precision

The design system for Fitness Tracker. Linear sets the structure: near-black
layers, hairline borders, tight type. WHOOP sets the athletic voice: big
numbers, dials, tracked uppercase labels.

References: [Linear](https://styles.refero.design/style/90ce5883-bb24-4466-93f7-801cd617b0d1),
[WHOOP](https://styles.refero.design/style/05053a60-1964-4154-9d58-ebdf6352ed3a).

Tokens live in `frontend/src/index.css`, components in
`frontend/src/components/ui.tsx`, charts in `frontend/src/components/charts.tsx`.

## Color

Use token classes (`bg-bg-raised`, `text-muted`). Never write a hex value in a
component, or the light theme breaks.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `bg` | `#08090a` | `#f3f5f9` | Page canvas |
| `bg-raised` | `#0f1011` | `#ffffff` | Cards, inputs, navigation |
| `bg-overlay` | `#1a1b1e` | `#eaedf2` | Hover, selected rows |
| `line` / `line-strong` | `#23252a` / `#383b3f` | `#e0e3e9` / `#c3c8d1` | Card edges / control edges |
| `ink` / `ink-2` / `muted` | `#ffffff` / `#d0d6e0` / `#8a8f98` | `#08090a` / `#33363b` / `#5b616b` | Text, strongest to quietest |
| `faint` | `#62666d` | `#8a8f98` | Icons and placeholders only, too low in contrast for text |
| `accent` | `#e4f222` | `#e4f222` | The primary action |
| `data` | `#7b82ff` | `#4a53ff` | Measured data: dials, bars, charts, completed sets |

Two rules carry most of the look:

1. **Lime means act.** One lime button per screen, for the thing to do next. In
   gym mode it is the check on the next set. Other actions use `solid` or
   `secondary`.
2. **Violet means measured.** If it is violet, it came from logged data. Selected
   tabs and filters use `ink`, not a color.

## Type

Inter Variable, bundled with the app so it works offline. Weights are 400, 510
(`font-medium`) and 590 (`font-semibold`). Nothing heavier.

- `numeral` for headline numbers: tabular digits with tight tracking.
- `eyebrow` for the small uppercase label above a number or title.
- `tabular` for any number that sits in a column or changes in place.

## Shape and space

- Three radii: 6px controls, 12px cards, full pills for filters.
- Hairline borders separate surfaces. No shadows and no gradients.
- Touch targets are at least 44px where a thumb is likely, 48px in gym mode.
- Fixed bars respect the safe area through `--safe-top`, `--safe-bottom`, `--nav-h`.

## Screen sizes

| Width | Devices | Navigation | Pages |
| --- | --- | --- | --- |
| Under 736px | Phone, narrow iPad Split View | Bottom tabs | One column |
| `md`, 736px | iPad in portrait, phone in landscape | Icon rail | Two columns |
| `lg`, 1024px | iPad in landscape, 13-inch iPad, desktop | Full sidebar | Two columns, gym mode too |

- `md` is 736px here, not Tailwind's 768px, so it includes the iPad mini.
- Inputs are 16px on touch screens. Anything smaller makes Safari zoom in on focus.
- `--side-w` and `--nav-h` hold the space navigation takes. Use them, not fixed numbers.

## Charts

- One hue, one axis, no legend, because each chart has one series.
- Lines for values whose axis does not start at zero, bars for totals that do.
- Every chart has a tooltip and a hidden table for screen readers.

## Theme

Dark is the default. The choice (`dark`, `light`, `system`) is saved per device
under `ft_theme`. `index.html` applies it before first paint and
`frontend/src/lib/theme.ts` handles changes, so keep the two in step.
