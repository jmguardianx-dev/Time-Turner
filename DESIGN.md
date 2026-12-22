# Time Turner — Design System (Cinema Timeline × Atmospheric Glass)

## Identity
A bespoke fusion of editorial cinema-darkroom typography and native Windows 11 frosted glass depth — crafted specifically around **Time Turner**'s Steam playtime, trading cards, and multi-game scheduling.

- **From Cinema Timeline:** Deep obsidian backdrop (`#0C0D11`), high-contrast serif display headings (`Iowan Old Style / Palatino / Georgia`), antique champagne-gold accent (`#CBA560`), full-width top navigation bar, frameless hero banner blended into the backdrop, and a **24-hour multi-track horizontal timeline** with a live time needle.
- **From Atmospheric Glass:** Dynamic blurred cover-art wash softly tinting the translucent canvas as you select any game, asymmetric collector's poster shelf on the left, frosted glass inspector pane on the right, and a smooth **SVG circular target hour progress ring**.

## Themes
- **Dark (default):** Obsidian `#0C0D11`, frosted slate panels `rgba(18, 20, 26, 0.78)`, ivory ink `#F2EFE9`, antique gold `#CBA560`.
- **Light:** Warm archival paper `#F4F1EA`, frosted alabaster `rgba(255, 254, 250, 0.84)`, deep ink `#1A1814`, antique bronze `#8A6424`.

## Typography & Motion
- **Display headings & hero clocks:** Serif stack (`"Iowan Old Style", "Palatino Linotype", Georgia, serif`) with `font-variant-numeric: tabular-nums`.
- **UI labels & controls:** `"Segoe UI Variable Text", "Segoe UI", "Inter", system-ui, sans-serif`.
- **Technical view only:** `"Cascadia Code", "JetBrains Mono", Consolas, monospace`.
- **Motion:** `cubic-bezier(0.23, 1, 0.32, 1)` transitions under 280ms, tactile button press `scale(0.97)`, smooth SVG ring offset transitions, full `prefers-reduced-motion: reduce` support.
