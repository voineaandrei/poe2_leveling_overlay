# Path of Levelling 2 (fork)

A levelling overlay for Path of Exile 2.

Current version: **0.1.49**

## Download
Get it from this fork's [Releases](https://github.com/voineaandrei/poe2_leveling_overlay/releases) page:
- **`Path-Of-Levelling-2-Setup-<version>.exe`**: installer. It installs for your Windows user (no admin needed), adds Start Menu/Desktop shortcuts, and **updates itself from this fork's releases**.
- **`Path-Of-Levelling-2-<version>-portable.exe`**: a single exe you can keep anywhere. It installs nothing and **never updates itself**.

Settings, builds, edited notes and reward progress live in `%APPDATA%`, so both versions share them and updates keep them.

The original documentation (quick start, customising notes, gem setups) still applies: https://kami-guru.github.io/path-of-levelling-2/

## Features
From the original:
 - Act and Zone notes that update automatically when you change zone
 - Gem Setups that update automatically when you level up
 - Level Diff (player vs monster level) and EXP modifier, updated on level up and zone change
 - Zone layout images
 - Builds: per-build Act/Zone notes (can be copied from another build) and per-build Gem Setups at level breakpoints
 - Resizable/movable overlay elements, adjustable font size

Added in this fork:
 - **Rewritten zone notes (0.5)**: each zone starts with a short `!` summary of what to do (verb first: "Kill Beira, Exit > Ogham Village"), followed by short tips. Optional zones start with an **OPTIONAL ZONE** badge. Bosses, rewards and optional zones were checked against poe2db (v0.5).
 - **Notes highlighting** (display only, the text you save is never changed):
     - "Kill ..." in red, "Exit >" in green, destinations ("Waypoint > ...", "TP > Town") in cyan
     - Rewards coloured by type: Passive Points green, +Life red, Fire/Cold/Lightning res orange/blue/yellow, Spirit violet, Mana blue, gem rewards ("Lvl 2 Skill") purple
     - In the act notes, monsters to kill and quest items to pick up are coloured too, and "Flasks" (the levels to buy flasks at) is red
 - **Reward tracking**: reads Client.txt ("You have received 2 Passive Skill Points"...) and ticks the matching act notes line with a ✓. Progress is kept per character, and on startup only the part of the log written while the overlay was closed is read.
 - **Custom global hotkeys** (General Settings). Defaults: Ctrl+Alt+Capslock hide/show everything, Ctrl+Alt+S settings, Ctrl+Alt+Z zone notes, Ctrl+Alt+N act notes, Ctrl+Alt+I layout images, Ctrl+Alt+L level tracker, Ctrl+Alt+G gem tracker
 - **Hide/Show button** that is always on screen and can be dragged while settings are open, plus a tray menu (Hide/Show Overlay, Open Settings)
 - **Updates**: the installer checks this fork's releases on startup and every 4 hours, downloads new versions in the background and shows them in Settings and in the tray menu. "Restart to update" in the tray installs the update and starts the overlay again. The portable exe only says that a new version exists and links to it.
 - **Settings survive updates and restarts**, including which overlay elements you hid. If an update finds a settings value it can't read, only that value goes back to its default (the old file is kept as `*-backup.json`), instead of resetting everything.
 - **Background opacity** per overlay element. Only the grey background fades; the text gets an outline to stay readable.
 - **Font size per overlay element** (zone notes, level tracker, gem tracker)
 - **Act notes can be collapsed** inside the zone notes overlay
 - **Gem names coloured by attribute** (str red, dex green, int blue, hybrids both) in the Gem Tracker, with common shorthands recognised. Data comes from RePoE; run `node scripts/updatePoe2Gems.mjs` after a game patch.
 - **Settings fixes**: textboxes grow with their content (wrapped lines no longer break them), switching settings pages warns about unsaved changes, new builds start empty instead of copying unsaved edits, gem setups no longer get an extra empty line
 - **Log reading fixes**: when several level ups or zone changes arrive at once, the last one wins, and half-written lines are never missed

## Building from source
```
npm install
npm run dev                  # run in development
```
Portable exe only (for local testing, nothing is uploaded):
```
npm run transpile:electron && npm run build && npx electron-builder --win portable --x64 -p never
```
Release (installer + portable, uploaded as a GitHub Release of this fork). Bump `"version"` in `package.json` first and set a `GH_TOKEN` with write access to the repo:
```
npm run dist:win
```
The installer looks for updates in the repo set under `"publish"` in `package.json` (`voineaandrei/poe2_leveling_overlay`). A release must be published (not a draft or pre-release) and contain the installer, its `.blockmap` and `latest.yml`.

## Known issues / To-do
 - A few note details were not confirmed online: the Brambleghast / Rotten Druid rewards, where the shark fin is handed in (Kaimana vs Ngakanu), and the Utzaal boss. Lightless Passage, Eye of Hinekora, Halls of the Dead and Trial of the Ancestors are marked optional, but that is less certain than for the other optional zones.
 - Reward ticks are matched to the exact act notes line text, so editing a line loses its saved tick
 - Show the diff between gem setups (new / upgraded / removed gems)
 - Hide images/notes/gem setups after a set time in each zone
 - Put the overlay on a second monitor
