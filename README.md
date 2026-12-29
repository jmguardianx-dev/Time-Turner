<p align="center">
  <img src="docs/assets/time-turner-logo.png" alt="Time Turner logo" width="128" />
</p>

<h1 align="center">Time Turner</h1>

<p align="center">
  A Windows app that runs ArchiSteamFarm for you, with your games, hours and hour limits on one screen.
</p>

<p align="center">
  <a href="https://github.com/jmguardianx-dev/Time-Turner/releases/latest">
    <img src="https://img.shields.io/github/v/release/jmguardianx-dev/Time-Turner?label=Latest%20release&color=c8a45d" alt="Latest release" />
  </a>
  <a href="https://github.com/jmguardianx-dev/Time-Turner/actions/workflows/build-windows.yml">
    <img src="https://github.com/jmguardianx-dev/Time-Turner/actions/workflows/build-windows.yml/badge.svg" alt="Windows build status" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011-c8a45d" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/License-Apache%202.0-4e9f72" alt="Apache 2.0 license" />
</p>

<p align="center">
  <img src="docs/assets/screenshot-now-playing.png" alt="The Now playing page with three games running" width="100%" />
</p>

[ArchiSteamFarm](https://github.com/JustArchiNET/ArchiSteamFarm) (ASF) runs Steam games in the background to collect trading cards and playtime. Time Turner uses it for playtime only. It normally lives in a black text window and wants its settings written by hand in JSON. I wanted something I could click, so Time Turner starts ASF in the background, writes the settings files and shows what is running. It is built for one Steam account.

## What it does

- Finds games by name and shows their cover art, so you don't have to look up app IDs.
- Runs up to 32 games at once, which is Steam's own limit.
- Counts hours per game for this session, today and all time, and saves them to a CSV file if you want a copy.
- Works out how long to run a game from the hours you have and the hours you want.
- Stops a game when it reaches the hour limit you set. The others carry on, unless you tell it to stop everything.
- Runs only the games you chose. ASF normally also runs every game that still has trading cards to drop. Time Turner switches that off in its settings, and there is no option to turn it back on.
- Sticks to the days and hours you allow, with a daily cap if you set one.
- Keeps the PC awake while games run, if you want. The screen can still turn off.
- Closes itself, puts the PC to sleep or shuts it down once every game has reached its limit. You get 60 seconds to cancel.
- Signs in with a QR code, phone approval, a Steam Guard code, or your login name and password.
- Reads the ASF settings files you already have, and keeps a backup before changing one.

"Open raw log" on the Now playing page shows what ASF is writing, your account's JSON file and a box for typing ASF commands. "Check for updates" is on the About page.

<p align="center">
  <img src="docs/assets/screenshot-games-hours.png" alt="The Games & hours page with current and target hours" width="100%" />
</p>

## Install it

1. Go to the [latest release](https://github.com/jmguardianx-dev/Time-Turner/releases/latest) and download one of the two files under Assets. `Setup.exe` installs it. `Portable.exe` runs without installing.
2. Open Time Turner. The guide downloads ASF, or you can point it at the folder where you already have it.
3. Sign in to Steam. Your account name and picture appear in the top bar once it works.
4. Open Games & hours, search for a game and set a target or limit if you want one.

Closing the window doesn't stop anything: Time Turner stays next to the Windows clock until you quit it from there. It doesn't start with Windows.

## Before you use it

Valve's [Subscriber Agreement](https://store.steampowered.com/subscriber_agreement/) doesn't allow bots to add playtime, and it can restrict accounts that do. Use this at your own risk.

## Where your data is kept

Everything is on your PC:

- Settings: `%APPDATA%\TimeTurner\settings.json`
- Hours and activity: `%APPDATA%\TimeTurner\hours.json`
- ASF settings, including your Steam password if you save it: the `config` folder inside your ASF folder

Game names and cover art come from the Steam store. Sign-in goes from ASF to Steam. Checking for updates asks GitHub, only when you press the button.

## Credits

Made by [jmguardianx-dev](https://github.com/jmguardianx-dev).

It depends on [ArchiSteamFarm](https://github.com/JustArchiNET/ArchiSteamFarm) by JustArchiNET (Apache 2.0), which does all the talking to Steam through [SteamKit2](https://github.com/SteamRE/SteamKit) (LGPL 2.1). The app is made with [Tauri](https://tauri.app), React, TypeScript and [Lucide](https://lucide.dev) icons.

Steam and the game artwork belong to Valve and the game publishers. Time Turner has no connection to Valve, JustArchiNET or Warner Bros.

## License

[Apache License 2.0](LICENSE)
