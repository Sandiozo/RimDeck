<p align="center"><img src="logo.png" alt="RimDeck" width="420"></p>

# Feature reference

A fast mod manager for RimWorld 1.6 and the 1.7 alpha (1.4–1.5 work too), on Windows, macOS and Linux, with a compact, keyboard-friendly interface in dark or light.

## Getting started

- **Install:** from [Releases](https://github.com/Sandiozo/RimDeck/releases): `RimDeck-Setup-<version>.exe` on Windows (start-menu and desktop shortcuts, uninstaller), the `.dmg` for Apple Silicon or Intel on macOS, the `.AppImage` or `.deb` on Linux. The packages are unsigned, so Windows SmartScreen or macOS may show a warning the first time (the README says how to get past it). The Windows install and the Linux AppImage update themselves from GitHub releases; the `.deb` downloads an update and installs it when you choose to restart; macOS tells you when there is a new version.
- **From source:** `npm install`, then `npm run dev`. On npm 11, run `node node_modules/electron/install.js` once if the Electron binary is missing.
- **Build the installer:** `npm run dist` on Windows, `npm run dist:mac` or `npm run dist:linux` on those systems. **Publish a release:** bump `version` in package.json, write `RELEASE_NOTES.md`, push, then `npm run release` (needs the GitHub CLI logged in to an account that can write to the repository). It builds once and uploads the Windows installer, its blockmap and `latest.yml` together, which auto-update needs to match. Publishing the release starts the *macOS and Linux builds* workflow, which builds those packages, checks that each one starts, and attaches them to the release.
- **README screenshots:** set `RD_GAME_DIR` (the RimWorld folder) and `RD_WORKSHOP_DIR` (Steam's `workshop/content/294100` folder), then `npm run screenshots`. It never opens your own RimDeck data: it builds a demo setup in a temp folder (a made-up mod list picked from the installed Workshop mods, made-up saves and game log, no mod settings files; the game and Workshop folders are only read), runs the app on that, and saves to `docs/screenshots/`. Screens that show local paths (Settings, Game log) are skipped. `python scripts/make-hero.py` then rebuilds `docs/hero.jpg` (needs Pillow).

On first start RimDeck reads your paths from RimSort (or finds RimWorld through Steam), and imports RimSort's rules, ignored mods, colors and notes.

## What it does

| Area | Details |
|---|---|
| Scanning | Reads every `About.xml`, `loadFolders.xml`, `*ByVersion` rule and version folder for the running game version. ~250 ms for 360 mods. |
| Speed with large lists | The mod lists draw only the rows on screen, so a couple of thousand mods scroll, filter and select as quickly as a few hundred. Scanning and the heavy reading (defs, textures, mod DLLs, the game log, DDS previews) run in background workers, so the window keeps responding; if workers can't start on a system, RimDeck does the same work in the main process. |
| Load order | Drag and drop between and within lists, multi-select (Ctrl/Shift), Alt+↑/↓ to move, double-click or Enter to toggle, undo/redo. Activating a mod also activates the mods it requires. |
| Auto-sort | Topological sort using About.xml rules, dependencies, RimSort's community rules database and your own rules. Three styles: group by category, keep my order, alphabetical. A **preview shows every move and why** before anything changes, and rule loops between mods are reported. |
| Live problems | Missing or inactive dependencies, broken load-order rules, incompatibilities, duplicates, mods not marked for your game version, mods listed but not installed. Each comes with one-click fixes. Hover a mod's warning icon for details. Updated replacements for outdated mods come from the *Use This Instead* database. |
| Harmony analysis | Reads mod DLLs without running them and lists every Harmony patch (prefix, postfix, transpiler, finalizer, manual). Shows which other active mods patch the same game methods. |
| Game log | Parses `Player.log` (including the 1.7 format), groups repeated errors by stack trace, and names the mods most likely responsible (from stack frames, Harmony patch info and mod namespaces). |
| Texture conflicts | Finds every texture path shipped by more than one active mod and shows which one the game uses (the last loaded). Per-mod "shown / hidden" counts flag mods that are mostly overridden. Compare side by side, with a slider, or as a pixel difference; **Use this one** picks a single texture: the texture is copied into a small local mod, *RimDeck Texture Picks*, which RimDeck keeps active and last, so you can mix textures from different mods. *Undo pick* deletes the copy; the original mods are never touched. **Mod wins all** moves the whole mod below the others instead. DDS textures are decoded for preview (BC1–BC7 and uncompressed). |
| Research tree | Every active mod's research projects on their tabs and positions (after XML patches, including Research Reinvented's coordinate patches), with prerequisite lines, pan and zoom, search, and per-mod filtering. Click a project for its mod, cost, prerequisites, what it leads to, what it unlocks, and which mods patched it. Flags overlapping nodes, missing prerequisites and loops. Layout changes that mods make in code at runtime are not shown. |
| Items | Every item your load order adds, with icons from the mods' textures. *Same name* groups different items that share a name (e.g. clay from three mods); *Replaced* lists items one mod redefines over another. "Where it's used" searches the mod files for the item. |
| XML analysis | Indexes every Defs and Patches file of your active mods (about 9,000 files, ~2 s the first time, cached after). Lists defs that two mods both define and values two mods both replace, and which one the game ends up using. When a mod overrides another mod's XML *and* refers to it (FindMod, MayRequire, or inherits its abstract defs), RimDeck infers "load after" and the sorter uses it, without overriding any explicit rule. |
| Search mod files | Full-text search across all Defs and Patches XML, plus "defined by / patched by" for any defName. Game-log errors that name a def link directly to a search. |
| Since you last played | Compares against the last launch from RimDeck, or the game log's start time if you launched elsewhere: updated, newly installed, removed, turned on and off. Links to each mod's Steam change notes; `is:changed` filters the lists. |
| Mod settings | A page in the sidebar lists every mod with settings (active mods first) and edits them without starting the game. RimWorld only saves settings that differ from their defaults, so RimDeck reads each mod's settings, types and defaults from its DLL (without running it) and shows them all, including mods whose settings were never changed, nested settings and settings saved through the mod's own helper methods. Labels, tooltips and slider limits come from the mod's own settings window, translated through its English language files. Lists and dictionaries can have entries added and removed; ranges, colours and choices get matching controls. Editing: switches for True/False, fields for numbers and text, and dictionaries shown as name → value. Refuses to save while RimWorld is running, and backs up the old file first. "Reset" moves the file aside so the game recreates defaults. Leftover settings from uninstalled mods can be moved to a backup folder. |
| Saves | Shows which mods each save used, what's missing (with Workshop links) and what differs. Can load a save's mod list, or **Play this save** (switches to the save's mods, saves, starts the game and opens that save through the small Continue helper mod). |
| Load time | Measures your last startup from the game log (engine start, loading mods/XML/textures, mod startup code, save loading) and estimates each mod's share from what it ships: textures, sounds, defs, patches (flags slow `//` patch searches), code and Harmony patches. |
| Appearance | Steel-and-rust dark theme, a parchment light theme, or System to follow the operating system (Settings → Appearance and data). Seven accent colours. |
| Platforms | Windows, macOS (Apple Silicon and Intel) and Linux (AppImage or .deb). RimDeck finds Steam, Flatpak Steam and RimSort on each, and the game inside `RimWorldMac.app` on macOS. Works with RimWorld 1.6 and the 1.7 alpha, and 1.4–1.5. |
| Game installs | Manage several RimWorld copies (for example 1.6 next to 1.7) in Settings → Game installs: add, rename and remove them. Each install has its own folders, backups and play history. An install can use a separate data folder: RimDeck launches it with `-savedatafolder`, so its saves, mod settings and ModsConfig.xml stay separate. Workshop mods are shared. |
| Game version | Check mods against another version than the installed one (Settings → Game version), e.g. when planning a 1.6 list. |
| Updates | RimDeck checks GitHub for new versions at startup and every few hours. Windows and the Linux AppImage download and install them; the `.deb` downloads them and installs only when you choose to restart, because the system's package manager asks for your password; macOS shows the new version with a download button, because unsigned Mac apps can't update themselves. |
| Find a broken mod | Binary search: disables half of the suspects at a time, keeping dependencies intact, until one mod is left. Then restores your list. |
| Workshop downloads | **Downloads & updates** panel. Paste Workshop links or ids, or click *Download* on a missing dependency, a listed-but-not-installed mod, a replacement suggestion, or a save's missing mods. SteamCMD (anonymous login, no Steam account needed) is installed on first use into `%APPDATA%/RimDeck/steamcmd`. Items download in batches of 20, timeouts are retried, and each item is moved into your local mods folder as soon as it finishes. |
| Update checks | Compares every Workshop-linked mod against the public `GetPublishedFileDetails` API (no key needed). The installed version comes from Steam's `appworkshop_294100.acf` for subscribed mods, RimDeck's own download record for mods it installed, or file dates as a last resort. Local copies update in place; for subscribed mods RimDeck points you to Steam, which owns that folder. |
| Collections & sharing | Paste a Workshop collection link (Downloads view, or *Import Workshop collection* in the palette). Nested collections are followed. Each mod shows as active, installed or missing; download the missing ones, or *Use as mod list* to make the collection the working load order (Core, your active DLCs and Harmony first, required mods pulled in, then the sort preview). After downloads finish, *Apply again* picks up the new mods. **Profiles → Copy as text / Copy Workshop IDs** shares your active list. |
| Steam account (optional) | Downloads are anonymous by default. Under *Downloads → Steam account* you can log in for the few items that need an account owning RimWorld. RimDeck first tries SteamCMD's saved session and only asks for the password if there is none; the password goes to SteamCMD as a process argument and is never stored or logged. Only the account name and a logged-in flag are kept (`steamcmd/rimdeck-account.json`). SteamCMD ignores piped stdin on Windows and buffers its output, so RimDeck reads prompts live from `steamcmd/logs/console_log.txt`; when Steam Guard asks for a code, RimDeck ends that run, asks you for the code and logs in again with it. A "confirm in the Steam Mobile app" wait shows a message and a Cancel button. Anonymous failures that look like ownership problems get a *Log in* hint. |
| Profiles and backups | A profile combines a game install (and therefore a game version) with its own mods and load order. Switch profiles from the title bar or the Profiles view; switching writes the profile's mods to ModsConfig.xml. Saving the load order updates the active profile. Profiles can be created from the current load order, duplicated, renamed, or imported from XML (RimSort/RimPy/ModsConfig format) or a `.rws` save. ModsConfig.xml is backed up automatically before every save; the last 30 backups are kept. If ModsConfig.xml was changed outside RimDeck (by the game or another tool), the active profile takes the file's list instead of writing its older one back, and the list it had is kept among the backups. |
| Organizing | Colors, tags, notes and category overrides per mod. Filter syntax: `is:error`, `is:warning`, `is:outdated`, `is:local`, `is:workshop`, `cat:library`, `tag:x`, `author:x`, `has:dll`, `-negate`. Each list has its own filter. |
| Live updates | Watches the mod folders (Workshop downloads, manual installs) and ModsConfig.xml. If the game changes the config, RimDeck asks before reloading it. |
| Bug reports | *Report a bug* (the bug button under Settings, Settings → Help, or the command palette) shows the whole report before it goes anywhere: your description, RimDeck, system and game versions, mod counts, DLCs, sort settings, RimDeck's recent errors and, if you choose, your active mod list, with your home folder and user name removed from paths. Open it as a new GitHub issue (the full report is also copied, in case the link had to be cut short), copy it, or save it to a file. RimDeck logs its own errors and crashes in `logs/crash.log` and offers a report after a problem or after a run that did not close normally. **Nothing is ever sent automatically.** |
| Safety | Of the game's own files, RimDeck changes only ModsConfig.xml and the mod settings you save in the editor, each after a backup. ModsConfig.xml is written atomically and left alone if it could not be backed up first; backups get unique, time-stamped names, so one can't overwrite another. A settings file of RimDeck's own that can't be read is tried again and then set aside as `<name>.damaged-<time>`, never silently replaced with defaults. The newest save is backed up on every launch. Downloads only add folders to the local mods folder, and a new copy is swapped in only once it is complete; the old one goes to the Recycle Bin or Trash (or `replaced-mods` in RimDeck's data folder if that fails) after you confirm. RimDeck never writes into Steam's Workshop folder, never runs mod code, asks before closing with unsaved changes, and runs only once at a time. |

Shortcuts: `Ctrl K` palette, `Ctrl S` save, `Ctrl Shift S` sort, `Ctrl Z / Y` undo/redo, `F5` save and play.

## File locations

RimDeck's data folder is `%APPDATA%/RimDeck/` on Windows, `~/Library/Application Support/RimDeck/` on macOS and `~/.config/RimDeck/` on Linux. The paths below use the Windows one.

- Settings, tags/notes, lists: `%APPDATA%/RimDeck/` (`settings.json`, `user.json`)
- ModsConfig backups: `%APPDATA%/RimDeck/backups/`
- Save backups: `%APPDATA%/RimDeck/save-backups/`
- Cached rule databases and thumbnails: `%APPDATA%/RimDeck/db`, `/thumbs`
- RimDeck's own error and freeze logs: `%APPDATA%/RimDeck/logs/` (`crash.log`, `responsiveness.log`)
- SteamCMD and its staging folder: `%APPDATA%/RimDeck/steamcmd/`; record of what RimDeck downloaded: `downloads.json`

### Why downloads are moved into the mods folder

RimWorld only loads mods from `Data/`, `Mods/` and Steam's Workshop folder. Leaving downloads in SteamCMD's content folder and scanning it as an extra root would show them in RimDeck but the game would never load them. So each finished item is moved from `steamcmd/steamapps/workshop/content/294100/<id>` into `<local mods>/<id>` (renamed when on the same drive, copied then removed from staging otherwise), and `About/PublishedFileId.txt` is added if missing so the copy stays linked to its Workshop page. RimSort instead points SteamCMD's content folder at the mods folder with a symlink; moving keeps SteamCMD from ever writing into your mods folder directly. Before each batch RimDeck deletes SteamCMD's own `appworkshop_294100.acf` (in its private folder), because SteamCMD otherwise skips items it thinks are already installed.

## Code layout

```
src/shared/     types, sort (Kahn + explanations), validate (live problems), graph (rules → edges), bugreport (report text, issue link)
src/main/core/  scanner, modsconfig, paths, rulesdb, saves, logs, harmony (ECMA-335 reader), rimsort import,
                steamcmd (install, batch runs, download queue), workshop (Steam Web API, ACF reader)
src/main/workers/  the worker pool and the heavy reading tasks that run in it (scan, XML index, defs, textures,
                DLLs, game log, DDS), with the same tasks as an in-process fallback
src/main/       service (API), index (Electron window, IPC, image protocol, dev HTTP bridge on :5199),
                crashlog (RimDeck's own error log, personal paths removed)
src/renderer/   React UI (zustand store, components, views); virtual.ts and useVirtual.tsx draw only the
                visible rows of the mod lists
```

In dev mode the main process also serves the API over HTTP on `127.0.0.1:5199`, so the UI can be opened in a normal browser at `http://localhost:5173`.

## Not yet implemented

PNG→DDS texture conversion, XML patch simulation (finding failing patches before launch), translations.
