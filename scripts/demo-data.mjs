// Makes a demo RimDeck setup for the README screenshots. The installed game and Workshop mods are only read;
// everything personal is made up: the mod list, the RimWorld config folder, saves, game log and RimDeck's
// own app data. Nothing is written outside the demo folder.
//
//   node scripts/demo-data.mjs [root] --game <RimWorld folder> --workshop <Workshop content/294100 folder> [--capture]
//
// The two folders can also come from RD_GAME_DIR and RD_WORKSHOP_DIR. The root defaults to <temp>/rimdeck-demo
// and is deleted and rebuilt, but only if it is empty or was made by this script. --capture then runs the
// built app in screenshot mode on the demo (see src/main/screenshotmode.ts).
//
// The same installed mods always give the same list; only dates follow the clock, so "2 hours ago" stays true.
// Mods are read with RimDeck's own scanner and ordered with its own sorter (Node runs the .ts files directly).
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const positional = args.filter((a, i) => !a.startsWith('--') && !['--game', '--workshop'].includes(args[i - 1]))
const CAPTURE = args.includes('--capture')
const ROOT = resolve(positional[0] ?? process.env.RD_DEMO ?? join(tmpdir(), 'rimdeck-demo'))
const GAME = opt('--game') ?? process.env.RD_GAME_DIR
const WORKSHOP = opt('--workshop') ?? process.env.RD_WORKSHOP_DIR
const MARKER = 'rimdeck-demo.json'
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const NOW = Date.now()
const DAY = 86400000
const HOUR = 3600000
const P = { appData: join(ROOT, 'RimDeck'), data: join(ROOT, 'RimWorld by Ludeon Studios'), local: join(ROOT, 'Mods') }
P.config = join(P.data, 'Config')
P.saves = join(P.data, 'Saves')

function fail(msg) {
  console.error(msg)
  process.exit(1)
}
if (!GAME || !existsSync(join(GAME, 'Data', 'Core')))
  fail('Give the RimWorld folder (the one with Data/Core) with --game <folder> or RD_GAME_DIR. It is only read.')
if (!WORKSHOP || !existsSync(WORKSHOP))
  fail('Give the Workshop folder (steamapps/workshop/content/294100) with --workshop <folder> or RD_WORKSHOP_DIR. It is only read.')

// ---------------------------------------------------------------------------------------------------
// Helpers

function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
// mulberry32, so the same mods give the same choices on every run
function rng(seed) {
  let a = hash(seed)
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.int = (lo, hi) => Math.floor(lo + next() * (hi - lo + 1))
  next.pick = (list) => list[Math.floor(next() * list.length)]
  return next
}
const byHash = (seed) => (a, b) => hash(seed + a.packageId) - hash(seed + b.packageId)
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const li = (list, pad) => list.map((x) => `${pad}<li>${xml(x)}</li>`).join('\n')
async function put(path, data) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, data)
}
const touch = (path, ms) => utimes(path, new Date(ms), new Date(ms))

// Only a folder this script made (or an empty one) is ever deleted.
async function clearRoot() {
  const inside = (a, b) => a === b || a.startsWith(b + '\\') || a.startsWith(b + '/')
  if (dirname(ROOT) === ROOT || inside(REPO, ROOT) || inside(resolve(GAME), ROOT) || inside(resolve(WORKSHOP), ROOT) || inside(ROOT, resolve(GAME)) || inside(ROOT, resolve(WORKSHOP)))
    fail(`Refusing to use ${ROOT} as the demo folder.`)
  if (!existsSync(ROOT)) return
  const entries = readdirSync(ROOT)
  if (entries.length && !entries.includes(MARKER)) fail(`${ROOT} is not empty and is not a RimDeck demo folder (no ${MARKER}); leaving it alone.`)
  await rm(ROOT, { recursive: true, force: true, maxRetries: 5 })
}

// ---------------------------------------------------------------------------------------------------
// The mod list: a fixed-size, hash-picked selection of the installed Workshop mods with their dependencies,
// sorted by RimDeck's own sorter and then put slightly out of order so the sort preview has work to do.

const TARGET = 140

