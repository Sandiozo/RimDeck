import type { BrowserWindow } from 'electron'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// `npm run screenshots` makes a demo setup (scripts/demo-data.mjs) and runs the app on it with
// RD_SCREENSHOTS=<dir>, which walks the main screens and saves PNGs for the README. Screenshot mode only runs
// on that demo (see screenshotmode.ts). Screens that show local folder paths (Settings, Game log) are skipped.
//
// Each step's script returns a note when it had to fall back (its target is not in the demo's mod list, say)
// and throws when it could do nothing; both are printed, and a failed step fails the run after the last shot.

// The mod the Mods screens show. The demo list is picked from the installed Workshop mods, so this one may be
// missing; the first mod in the list is shown instead.
const MOD = 'm00nl1ght.mappreview'
// The mod whose settings window the editor shot opens (the first mod with settings when it is missing).
const SETTINGS_MOD = 'Dynamic Atmosphere'

const wait = (ms: number) => `new Promise(r => setTimeout(r, ${ms}))`
// Waits up to `tries` quarter seconds for a selector.
const until = (sel: string, tries = 40) => `for (let i = 0; i < ${tries} && !document.querySelector(${JSON.stringify(sel)}); i++) await ${wait(250)}`

// Selects a mod in the Mods view and centres its row; the shots call it as `(${SELECT_MOD})(pid)`.
// The mod lists only render the rows near their view, so a row further down is not in the page yet:
// each list is paged through by its own height until the row turns up, and put back at the top if
// the mod is not in it. Each step waits for the list to render its new rows (the next frame, 100 ms at
// most) and the search stops after 20 seconds. A mod in neither list falls back to the first mod row.
const SELECT_MOD = `async (pid) => {
  const sel = '[data-pid="' + CSS.escape(pid) + '"]'
  const settle = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 100) })
  for (let i = 0; i < 40 && !document.querySelector('.mods-view .pane .list'); i++) await new Promise(r => setTimeout(r, 250))
  const lists = document.querySelectorAll('.mods-view .pane .list')
  if (!lists.length) throw new Error('The mod lists did not appear')
  const until = Date.now() + 20000
  let row = document.querySelector(sel)
  for (const list of lists) {
    if (row || Date.now() > until) break
    list.scrollTop = 0
    await settle()
    row = list.querySelector(sel)
    while (!row && Date.now() < until) {
      const before = list.scrollTop
      list.scrollTop = before + list.clientHeight
      await settle()
      row = list.querySelector(sel)
      if (Math.abs(list.scrollTop - before) < 1) break // at the bottom
    }
    if (!row) list.scrollTop = 0
  }
  let note = ''
  if (!row) {
    await settle()
    row = [...lists[0].querySelectorAll('[data-pid]')].find(r => !r.dataset.pid.startsWith('ludeon.') && r.dataset.pid !== 'brrainz.harmony')
    if (!row) throw new Error(pid + ' is not in the lists and there is no other mod row')
    note = pid + ' is not in the demo list; showing ' + row.dataset.pid
  }
  row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
  row.scrollIntoView({ block: 'center' })
  return note
}`

// Clicks a rail button, or throws when there is none.
const rail = (title: string) => `(() => {
  const b = document.querySelector('.rail-btn[title=${JSON.stringify(title)}]')
  if (!b) throw new Error('No rail button ' + ${JSON.stringify(title)})
  b.click()
})()`

// Clicks the first row (in `sel`) whose text matches `want`, else the first row; throws when there are no rows.
const pickRow = (sel: string, want: string) => `(async () => {
  ${until(sel)}
  const rows = [...document.querySelectorAll(${JSON.stringify(sel)})]
  if (!rows.length) throw new Error('No ' + ${JSON.stringify(sel)} + ' rows')
  const row = rows.find(r => r.textContent.toLowerCase().includes(${JSON.stringify(want.toLowerCase())}))
  ;(row ?? rows[0]).click()
  return row ? '' : 'no row with ' + ${JSON.stringify(want)} + '; picked the first'
})()`

