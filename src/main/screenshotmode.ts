import { app } from 'electron'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'

// Screenshot mode (`RD_SCREENSHOTS=<dir>`, see screenshots.ts) only ever runs on a demo made by
// scripts/demo-data.mjs, in RD_DEMO (default <temp>/rimdeck-demo), never on the user's own data. This module is
// imported first in index.ts, so it runs before anything reads or writes app data: it moves app data into the
// demo, or stops the app when that folder is not a generated demo. Folders the app would otherwise look for on
// its own (the game's data folder, Steam, RimSort) are pointed into the demo by core/demo.ts.
if (process.env.RD_SCREENSHOTS) {
  const root = resolve(process.env.RD_DEMO || join(tmpdir(), 'rimdeck-demo'))
  const appData = join(root, 'RimDeck')
  const inside = (p: unknown) => {
    if (typeof p !== 'string' || !p) return false
    const rel = relative(root, resolve(p))
    return !!rel && !rel.startsWith('..') && !isAbsolute(rel)
  }
  let problem = ''
  try {
    const marker = JSON.parse(readFileSync(join(root, 'rimdeck-demo.json'), 'utf8'))
    const settings = JSON.parse(readFileSync(join(appData, 'settings.json'), 'utf8'))
    // The game and Workshop folders may be the installed ones (only read); everything written must stay in the demo.
    const installs = [{ paths: settings.paths }, ...(settings.installs ?? [])]
    if (marker?.kind !== 'rimdeck-demo') problem = 'its rimdeck-demo.json is not a demo marker'
    else if (!installs.every((i) => i?.paths && inside(i.paths.configDir) && inside(i.paths.localModsDir) && (!i.dataFolder || inside(i.dataFolder))))
      problem = 'its settings put the config or local mods folder outside the demo'
  } catch (e) {
    problem = `no demo marker or settings could be read (${(e as Error).message})`
  }
  if (problem) {
    console.error(`Screenshot mode only runs on a demo made by scripts/demo-data.mjs; ${root} is not one: ${problem}.`)
    process.exit(1)
  }
  process.env.RD_DEMO = root
  app.setPath('userData', appData)
  app.setPath('sessionData', appData)
  app.setPath('crashDumps', join(appData, 'Crashpad'))
  // Keep painting while the window is covered or in the background, or captures come out blank or stale.
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
  // Offline, so the screens don't depend on the network: no rules download, no Workshop update check.
  globalThis.fetch = () => Promise.reject(new Error('No network in screenshot mode'))
}
