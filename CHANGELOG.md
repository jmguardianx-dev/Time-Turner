# Changelog

Downloads for every version are on the [releases page](https://github.com/jmguardianx-dev/Time-Turner/releases).

## 2.3.0 (29 December 2026)

- New bar under your games on Now playing. "Keep this PC awake" stops Windows from going to sleep while games run.
- The same bar has "When every game is done": close Time Turner, put the PC to sleep or shut it down after the last game reaches its hour limit. A 60-second countdown lets you cancel, and the choice resets each time you close the app. Pausing games yourself never sets it off.
- "Check for updates" on the About page.
- Removed the Technical view. "Open raw log" now opens the log over the page, with your account file and the command box next to it. ASF.json is no longer shown, because Time Turner looks after that file itself. Your Steam password is hidden when the account file is shown or copied.
- Removed the sample preview.

## 2.2.0 (23 December 2026)

- Enter the hours Steam shows for a game now and the target you want. Time Turner shows the difference, runs the game for that long and stops it.
- You can also just set the hours to run. Type any number, or use the - and + buttons to change it by half an hour.
- Only the games you chose run. Before this, every game with trading cards left also ran without asking. Collecting cards is gone from the app, along with its settings.
- ASF is told not to start games by itself, so nothing else runs while it signs in. This changes one setting (FarmingPreferences) in your account file the next time you connect, and a backup is kept.
- Removed the 24-hour timeline and the trading card list from Now playing.
- Game pictures and the large banner are sharper.
- Running a game again after it reaches its limit keeps its logged hours.

## 2.1.1 (23 December 2026)

- Start and Resume all now show a spinner and say what they are waiting for: connecting, checking for cards, or starting.
- Pressing Start several times no longer makes it slower. Each press used to throw away the trading card check and begin it again.
- "Started your games" is logged when the games are running. It used to appear as soon as you pressed the button.
- Rewrote the text in the app, the README and this file, and replaced the screenshots, which still showed the old light theme.

## 2.1.0 (22 December 2026)

- Fixed Steam sign-in. Phone approval, Steam Guard codes, email codes, passwords and family PINs each have their own step now. Before this, the phone question was never answered and passwords didn't reach ASF.
- Existing ASF settings files are loaded as they are, and each game is listed by name. Connecting changes a file only when something needed for sign-in is missing.
- The top bar and Account page show which account is connected, or why it isn't.
- Fixed ASF refusing to start. Time Turner used to kill it, ASF counted that as a crash, and after a few of those it gave up.
- Pausing stops every game. Chosen games and card games can run together, and they start again after a lost connection.
- Hours are counted only for games that are running, including while the window is hidden.
- ASF is restarted if it closes by itself, when that rule is on.
- The first original of a settings file is kept as `.original.bak`, and settings Time Turner doesn't know are left in place.
- The setup guide opens once more after this update, because older versions marked it as finished even when sign-in had failed.

## 2.0.0 (22 December 2026)

- Fixed QR and password sign-in getting stuck on "Disconnected from Steam". ASF was closing its hidden sign-in prompt straight away.
- "Scan with my phone" asks Steam for the QR code without a second click.
- Removed the light theme.
- New installs open on a choice between the guided setup and setting it up by hand.
- Every waiting screen in the guide has a Cancel button.

## 1.0.5 (22 December 2026)

- The Account page has separate tabs for uploading a JSON file and generating one. The required fields come first and the rest are under Optional.
- Extra settings in an uploaded file are kept when you save.
- Added the logo screen at startup.

## 1.0.4 (22 December 2026)

- New installs start with the setup guide, which also points out an ASF folder it finds on the PC.
- Added Cancel buttons while connecting, with a timer and the latest message from ASF.
- The login field explains that Steam wants your login name, not your nickname, email address or Steam ID.
- Existing accounts are picked up even when their settings file has a custom name.

## 1.0.3 (22 December 2026)

- Opening Time Turner twice brings the first window forward. It used to start a second copy.
- Existing ASF files are read first and changed only when you press save. A `.bak` copy is made before that.
- Added a button to read the files again.

## 1.0.2 (22 December 2026)

- Added the setup guide for new installs. Older installs skip it.
- Moved the rarely used Account fields into Advanced options.

## 1.0.1 (22 December 2026)

- Fixed the missing QR code. ASF first asks whether you want a QR code or a password, and Time Turner was showing a text box for that question.
- The QR code stays on screen until you approve it, with a link you can copy as a fallback.
- Status is checked every 1.5 seconds while signing in (it was 5).

## 1.0.0 (22 December 2026)

First release. Game search with cover art, hours per game with limits, trading cards and chosen games together, schedules, a JSON builder and importer, Steam Guard sign-in, and a Technical view with the raw log.
