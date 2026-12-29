# Design notes

Time Turner has one look, called Cinema Glass: a dark window, frosted panels, serif headings and gold for anything you can act on. There was a light theme until 2.0.

## Colours

| Use | Value |
| --- | --- |
| Background | `#0C0D11` |
| Panels | `rgba(18, 20, 26, 0.78)` |
| Text | `#F2EFE9` |
| Accent | `#CBA560` |

A blurred copy of the selected game's cover art sits behind everything, so the window picks up a little of its colour.

## Layout

The navigation runs along the top. Now playing has a banner with the current status, the games on the left and the selected game on the right with a ring for its hour limit. A bar with the PC power options sits under the games, and recent activity is below that.

## Type

- Headings and clocks: `"Iowan Old Style", "Palatino Linotype", Georgia, serif`, with `tabular-nums` so the digits don't jump.
- Everything else: `"Segoe UI Variable Text", "Segoe UI", "Inter", system-ui, sans-serif`.
- Raw log and JSON: `"Cascadia Code", "JetBrains Mono", Consolas, monospace`.

## Motion

Transitions stay under 280ms with `cubic-bezier(0.23, 1, 0.32, 1)`. Buttons shrink to 97% when pressed. A button that is working shows a spinner and says what it is waiting for. All of this is switched off for people who have reduced motion turned on in Windows.
