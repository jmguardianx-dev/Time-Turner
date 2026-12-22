# Changelog

All notable releases of **Time Turner** are listed here and published with direct Windows `.exe` downloads on the [Releases page](https://github.com/jmguardianx-dev/Time-Turner/releases).

## [2.2.0] — 2026-12-22

Lets you aim for an exact number of hours per game, makes the running count clearer, and uses sharper artwork.

- **Current and target hours:** In **Games & hours**, enter the hours Steam shows for a game now and the target you want. Time Turner shows the difference as you type, runs the game for that long, and stops it.
- **Hours to run:** Prefer a simple limit? Type any number of hours, or use the − and + buttons to change it by half an hour.
- **Only your chosen games run:** Time Turner used to run every game with trading cards left without asking. That is now off unless you turn it on in **Rules & schedule**, also after updating.
- **Clearer running count:** **Now playing** counts the games you chose. If you collect trading cards, those games are mentioned separately.
- **Simpler Now playing page:** Removed the confusing 24-hour timeline and trading card panels.
- **Sharper artwork:** Game pictures and the large banner use higher-resolution versions from Steam.
- **Run again keeps your log:** Running a game again after it reaches its limit no longer clears its logged hours.

## [2.1.0] — 2026-12-22

Makes Steam sign-in work from start to finish, always shows which account is connected, and uses existing ArchiSteamFarm files as they are.

- **Guided setup opens by itself:** The first launch goes straight into the guide. It opens once more after this update, because earlier versions marked setup as finished even when sign-in never succeeded.
- **Existing settings files are loaded without questions:** Time Turner reads the files in ArchiSteamFarm's `config` folder and shows the login name, folder and games it found, each game with its real name. Once connected, it also shows whether each game is in your library. Connecting does not rewrite these files unless something needed for sign-in is missing.
- **Fixed Steam sign-in:** Phone approval, Steam Guard codes, email codes, passwords and family PINs each get their own clear step. Previously the phone approval question was never answered, passwords could not be delivered, and an answer sent twice could end up in the next question.
- **Shows the connected account:** The top bar and Account page show the picture, name, login name and Steam ID, or why the connection failed.
- **Fixed ArchiSteamFarm refusing to start:** Time Turner used to force it to close, which it counted as a crash and, after a few times, refused to start again. It is now closed properly.
- **Fixed games not running as chosen:** Pausing now really stops all games, chosen games and trading cards run together, and games start again after a lost connection.
- **Fixed hour counting:** Only games that are really running are counted, also while the window is hidden.
- **Restarts ArchiSteamFarm when it closes unexpectedly,** if that rule is switched on.
- **Settings files are safer:** The first original is kept as `.original.bak`, and unknown settings are preserved.

## [2.0.0] — 2026-12-22

A major reliability and visual update that fixes Steam sign-in, locks **Time Turner** strictly to its signature **Cinema Glass** dark look from launch to finish, and opens new installs directly on a clear **Guided setup** vs. **Manual / own JSON** choice.

- **Fixed Steam sign-in (QR & password):** Previously, ArchiSteamFarm closed its hidden sign-in prompt immediately, leaving Steam stuck in a *Disconnected from Steam — retrying shortly* loop. Time Turner now keeps a live quiet connection to the helper so QR code requests, Steam Guard codes, and username/password sign-ins go through cleanly.
- **Automatic QR code & saved password login:** Picking **Scan with my phone** now automatically asks Steam for your QR code without an extra click. Picking **Use username & password** saves your typed details directly into your local config file (with a `.bak` backup) before starting so sign-in finishes cleanly.
- **Pure Cinema Glass everywhere (no generic white look):** Removed the old Light theme and theme toggle completely. Existing installs upgrade straight into the rich dark obsidian, frosted glass, and antique-gold **Cinema Glass** theme across the startup logo, Setup Guide, main dashboard, Account page, Technical view, and About page.
- **Setup Guide dialog first on fresh installs:** New installs open straight into the Setup Guide with a clear choice right up front — **Guided setup (Recommended)** or **Manual / own JSON** — and removed redundant setup banners from **Now playing**.
- **Cancel available anytime while connecting:** Added a **Cancel connection** button on every waiting screen of Step 4 so you can stop and go back at any moment.

## [1.0.5] — 2026-12-22

Makes JSON setup much cleaner by separating **Upload** from **Generate**, and splitting **Generate** into **Mandatory** (default) and **Optional (Experts)** tabs.

- **Upload / Generate JSON switch:** Choose clearly between uploading an existing `ASF.json` / `<Profile>.json` file or generating a new one right inside the **Account** page.
- **Mandatory tab (shown by default):** Displays only the essential fields — profile name, Steam login username (with exact sign-in reminder), Steam password (blank for phone QR), and **Keep me signed in**.
- **Optional (Experts) tab:** Organizes secondary/advanced options — 64-bit Steam ID, online status, custom idle label, local connection port, local control password, and update channel — neatly out of the way for power users.
- **Preserves custom imported keys:** Any extra fields from an uploaded JSON file remain untouched when saving edits.
- **Startup logo intro:** Shows the Time Turner hourglass logo and wordmark briefly on launch in the matching Cinema Glass style, then smoothly fades into the app (or the 4-step guided setup on first run).

## [1.0.4] — 2026-12-22

Locks **Cinema Glass** as the standard opening layout, ensures the calm guided setup appears first on brand-new installs, and fixes slow/stuck Steam connections.

- **Cinema Glass default opening view:** Time Turner always opens directly into the clean **Cinema Timeline × Atmospheric Glass** Simple view on launch (with **Technical** still one click away).
- **Guided setup first on new installs:** Every brand-new install opens straight into the 4-step guided setup (and highlights any existing ArchiSteamFarm setup found with a one-click **Use existing setup & open** button). Updates from earlier versions skip straight in.
- **Cancel button while connecting:** Added a real **Cancel connection** button on the setup connecting screen and **Cancel & stop** on **Now playing** so you can stop a stuck sign-in attempt immediately.
- **Live elapsed timer & plain-English status:** Shows how long Steam has been connecting alongside the latest engine message (e.g. rejected login, cooldown wait, or timeout) so it is never a black box.
- **Clearer Steam login labels:** Explicitly notes that Steam requires your exact **login username** — not your display nickname, email address, or 17-digit Steam ID.
- **Automatic profile detection:** Polls `/Api/Bot/ASF` so Time Turner picks up your existing account even if it uses a custom profile filename.

## [1.0.3] — 2026-12-22

Prevents duplicate app/tray instances and protects your existing ArchiSteamFarm settings files.

- **Single instance only:** Opening Time Turner while it is already running (even minimized near your Windows clock) now brings the existing window to the front instead of creating a second copy or duplicate tray icon.
- **Uses existing ArchiSteamFarm files first:** When Time Turner locates your ArchiSteamFarm folder, it analyzes `ASF.json` and your existing profile `.json` first and loads them directly — without overwriting anything on startup.
- **Writes JSON only when you edit & save:** Starting the engine only creates initial files if none exist yet. Updating files happens only when you explicitly click **Save edits to JSON** (and automatically saves a `.bak` safety backup before replacing).
- **Reload from folder button:** Easily re-read your existing ArchiSteamFarm files anytime on the **Account** tab.

## [1.0.2] — 2026-12-22

Streamlines first-time setup with a calm, plain-English 4-step guide (existing users updating from `1.0.0` or `1.0.1` skip straight into the app).

- **New First-Time Setup Guide:** Walks new users through Welcome (or importing an existing settings file), one-click helper setup, choosing **Scan with my phone** vs. **Use username & password**, and live QR / Steam Guard confirmation — with minimal technical wording.
- **Updates skip setup automatically:** Existing installs from earlier versions are preserved automatically so you only ever see the setup guide on a brand-new install (or when you click **Open setup guide** inside **Account**).
- **Simpler Account page:** Rarely changed technical fields (profile name, 64-bit Steam ID, custom idle label, local port, and control password) are tucked neatly inside a collapsed **Advanced options** drawer.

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