async function pickMods(scanAll, sortMods, major) {
  const all = await scanAll({ gameDir: GAME, workshopDir: WORKSHOP, localModsDir: '', configDir: '' }, major)
  const OFFICIAL = ['ludeon.rimworld', 'ludeon.rimworld.royalty', 'ludeon.rimworld.ideology', 'ludeon.rimworld.biotech', 'ludeon.rimworld.anomaly', 'ludeon.rimworld.odyssey']
  const rank = (m) => (OFFICIAL.includes(m.packageId) ? OFFICIAL.indexOf(m.packageId) : 99)
  const game = all.filter((m) => m.source === 'core' || m.source === 'dlc').sort((a, b) => rank(a) - rank(b))
  const gameIds = new Set(game.map((m) => m.packageId))
  const byPid = new Map()
  for (const m of all) if (m.source === 'workshop' && !m.aboutError && !byPid.has(m.packageId)) byPid.set(m.packageId, m)
  const ws = [...byPid.values()]
  const fits = (m) => m.supportedVersions.includes(major)
  const provider = (d) => [d.packageId, ...(d.alternatives ?? [])].find((id) => gameIds.has(id) || byPid.has(id))

  // The mod plus whatever it needs that is not chosen yet; null when something it needs is not installed.
  const chosen = new Map()
  const withDeps = (m, allowMissing = false) => {
    const add = new Map()
    const stack = [m]
    while (stack.length) {
      const x = stack.pop()
      if (chosen.has(x.packageId) || add.has(x.packageId)) continue
      add.set(x.packageId, x)
      for (const d of x.dependencies) {
        const p = provider(d)
        if (!p && !(allowMissing && x === m)) return null
        if (p && !gameIds.has(p)) stack.push(byPid.get(p))
      }
    }
    return [...add.values()]
  }
  const take = (list) => list.forEach((x) => chosen.set(x.packageId, x))

  for (const m of ws.filter(fits).sort(byHash('pick:'))) {
    if (chosen.size >= TARGET) break
    const add = withDeps(m)
    if (add && add.every(fits) && chosen.size + add.length <= TARGET + 5) take(add)
  }
  // A few natural problems: two mods not marked for this version and one whose dependency is not installed.
  let outdated = 0
  for (const m of ws.filter((m) => !fits(m) && m.supportedVersions.length).sort(byHash('old:'))) {
    const add = outdated < 2 && withDeps(m)
    if (add && add.length <= 2) {
      take(add)
      outdated++
    }
  }
  const lacking = ws.filter((m) => fits(m) && m.dependencies.some((d) => !provider(d))).sort(byHash('missing:'))[0]
  if (lacking) take(withDeps(lacking, true) ?? [])

  // Sorted the way RimDeck sorts, starting from a shuffled list so each group's order is arbitrary.
  const active = new Map([...game, ...chosen.values()].map((m) => [m.packageId, m]))
  const ids = [...game.map((m) => m.packageId), ...[...chosen.values()].sort(byHash('order:')).map((m) => m.packageId)]
  const opts = { mode: 'grouped', depsAsLoadAfter: true, categoryOf: (id) => active.get(id)?.category ?? 'content', nameOf: (id) => active.get(id)?.name ?? id }
  const order = sortMods(ids, active, opts).order

  // A handful of mods out of place, of different kinds, so the preview shows moves with different reasons.
  const r = rng('moves')
  const first = order.findIndex((id) => !gameIds.has(id) && active.get(id).category !== 'loader' && !active.get(id).loadBefore.includes('ludeon.rimworld'))
  const moved = new Set()
  const dependents = (id) => order.filter((x) => active.get(x)?.dependencies.some((d) => d.packageId === id))
  const move = (id, to) => {
    order.splice(order.indexOf(id), 1)
    order.splice(Math.max(first, Math.min(order.length, to)), 0, id)
    moved.add(id)
  }
  // Only mods with few rules are moved, so each move breaks one or two rules rather than a dozen.
  const rules = (m) => m.loadAfter.length + m.loadBefore.length + m.dependencies.length
  const pick = (test) => order.slice(first).filter((id) => !moved.has(id) && rules(active.get(id)) <= 2 && test(active.get(id))).sort((a, b) => hash('mv' + a) - hash('mv' + b))[0]
  const plan = [
    ['library', (id) => order.indexOf(dependents(id).at(-1) ?? id) + 1], // below the mods that need it
    ['library', (id) => order.indexOf(id) + r.int(15, 30)],
    ['patch', () => first + r.int(10, 40)], // up among the content
    ['patch', () => first + r.int(40, 70)],
    ['textures', () => first + r.int(0, 5)],
    ['utility', () => first + r.int(20, 50)],
    ['performance', () => first + r.int(5, 30)],
  ]
  for (const [cat, where] of plan) {
    const id = pick((m) => m.category === cat && (cat !== 'library' || [1, 2].includes(dependents(m.packageId).length)))
    if (id) move(id, where(id))
  }
  // A content mod moved just above the one mod it is told to load after.
  const after = (m) => m.loadAfter.filter((x) => active.has(x) && !gameIds.has(x))
  const late = pick((m) => m.category === 'content' && after(m).length === 1)
  if (late) move(late, order.indexOf(after(active.get(late))[0]))

  // One dependency left inactive (installed, not in the list): needed by exactly one mod, needing nothing itself.
  const needers = new Map()
  for (const m of chosen.values()) for (const d of m.dependencies) needers.set(provider(d), [...(needers.get(provider(d)) ?? []), m.packageId])
  const inactive = [...chosen.values()]
    .filter((m) => needers.get(m.packageId)?.length === 1 && !m.dependencies.length && m.category !== 'loader' && !moved.has(m.packageId))
    .sort(byHash('off:'))[0]
  const list = order.filter((id) => id !== inactive?.packageId)
  return { list, active, game, gameIds, ws, inactive, lacking, moved }
}

