// The tabs over the header: Files first, then each open file, from any project.

import { leafOf, projectOf } from '../core/names.ts'
import { added, moved, placed, without } from '../core/tabs.ts'
import { icon, iconButton } from './icons.ts'
import { app, watch } from './state.ts'
import { $, attempt, el } from './ui.ts'
import { camera, zoomTo } from './view.ts'

const strip = $('opentabs'), screen = $<HTMLDialogElement>('browser'), KEY = 'rbxui.tabs', DRAG = 'application/x-rbxui-tab'
let all: string[] = [], front = '', drawn = ''
let does: { show: (name: string) => Promise<unknown>; none: () => void; menu: (under: HTMLElement) => void; files: () => void }

/** Each browser tab has its own; a new one starts with those of the last. */
const save = () => { const v = JSON.stringify(all); sessionStorage.setItem(KEY, v); localStorage.setItem(KEY, v) }
export function startTabs(d: typeof does) {
  does = d; $('tabfiles').onclick = d.files
  strip.ondragover = e => { if (e.dataTransfer?.types.includes(DRAG)) e.preventDefault() }
  strip.ondrop = e => { const name = e.dataTransfer?.getData(DRAG); if (!name) return; e.preventDefault(); const at = [...strip.children].findIndex(c => { const r = c.getBoundingClientRect(); return e.clientX < r.x + r.width / 2 }); all = placed(all, name, at < 0 ? all.length : at); save(); draw() }
  screen.addEventListener('close', draw)
}
/** Those from last time that are still there. */
export function restoreTabs(there: string[]) {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(v)) all = [...new Set(v.filter(n => there.includes(n)))] } catch { /* none, then */ }
}

// Going back to a file, it is where it was left.
const views = new Map<string, { x: number; y: number; z: number; fitted: boolean }>()
let landed = ''
export function land() { const v = views.get(app.name); landed = app.name; if (v && !v.fitted) { Object.assign(camera, v); zoomTo(v.z) } else zoomTo('fit') }

watch(() => {
  if (landed === app.name) views.set(landed, { ...camera })
  if (app.name !== front) { all = added(all, app.name, front); front = app.name; save() }
  draw()
})
export function draw() {
  const inFiles = screen.open, key = JSON.stringify([all, front, inFiles]); if (key === drawn) return; drawn = key
  // Whose file it is only has to be said when there is more than one project.
  const mixed = new Set(all.map(projectOf)).size > 1, held = document.activeElement?.closest<HTMLElement>('.opentab')?.dataset.name
  $('tabfiles').ariaPressed = String(inFiles)
  strip.replaceChildren(...all.map(name => {
    const p = projectOf(name), on = name === front && !inFiles
    const b = el('button', { type: 'button', className: 'name', title: name, onclick: () => pick(name) }, ...(mixed && p !== null ? [el('small', { textContent: p })] : []), el('span', { textContent: leafOf(name) })), x = iconButton('close', `Close ${leafOf(name)}`, () => closeTab(name))
    const t = el('div', { className: on ? 'opentab on' : 'opentab', draggable: true }, b, x); t.dataset.name = name; if (on) b.ariaCurrent = 'page'
    t.onauxclick = e => { if (e.button === 1) { e.preventDefault(); closeTab(name) } }
    t.oncontextmenu = e => { e.preventDefault(); void attempt(async () => { if (name !== app.name || screen.open) await does.show(name); does.menu(strip.querySelector<HTMLElement>('.opentab.on') ?? t) }) }
    t.ondragstart = e => { e.dataTransfer!.setData(DRAG, name); e.dataTransfer!.effectAllowed = 'move' }
    return t
  }))
  if (held) [...strip.children].find(c => (c as HTMLElement).dataset.name === held)?.querySelector<HTMLElement>('.name')?.focus()
  strip.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
const pick = (name: string) => void attempt(() => does.show(name))
/** The file stays; only its tab goes. */
export function closeTab(name: string) {
  const r = without(all, name); all = r.all; views.delete(name); save()
  if (name !== app.name) return draw()
  if (r.next) { front = r.next; if (screen.open) { void attempt(() => does.show(r.next)).then(does.files) } else pick(r.next) } else { front = ''; does.none() }
}
/** It went to the Trash. Answers what is in front now, if that was this one. */
export function tabGone(name: string): string { const r = without(all, name); all = r.all; views.delete(name); save(); draw(); return r.next }
export function tabsMoved(from: string, to: string) { all = moved(all, from, to); front = moved([front], from, to)[0]!; landed = moved([landed], from, to)[0]!; for (const [k, v] of [...views]) { const n = moved([k], from, to)[0]!; if (n !== k) { views.delete(k); views.set(n, v) } } save(); draw() }
