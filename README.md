<p align="center">
  <img src="docs/assets/time-turner-logo.png" alt="Time Turner Logo" width="128" />
</p>

<h1 align="center">Time Turner</h1>

<p align="center">
  A calm, plain-English Windows desktop app for managing Steam card farming and simultaneous game hours through ArchiSteamFarm — no black terminal window, no manual JSON editing required.
</p>

<p align="center">
  <a href="https://github.com/jmguardianx-dev/Time-Turner/releases/latest">
    <img src="https://img.shields.io/github/v/release/jmguardianx-dev/Time-Turner?label=Latest%20Release&color=c8a45d" alt="Latest Release" />
  </a>
  <a href="https://github.com/jmguardianx-dev/Time-Turner/actions/workflows/build-windows.yml">
    <img src="https://github.com/jmguardianx-dev/Time-Turner/actions/workflows/build-windows.yml/badge.svg" alt="Windows Build Status" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011-c8a45d" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/License-Apache%202.0-4e9f72" alt="Apache 2.0 License" />
</p>

<p align="center">
  <a href="https://github.com/jmguardianx-dev/Time-Turner/releases/latest"><strong>Download Latest Release (.exe)</strong></a> ·
  <a href="https://github.com/jmguardianx-dev/Time-Turner/releases">All Versions &amp; Changelog</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="docs/assets/showcase-hero.png" alt="Time Turner — Live Cinema Glass Dashboard" width="100%" />
</p>

---

## What Time Turner Does

[ArchiSteamFarm](https://github.com/JustArchiNET/ArchiSteamFarm) is a brilliant Steam tool, but out of the box it runs inside a black text window, asks you to prepare JSON settings files yourself, and does not show game cover art or track per-game hour limits in a friendly way.

**Time Turner** wraps around the official ArchiSteamFarm engine and turns it into a clean personal Windows desktop application designed around **one Steam account** — while keeping full support for running **multiple games at the same time**.

### Screenshots

<p align="center">
  <img src="docs/assets/showcase-themes.png" alt="Time Turner — Dark and Light Themes Side-by-Side" width="100%" />
</p>

<p align="center">
  <img src="docs/assets/showcase-setup-timeline.png" alt="Time Turner — Guided First-Time Setup and 24-Hour Timeline" width="100%" />
</p>

### Key Features

- **Switchable Simple & Technical Views** — Opens in the clean **Cinema Glass** Simple view by default (with a brief startup hourglass logo intro). Flip the toggle in the top bar anytime to inspect generated JSON files, raw activity logs, or run commands manually.
- **Guided setup on first launch** — Opens by itself: get ArchiSteamFarm, sign in to Steam, see which account is connected.
- **Uses your existing files** — If ArchiSteamFarm already has settings files, Time Turner loads them as they are and lists what is inside, with every game shown by name.
- **Game Search & Automatic Cover Art** — Search Steam games by name (no hunting down numeric game IDs) and automatically view each game's official cover artwork in your active shelf, card-farming queue, and hour log.
- **Run Playtime & Trading Cards Together** — Keep ArchiSteamFarm's full multi-game support (up to 32 games at once). Turn on **combined mode** to run your chosen playtime games and card-drop queue together in one session, or switch to cards-first whenever you prefer.
- **Hour Tracking & Automatic Stop Limits** — Logs **This Session**, **Today**, and **All-Time** hours for every game, with a one-click **Save to Spreadsheet (CSV)** export. Set an optional hour limit per game: when a game reaches its target, Time Turner stops just that game while the others keep running (or optionally stops everything).
- **Upload / Generate JSON (`Mandatory` & `Optional`)** — Choose between uploading an existing `ASF.json` / profile `.json` file (read-first without overwriting) or generating one right inside the app, with **Mandatory** fields shown by default and **Optional (Experts)** neatly separated.
- **Rules & Schedules** — Set allowed days and hours (including overnight windows like 11:00 PM to 7:00 AM), overall daily caps, trading & gift preferences, optional safety rules, error-handling alerts, and gentle Steam request pacing.
- **Smooth Phone Steam Guard Sign-In** — Detects when Steam requests mobile app approval, a 5-character phone code, email code, or a **scannable QR code**, with a **Cancel connection** button and live elapsed status while connecting.
- **Single Instance & Quiet Windows Behavior** — Only one copy (and one tray icon) ever runs at a time. Auto-start with Windows is **off**; closing the window keeps Time Turner running quietly near your **Windows clock** with pop-up notifications until you manually choose **Quit completely**.
- **Cinema Timeline × Atmospheric Glass Design** — Full-bleed game-art hero banner, subtle dynamic color-tinted frosted glass panels, circular hour-target progress ring, 24-hour multi-track timeline, and instant **Dark / Light** theme switching.

---

## Download & Getting Started (Windows)

1. Open the **[Releases page](https://github.com/jmguardianx-dev/Time-Turner/releases)** to see every version, its changelog, and direct Windows downloads (no zip file to unpack).
2. Under **Assets**, download whichever file you prefer:
   - **`Time-Turner-vX.Y.Z-Setup.exe`** — installs Time Turner normally on Windows with its hourglass icon.
   - **`Time-Turner-vX.Y.Z-Portable.exe`** — runs directly without installing.
3. Open Time Turner and follow the guide:
   - Click **Download ArchiSteamFarm**, or choose the folder where you already have it.
   - Sign in by scanning a code with the Steam phone app, or with your login name and password. If you already have settings files, check what was found and click **Connect with this setup**.
   - When it says **You're connected**, your account name and picture are shown there and in the top bar.
4. Open **Games & hours**, search for the games you want, set any optional hour limits. They start as soon as you are connected.

> **Tip:** Before connecting Steam, you can click **Preview sample data** on the home screen to explore the layout, timers, and cover art safely with zero impact on your real saved files.

---

## Privacy & Local Storage

Everything stays on your own Windows computer:
- Time Turner settings and rules are saved locally in `%APPDATA%\TimeTurner\settings.json`.
- Logged hours and plain-English event history are saved locally in `%APPDATA%\TimeTurner\hours.json`.
- ArchiSteamFarm configuration files (`ASF.json` and `<YourProfile>.json`) live inside your chosen ArchiSteamFarm `config\` folder.
- Game search and artwork are fetched directly from Steam's public store catalog with no extra API key or third-party server involved.

---

## Credits & Attribution

- **Created & Developed by:** [`jmguardianx-dev`](https://github.com/jmguardianx-dev)
- **Powered by:**
  - **[ArchiSteamFarm](https://github.com/JustArchiNET/ArchiSteamFarm)** by JustArchiNET (Apache License 2.0) — handles Steam communication, card farming, multi-game idling, and Steam Guard.
  - **[SteamKit2](https://github.com/SteamRE/SteamKit)** by SteamRE (LGPL 2.1).
  - **[Tauri](https://tauri.app)**, **React**, **TypeScript**, and **[Lucide Icons](https://lucide.dev)**.

*Steam, the Steam logo, and game cover artwork are trademarks and copyrights of Valve Corporation and their respective publishers. Time Turner is an independent personal desktop utility and is not affiliated with Valve Corporation, JustArchiNET, or Warner Bros.*

## License

Time Turner is released under the [Apache License 2.0](LICENSE).