// ---------------------------------------------------------------------------------------------------
// The game's data folder: ModsConfig.xml, saves and Player.log

const pad = (n, w = 2) => String(n).padStart(w, '0')
function stamp(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}
function tzOffset(ms) {
  const o = -new Date(ms).getTimezoneOffset()
  return `${o >= 0 ? '+' : '-'}${pad(Math.floor(Math.abs(o) / 60))}:${pad(Math.abs(o) % 60)}`
}

// Only the <meta> header matters to RimDeck; the rest is filler so the files have a believable size.
function saveFile(name, mods, version, mb, info) {
  const head = ['<?xml version="1.0" encoding="utf-8"?>', '<savegame>', '\t<meta>', `\t\t<gameVersion>${version}</gameVersion>`, '\t\t<modIds>', li(mods, '\t\t\t'), '\t\t</modIds>',
    '\t\t<modSteamIds>', li(mods.map((id) => info(id).workshopId ?? '0'), '\t\t\t'), '\t\t</modSteamIds>', '\t\t<modNames>', li(mods.map((id) => info(id).name), '\t\t\t'), '\t\t</modNames>',
    '\t</meta>', '\t<game>', `\t\t<info>\n\t\t\t<colonyName>${xml(name)}</colonyName>\n\t\t</info>`, '\t\t<maps>\n\t\t\t<li>\n\t\t\t\t<things>\n'].join('\n')
  const r = rng('save:' + name)
  const parts = [head]
  let size = head.length
  const defs = ['Steel', 'WoodLog', 'Cloth', 'ComponentIndustrial', 'MealSimple', 'Wall', 'Door', 'Plant_Grass', 'Plant_TreeOak', 'Bed', 'Table2x2c', 'Silver']
  for (let i = 0; size < mb * 1048576; i++) {
    const def = r.pick(defs)
    const t = `\t\t\t\t\t<thing Class="ThingWithComps">\n\t\t\t\t\t\t<def>${def}</def>\n\t\t\t\t\t\t<id>${def}${10000 + i}</id>\n\t\t\t\t\t\t<pos>(${r.int(0, 250)}, 0, ${r.int(0, 250)})</pos>\n\t\t\t\t\t\t<health>${r.int(40, 300)}</health>\n\t\t\t\t\t</thing>\n`
    parts.push(t)
    size += t.length
  }
  parts.push('\t\t\t\t</things>\n\t\t\t</li>\n\t\t</maps>\n\t</game>\n</savegame>\n')
  return parts.join('')
}