const SHOTS: { file: string; wait: number; script: string }[] = [
  {
    // Long enough for the preview image to load.
    file: 'mods.png',
    wait: 5000,
    script: `(${SELECT_MOD})(${JSON.stringify(MOD)})`,
  },
  {
    file: 'sort.png',
    wait: 1500,
    script: `(() => {
      const b = document.querySelector('button[title^="Auto-sort"]')
      if (!b) throw new Error('No Auto-sort button')
      b.click()
    })()`,
  },
  {
    // A bathtub several mods draw, when one is in the list.
    file: 'textures.png',
    wait: 5000,
    script: `(async () => {
      document.querySelector('.modal-foot .btn:not(.primary)')?.click()
      ;${rail('Texture conflicts')}
      return await ${pickRow('.tex-row', 'bath_south')}
    })()`,
  },
  {
    file: 'research.png',
    wait: 6000,
    // Zoomed in on Electricity, moved to the left third of the tree, and selected.
    script: `(async () => {
      ;${rail('Research tree')}
      ${until('.rnode', 60)}
      const box = document.querySelector('.research-canvas')
      if (!box) throw new Error('No research tree')
      const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)))
      let node = [...document.querySelectorAll('.rnode')].find(n => n.textContent.toLowerCase().includes('electricity'))
      const note = node ? '' : 'no Electricity node; picked the first'
      node ??= document.querySelector('.rnode')
      if (!node) throw new Error('No research projects')
      // Zooming keeps the point under the cursor in place, so every step can use the same point.
      let n = node.getBoundingClientRect()
      for (let i = 0; i < 10; i++) box.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: n.left + n.width / 2, clientY: n.top + n.height / 2, bubbles: true }))
      await frame()
      await frame()
      n = node.getBoundingClientRect()
      const b = box.getBoundingClientRect()
      const from = { clientX: b.left + 4, clientY: b.bottom - 4, bubbles: true, button: 0 }
      const to = { ...from, clientX: from.clientX + b.left + b.width * 0.3 - (n.left + n.width / 2), clientY: from.clientY + b.top + b.height * 0.4 - (n.top + n.height / 2) }
      box.dispatchEvent(new MouseEvent('mousedown', from))
      box.dispatchEvent(new MouseEvent('mousemove', to))
      box.dispatchEvent(new MouseEvent('mouseup', to))
      await frame()
      node.click()
      return note
    })()`,
  },
  {
    // Items several mods add under the same name come first.
    file: 'items.png',
    wait: 2500,
    script: `(async () => {
      ${rail('Items')}
      return await ${pickRow('.tex-row', '')}
    })()`,
  },
  {
    file: 'loadtime.png',
    wait: 9000,
    script: rail('Load time'),
  },
  {
    file: 'problems.png',
    wait: 1500,
    script: rail('Problems'),
  },
  {
    file: 'modsettings.png',
    wait: 2500,
    script: rail('Mod settings'),
  },
  {
    // The editor on a mod whose window has labels, switches and sliders.
    file: 'settings-editor.png',
    wait: 2500,
    script: `(async () => {
      const input = document.querySelector('.page .pane-filter input')
      if (!input) throw new Error('No filter box on the Mod settings page')
      const filter = (v) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      filter(${JSON.stringify(SETTINGS_MOD)})
      await ${wait(400)}
      let button = document.querySelector('.page table button.primary')
      let note = ''
      if (!button) {
        filter('')
        await ${wait(400)}
        button = document.querySelector('.page table button.primary')
        note = ${JSON.stringify(SETTINGS_MOD)} + ' has no settings in the demo; opened the first mod with settings'
      }
      if (!button) throw new Error('No mod settings to open')
      button.click()
      return note
    })()`,
  },
  {
    file: 'saves.png',
    wait: 3000,
    script: `(async () => {
      ;[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent.trim() === 'Close')?.click()
      ;${rail('Saves')}
      return await ${pickRow('.page tr.click', '')}
    })()`,
  },
  {
    // Light theme, shown without changing the saved setting.
    file: 'light.png',
    wait: 2500,
    script: `(async () => {
      ${rail('Mods')}
      document.documentElement.dataset.theme = 'light'
      await ${wait(300)}
      return await (${SELECT_MOD})(${JSON.stringify(MOD)})
    })()`,
  },
]

export async function captureScreenshots(win: BrowserWindow, dir: string) {
  await mkdir(dir, { recursive: true })
  await new Promise((r) => setTimeout(r, 9000)) // first scan, rules and XML index
  await win.webContents.insertCSS('.banner, .toasts { display: none !important; }')
  const failed: string[] = []
  for (const shot of SHOTS) {
    // Errors are caught in the page: executeJavaScript would only report that the script threw, not why.
    const wrapped = `(async () => { try { return { note: await ${shot.script} } } catch (e) { return { error: String(e?.message ?? e) } } })()`
    const r = await win.webContents.executeJavaScript(wrapped).catch((e: Error) => ({ error: e.message }))
    if (r?.error) {
      failed.push(shot.file)
      console.error(`${shot.file}: the step failed: ${r.error}`)
    } else if (r?.note) console.warn(`${shot.file}: ${r.note}`)
    await new Promise((r) => setTimeout(r, shot.wait))
    const img = await win.webContents.capturePage()
    await writeFile(join(dir, shot.file), img.toPNG())
    console.log(`Saved ${shot.file}`)
  }
  if (failed.length) throw new Error(`Steps failed for ${failed.join(', ')}`)
}
