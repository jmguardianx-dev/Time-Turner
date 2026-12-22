# Changelog

All notable releases of **Time Turner** are listed here and published with direct Windows `.exe` downloads on the [Releases page](https://github.com/jmguardianx-dev/Time-Turner/releases).

## [1.0.1] — 2026-12-22

Fixes the Steam Guard QR code sign-in flow and improves connection feedback.

- **Fixed missing QR code on Steam sign-in:** ArchiSteamFarm asks whether you want to sign in by QR code (`Y`) or username/password (`N`) before generating the QR code image. Previously, Time Turner showed a text box instead of the **Show QR code** / **Use username & password instead** buttons, which left Steam stuck on *Connecting to Steam…*.
- **Keep QR code visible until approved:** Continues displaying the scannable QR code even while ArchiSteamFarm waits for phone approval, with a **Copy sign-in link** fallback and a **Cancel & use password** button.
- **Faster status polling while signing in:** Checks Steam every 1.5 seconds (instead of 5 seconds) during login and Steam Guard prompts so the QR code and login confirmation appear right away.
- **Clearer connecting status:** Distinguishes between starting the local ArchiSteamFarm engine, waiting on Steam sign-in, and waiting for Steam Guard approval on your phone.

## [1.0.0] — 2026-12-22

First public Windows release of **Time Turner**, built around [ArchiSteamFarm](https://github.com/JustArchiNET/ArchiSteamFarm).

- **Cinema Timeline × Atmospheric Glass interface:** Full-bleed hero artwork banner, subtle dynamic ambient backdrop tinting from your selected game, collector's poster shelf, circular hour-target progress ring, 24-hour multi-track timeline, and Dark / Light themes.
- **Switchable Simple & Technical views:** Plain-English controls by default; one click reveals generated `ASF.json` and `<Profile>.json`, filterable raw engine logs, and a manual command bar.
- **Combined trading cards & playtime:** Supports running up to 32 games at once — including a toggle in **Rules & schedule** to run trading card drops and chosen playtime games together in one session (or cards first, then playtime).
- **Steam game search & automatic cover art:** Search games by name instead of looking up numeric IDs, with real Steam cover artwork fetched automatically across your shelf, card queue, and logs.
- **Per-game hour tracking & auto-stop limits:** Logs **This Session**, **Today**, and **All-Time** hours for every game with a **Save to Spreadsheet (CSV)** export. When a game hits its hour target, just that game stops while the others keep running (or optionally stop all).
- **Visual JSON builder & importer:** Fill out simple forms to generate and save `ASF.json` and `<Profile>.json`, or import an existing JSON settings file you already made.
- **Rules & schedules:** Weekly day/time schedules (including overnight windows), optional daily cap, trading & gift preferences, optional safety rules, error-handling pop-up alerts, and gentle Steam pacing sliders.
- **Smooth Steam Guard phone sign-in:** Supports mobile app approval, 5-character phone/email codes, and scannable QR code sign-in directly inside the app.
- **Quiet Windows background behavior:** Auto-start with Windows is off; closing the window keeps Time Turner running near your Windows clock with pop-up notifications until you manually choose **Quit completely**.
- **About & credits:** Creator credit for `jmguardianx-dev` plus Apache 2.0 attributions for ArchiSteamFarm, SteamKit2, and supporting open-source libraries.