// A short, quiet session log in the 1.7 format: just the startup steps RimDeck times (see core/loadtime.ts).
function playerLog(t0, version, count) {
  const lines = [`Started: ${stamp(t0)} ${tzOffset(t0)}`, `RimWorld ${version}`, '']
  const entry = (s, msg, stack = []) => lines.push(`${stamp(t0 + s * 1000)} INFO  [Verse] ${msg}`, ...stack.map((f) => `  at ${f}`))
  entry(1.4, 'Initializing Steam', ['Verse.Steam.SteamManager.InitIfNeeded()'])
  entry(4.6, `Loading ${count} active mods`, ['Verse.LoadedModManager.LoadAllActiveMods()', 'Verse.PlayDataLoader.DoPlayLoad()'])
  entry(29.8, 'Applying patches', ['Verse.LoadedModManager.ApplyPatches()', 'Verse.PlayDataLoader.DoPlayLoad()'])
  entry(41.2, 'Running static constructors', ['Verse.StaticConstructorOnStartupUtility.CallAll()', 'Verse.PlayDataLoader.DoPlayLoad()'])
  entry(58.9, 'Main menu ready', ['RimWorld.MainMenuDrawer.Init()', 'Verse.Root_Entry.Start()'])
  entry(77.3, 'Loading game from file Thornfield.rws', ['Verse.SavedGameLoaderNow.LoadGameFromSaveFileNow(System.String fileName)', 'Verse.Game.LoadGame()'])
  entry(103.5, 'Game loaded', ['Verse.Game.UpdatePlay()', 'Verse.Root_Play.Update()'])
  entry(3721.0, 'Saved game Thornfield.rws')
  return lines.join('\n') + '\n'
}

// ---------------------------------------------------------------------------------------------------

async function main() {
  const t = performance.now()
  await clearRoot()
  // The marker goes first, so a run that stops half-way is still cleaned up by the next one.
  await put(join(ROOT, MARKER), JSON.stringify({ kind: 'rimdeck-demo', version: 2, appData: 'RimDeck' }, null, 2) + '\n')
  await mkdir(P.local, { recursive: true })

  const { scanAll } = await import(pathToFileURL(join(REPO, 'src', 'main', 'core', 'scanner.ts')).href)
  const { sortMods } = await import(pathToFileURL(join(REPO, 'src', 'shared', 'sort.ts')).href)
  const version = (await readFile(join(GAME, 'Version.txt'), 'utf8')).trim()
  const major = version.match(/^\d+\.\d+/)?.[0] ?? '1.6'
  const { list, active, game, gameIds, ws, inactive, lacking, moved } = await pickMods(scanAll, sortMods, major)
  // A save can name a mod that is no longer installed; this one is made up.
  const MISSING = { 'fallowmere.oldtraderoutes': { name: 'Old Trade Routes', workshopId: '0' } }
  const info = (id) => active.get(id) ?? ws.find((m) => m.packageId === id) ?? MISSING[id]

  // Config: the active list (no mod settings files: every mod is on its defaults).
  await put(join(P.config, 'ModsConfig.xml'), ['<?xml version="1.0" encoding="utf-8"?>', '<ModsConfigData>', `  <version>${version}</version>`, '  <activeMods>', li(list, '    '), '  </activeMods>',
    '  <knownExpansions>', li(game.filter((m) => m.source === 'dlc').map((m) => m.packageId), '    '), '  </knownExpansions>', '</ModsConfigData>', ''].join('\n'))
  await put(join(P.config, 'Prefs.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<PrefsData>\n  <volumeGame>0.8</volumeGame>\n  <runInBackground>True</runInBackground>\n</PrefsData>\n')

  // Saves: one matches the list, the others differ; one names a mod that is not installed.
  const mods = list.filter((id) => !gameIds.has(id))
  const g = [...gameIds]
  const some = (n, seed) => [...mods].sort((a, b) => hash(seed + a) - hash(seed + b)).slice(0, n)
  const without = (ids, drop) => ids.filter((id) => !drop.includes(id))
  const older = without(list, some(6, 'old'))
  const spare = ws.filter((m) => !active.has(m.packageId)).map((m) => m.packageId)
  const saves = [
    ['Thornfield', NOW - 64 * 60000, list, version, 4.6],
    ['Autosave-1', NOW - 3.2 * HOUR, without(list, some(1, 'a1')), version, 4.4],
    ['Copperhollow', NOW - 4 * DAY - 5 * HOUR, [...older, ...spare.slice(0, 2)], version, 3.1],
    ['Ashen Reach', NOW - 12 * DAY - 2 * HOUR, [...without(older, some(12, 'ash')), 'fallowmere.oldtraderoutes'], version, 2.4],
    ['Winter test', NOW - 31 * DAY, [...g, ...some(9, 'winter')], version, 0.7],
    ['Glasshouse', NOW - 76 * DAY, [...g.slice(0, 5), ...some(70, 'glass')], '1.6.4633 rev1266', 1.6],
  ]
  const dated = []
  for (const [name, when, ids, ver, mb] of saves) {
    await put(join(P.saves, name + '.rws'), saveFile(name, ids, ver, mb, info))
    dated.push([join(P.saves, name + '.rws'), when])
  }
  const t0 = NOW - 2 * HOUR - 17 * 60000
  await put(join(P.data, 'Player.log'), playerLog(t0, version, list.length))
  dated.push([join(P.data, 'Player.log'), NOW - 64 * 60000], [join(P.config, 'ModsConfig.xml'), NOW - 2 * HOUR - 20 * 60000])

  // RimDeck's app data. The game and Workshop folders are the real ones (read only); the config folder,
  // the local mods folder (empty) and everything RimDeck writes stay inside the demo.
  const paths = { gameDir: GAME, configDir: P.config, localModsDir: P.local, workshopDir: WORKSHOP }
  await put(join(P.appData, 'settings.json'), JSON.stringify({
    paths, sortMode: 'grouped', launchArgs: '', launchViaSteam: false, backupSaveOnLaunch: true, depsAsLoadAfter: true, useCommunityRules: true, accent: '#d9792b', theme: 'dark',
    firstRunDone: true, targetVersion: '', installs: [{ id: 'default', name: 'Main install', paths, launchArgs: '' }], currentInstall: 'default',
  }, null, 2))
  const colors = { performance: '#59b36b', library: '#9b7fd1', textures: '#e0a03a', utility: '#4aa3df' }
  const meta = {}
  for (const id of mods) {
    const c = colors[active.get(id).category]
    if (c && hash('meta' + id) % 3 === 0) meta[id] = { color: c }
  }
  const profile = (id, name, ids, days) => ({ id, name, installId: 'default', mods: ids, createdAt: NOW - days * DAY, updatedAt: NOW - Math.min(days, 2) * DAY })
  await put(join(P.appData, 'user.json'), JSON.stringify({
    meta, userRules: {}, lists: [], ignored: [],
    profiles: [profile('p-default', 'Default', list, 210), profile('p-light', 'Light colony', [...g, ...some(25, 'light')], 90), profile('p-winter', 'Winter test', saves[4][2], 35)],
    currentProfile: 'p-default',
  }, null, 2))

  for (const [f, when] of dated) await touch(f, when)
  console.log(`Demo data in ${ROOT}`)
  console.log(`  RimWorld ${version}: ${list.length} active (${mods.length} Workshop mods) of ${ws.length} installed, ${((performance.now() - t) / 1000).toFixed(1)} s`)
  console.log(`  Out of place: ${[...moved].map((id) => active.get(id).name).join(', ')}`)
  if (inactive) console.log(`  Left inactive although needed: ${inactive.name}`)
  if (lacking) console.log(`  Needs a mod that is not installed: ${lacking.name}`)
}

await main()

if (CAPTURE) {
  const electron = createRequire(import.meta.url)('electron')
  const out = join(REPO, 'docs', 'screenshots')
  const t = performance.now()
  // --user-data-dir as well as the in-app redirect, so Chromium's own files land in the demo either way.
  const r = spawnSync(electron, [REPO, `--user-data-dir=${P.appData}`], { stdio: 'inherit', cwd: REPO, env: { ...process.env, RD_SCREENSHOTS: out, RD_DEMO: ROOT } })
  console.log(`Screenshots ${r.status === 0 ? 'saved to ' + out : 'failed'} (${((performance.now() - t) / 1000).toFixed(0)} s)`)
  process.exit(r.status ?? 1)
}
