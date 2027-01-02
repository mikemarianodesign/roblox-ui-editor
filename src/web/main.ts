// The page: header, tools, menus, keys and files.

import { toLuau, toRbxlx, toRbxmx } from '../core/export.ts'
import { DEVICE, DEVICES } from '../core/devices.ts'
import { inputOf, type Input } from '../core/input.ts'
import { isGui, type Node } from '../core/model.ts'
import { slim } from '../core/components.ts'
import type { Doc } from '../core/edits.ts'
import { EXAMPLES } from '../core/examples.ts'
import { STARTERS } from '../core/starters.ts'
import { above, app, ask, closed, commit, connect, keep, node, open, opened, openComponent, paintPlaying, redo, refresh, saved, screens, select, setOnFiles, setOnOther, settled, single, styleOf, tab, tops, undo, view, watch } from './state.ts'
import { addScreen, copied, duplicate, pasteText, remove, stack, wrap } from './actions.ts'
import { newComponent, styleMenu } from './library.ts'
import { aim, bounds, camera, dropComponent, editText, nudge, padKey, playing, ready, shoot, showAim, snapshot, start as play, stop, toolNow, useTool, zoomTo, type Aim } from './view.ts'
import { svgToPng } from './svg.ts'
import { isSvg } from '../core/svg.ts'
import { rename } from './layers.ts'
import { loadFonts } from './inspector.ts'
import { approveOf, assetOf, bring, IMAGE, images, library, loadImages, put, ready as onRoblox, takes } from './images.ts'
import { setHelp, settings } from './settings.ts'
import { approveSync, sync } from './sync.ts'
import { beginSteps, showSteps, stepping, tick } from './steps.ts'
import { about, agentHere, agents, called, welcome } from './welcome.ts'
import { resolved } from '../core/images.ts'
import { keys, setIcon } from './icons.ts'
import { joined, leafOf, projectOf } from '../core/names.ts'
import { filesChanged, moveMenu, newFileProject, removeFile, showFiles, startFiles } from './files.ts'
import { closeTab, land, restoreTabs, startTabs, tabGone, tabsMoved } from './tabs.ts'
import { $, ask as prompt, attempt, button, el, menu, toast } from './ui.ts'

// MARK: files

const files = $<HTMLSelectElement>('files')
let listed: { name: string; project: string | null; changed: number }[] = [], folder = ''
async function list() { const r = await ask('files'); listed = r.files; folder = r.folder; show() }
/** The files that are in no project, then each project with its own. */
function show() {
  const groups = new Map<string, HTMLOptGroupElement>(), of = (p: string) => { let g = groups.get(p); if (!g) groups.set(p, g = el('optgroup', { label: p })); return g }
  for (const f of listed) if (f.project !== null) of(f.project).append(new Option(leafOf(f.name), f.name))
  files.replaceChildren(...listed.filter(f => f.project === null).map(f => new Option(f.name, f.name)), ...[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([, g]) => g)); files.value = app.name; $('project').textContent = projectOf(app.name) ?? ''; $('project').hidden = projectOf(app.name) === null; files.title = `${projectOf(app.name) === null ? '' : `In the project ${projectOf(app.name)}. `}Files are in ${folder}`
  $<HTMLButtonElement>('undo').disabled = !app.canUndo; $<HTMLButtonElement>('redo').disabled = !app.canRedo
}
watch(() => {
  if (files.value !== app.name) show()
  $<HTMLButtonElement>('undo').disabled = !app.canUndo; $<HTMLButtonElement>('redo').disabled = !app.canRedo
  $('zoom').textContent = `${Math.round(camera.z * 100)}%`
  const d = $<HTMLSelectElement>('device'); d.value = app.device.id; $<HTMLButtonElement>('turn').disabled = !app.device.port; $('safe').ariaPressed = String(app.safe); $<HTMLSelectElement>('input').value = view().input
  $('units').textContent = app.units === 'scale' ? 'Scale' : 'Offset'
})
files.onchange = () => attempt(() => open(files.value))
const start = async (name: string, doc?: object) => { await settled(); await opened(ask('create', { name: joined(newFileProject(), name), doc })); $<HTMLDialogElement>('browser').close(); land() }
const example = async (name: string) => { await settled(); const made = ask('example', { name, project: newFileProject() }); await made; await opened(made); await loadImages(); $<HTMLDialogElement>('browser').close(); land() }
const newFile = (under: HTMLElement) => menu(under, [
  ['note_add', 'Empty file', () => attempt(() => start('Untitled'))],
  null,
  ...EXAMPLES.map(x => ['category', `Example: ${x.name}`, () => attempt(() => example(x.name))] as [string, string, () => void]),
  null,
  ...STARTERS.map(x => ['category', `Plain, no images: ${x.name}`, () => attempt(() => start(x.name, x.doc()))] as [string, string, () => void]),
])
$('new').onclick = () => newFile($('new')); $('tabnew').onclick = () => newFile($('tabnew'))
const goTo = async (name: string) => { if (name !== app.name) { await settled(); await open(name); land() } }
startFiles({ newFile, open: goTo })
startTabs({ show: async name => { await goTo(name); $<HTMLDialogElement>('browser').close() }, none: () => { void settled().then(() => { closed(); show(); showFiles(null) }) }, menu: under => fileMenu(under), files: () => showFiles(null) })
$('filemenu').onclick = () => fileMenu($('filemenu'))
const fileMenu = (under: HTMLElement) => app.name && menu(under, [
  // These have no room of their own on a small screen.
  ...(matchMedia('(max-width: 760px)').matches ? [['image', 'Images…', () => images()], ['sync', 'Sync to Roblox…', () => void sync()], ['settings', 'Settings…', () => void settings()], null] as Parameters<typeof menu>[1] : []),
  ['edit', 'Rename…', async () => { const was = leafOf(app.name), to = await prompt('Rename file', was, 'Rename'); if (to && to !== was) await attempt(async () => { await settled(); await opened(ask('rename', { name: app.name, to })) }) }],
  ['folder_open', 'Move to project…', () => attempt(async () => { await settled(); await moveMenu(app.name, under) })],
  ['close', 'Close tab', () => closeTab(app.name)],
  ['content_copy', 'Duplicate', () => attempt(async () => { await settled(); await opened(ask('duplicate', { name: app.name })) })],
  null,
  ['delete', 'Move to Trash', () => attempt(async () => { await settled(); await removeFile(app.name) }), true],
])
/** The open file went to the Trash, here or somewhere else. */
async function gone(name: string) {
  const next = tabGone(name); if (name !== app.name) return
  await list(); if (next && listed.some(f => f.name === next)) { await open(next); return land() }
  closed(); show(); showFiles(projectOf(name))
}

setHelp(() => [button('Welcome screen', '', () => void welcome(start, example)), button('First steps', '', () => showSteps(true))])

// MARK: device, zoom, tools

const device = $<HTMLSelectElement>('device')
for (const kind of ['Phone', 'Tablet', 'Computer', 'Console'] as const) { const g = document.createElement('optgroup'); g.label = kind; g.append(...DEVICES.filter(d => d.kind === kind).map(d => new Option(`${d.name}  ${d.w} × ${d.h}`, d.id))); device.append(g) }
$<HTMLSelectElement>('input').onchange = e => { const v = (e.target as HTMLSelectElement).value as Input; app.input = v === inputOf(app.device.kind) ? null : v; (e.target as HTMLElement).blur(); refresh() }
device.onchange = () => { const was = app.device.kind; app.device = DEVICE[device.value]!; if (inputOf(app.device.kind) !== inputOf(was)) app.input = null; keep('device', app.device.id); zoomTo('fit') }
$('turn').onclick = () => { app.upright = !app.upright; keep('upright', app.upright ? '1' : ''); zoomTo('fit') }
$('safe').onclick = () => { app.safe = !app.safe; keep('safe', app.safe ? '1' : '0'); refresh() }
$('zoom').onclick = () => menu($('zoom'), [['fit_screen', 'Fit the screen', () => zoomTo('fit')], ['search', 'Actual size', () => zoomTo(1)], ['zoom_in', '200%', () => zoomTo(2)], ['zoom_in', '400%', () => zoomTo(4)]])
$('units').onclick = () => { app.units = app.units === 'scale' ? 'offset' : 'scale'; keep('units', app.units); refresh(); toast(app.units === 'scale' ? 'Drag edits Scale' : 'Drag edits Offset') }
for (const b of document.querySelectorAll<HTMLElement>('#tools [data-tool]')) b.onclick = () => useTool(toolNow() === b.dataset.tool ? null : b.dataset.tool || null)
// Someone new does not know which button to try.
let played = false, hinting = false
const hinted = () => { if (hinting) { hinting = false; $('toast').hidden = true } }
watch(() => {
  const on = playing(), x = on && !played && stepping() ? EXAMPLES.find(x => leafOf(app.name).startsWith(x.name)) : null; if (!on) hinted(); played = on
  if (x) { hinting = true; toast(x.hint, true) }
})
$('stage').addEventListener('pointerdown', hinted, true); addEventListener('keydown', () => { if (playing()) hinted() })
const again = () => { stop(); play() }
const ABOUT: Record<Input, string> = { Touch: 'Touch: no :Hover, drag to scroll', KeyboardAndMouse: 'Mouse', Gamepad: keys('Arrows select, ⏎ is A, ⌫ is B') }
const HAS_KEYS = keys('⏎ A, ⌫ B, X, Y, Q L1, E R1, Z L2, C R2')
const PAD: Record<string, Parameters<typeof padKey>[0]> = { arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', enter: 'A', ' ': 'A', backspace: 'B', '\\': 'View', x: 'ButtonX', y: 'ButtonY', q: 'ButtonL1', e: 'ButtonR1', z: 'ButtonL2', c: 'ButtonR2' }
addEventListener('keyup', e => { const k = PAD[e.key.toLowerCase()]; if (k && playing()) padKey(k, false) })
paintPlaying()
const loose = (f: () => void) => (e: Event) => { (e.currentTarget as HTMLElement).blur(); f() }
$('play').onclick = loose(() => playing() ? stop() : play()); $('restart').onclick = loose(again)
watch(() => { const b = $('play'), on = playing(), say = on ? 'Stop' : 'Play'; if (b.lastChild!.textContent !== say) { b.lastChild!.textContent = say; setIcon(b, on ? 'stop' : 'play_arrow'); b.title = b.ariaLabel = on ? 'Stop Esc' : 'Play: use the UI here P' }
  if (playing()) $('playabout').textContent = view().input === 'Gamepad' && JSON.stringify([app.doc.screens, app.doc.components]).includes('"shortcut"') ? HAS_KEYS : JSON.stringify([app.doc.screens, app.doc.components]).match(/"does"|"burst"/) ? ABOUT[view().input] : view().input === 'KeyboardAndMouse' ? 'No element has an interaction yet' : ABOUT[view().input] })
$('undo').onclick = undo; $('redo').onclick = redo
$('addscreen').onclick = addScreen
const showSheet = (on: string) => { document.body.dataset.sheet = on; for (const x of document.querySelectorAll<HTMLElement>('#phonetabs button')) x.ariaPressed = String(x.dataset.sheet === on); zoomTo(on ? 'selection' : 'fit') }
for (const b of document.querySelectorAll<HTMLElement>('#phonetabs button')) b.onclick = () => showSheet(document.body.dataset.sheet === b.dataset.sheet ? '' : b.dataset.sheet!)
// The panel's top edge sets its height, in hundredths of the window. Dragged to the bottom, it closes.
{
  const grip = $('grip'), LOW = 20, HIGH = 68
  const size = (n: number) => { const v = Math.min(Math.max(n, LOW), HIGH); document.body.style.setProperty('--sheet', `${v}dvh`); grip.ariaValueNow = String(Math.round(v)); return v }
  grip.ariaValueMin = String(LOW); grip.ariaValueMax = String(HIGH)
  let height = size(Number(saved('sheet', '44')) || 44), from: { y: number; h: number; to: number } | null = null
  const done = (v: number) => { height = size(v); keep('sheet', String(height)); zoomTo('selection') }
  grip.onpointerdown = e => { if (e.button) return; grip.setPointerCapture(e.pointerId); from = { y: e.clientY, h: height, to: height } }
  grip.onpointermove = e => { if (from) size(from.to = from.h + (from.y - e.clientY) / innerHeight * 100) }
  grip.onpointerup = () => { const f = from; from = null; if (!f) return; if (f.to < LOW - 8) { size(height); showSheet('') } else if (f.to !== f.h) done(f.to) }
  grip.onpointercancel = () => { from = null; size(height) }
  grip.onkeydown = e => { const by = e.key === 'ArrowUp' ? 4 : e.key === 'ArrowDown' ? -4 : 0; if (by) { e.preventDefault(); e.stopPropagation(); done(height + by) } }
}

export function elementMenu(under: HTMLElement) {
  const s = single(), screen = s?.class === 'ScreenGui', any = app.selected.size > 0
  if (!any) return
  if (styleOf(s?.id)) return styleMenu(under)
  menu(under, [
    ...(s ? [['edit', 'Rename', () => rename(s.id!)] as [string, string, () => void]] : []),
    ['content_copy', keys('Duplicate  ⌘D'), duplicate],
    ...(!screen && s?.component ? [['category', 'Edit component', () => openComponent(s.component!)]] as [string, string, () => void][] : !screen && s ? [['category', keys('Create component…  ⌥⌘K'), () => void newComponent()]] as [string, string, () => void][] : []),
    ...(screen ? [['visibility', 'Show only this screen', () => commit(app.doc.screens.map(x => ({ op: 'set', id: x.id!, props: { Enabled: x.id === s!.id } })))] as [string, string, () => void]]
      : [['crop_square', keys('Wrap in Frame  ⌘G'), group] as [string, string, () => void], ...(s ? [['flip_to_front', keys('Bring to front  ⌘]'), () => stack(1, true)], ['flip_to_back', keys('Send to back  ⌘['), () => stack(-1, true)]] as [string, string, () => void][] : [])]),
    null, ['delete', 'Delete', remove, true],
  ])
}
const group = () => { const b = bounds(); wrap(b.box, b.rects) }

// MARK: export

function save(name: string, data: Blob | string, type = 'application/octet-stream') {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000)
}
/** What is exported: the screens that are selected or hold what is selected, or all of them. */
function roots(): Node[] { const ids = new Set(tops(app.selected).map(id => (above(id).at(-1) ?? node(id)!).id)); const some = app.doc.screens.filter(s => ids.has(s.id)); return some.length ? some : app.doc.screens }
/** Roblox only knows its own ids, so images go up first and their ids go in. */
const out = (some: Node[], f: (doc: Doc) => unknown) => attempt(async () => { const d = slim(app.doc, some); if (await onRoblox(d, true)) await f(resolved(d, assetOf).doc) })
$('export').onclick = () => {
  const some = roots(), what = some.length === app.doc.screens.length ? some.length === 1 ? 'the screen' : `all ${some.length} screens` : some.length === 1 ? `“${some[0]!.name}”` : `${some.length} screens`
  if (!some.length) return toast('There is no screen to export')
  menu($('export'), [
    ['download', `Roblox model of ${what} (.rbxmx)`, () => out(some, r => { save(`${leafOf(app.name)}.rbxmx`, toRbxmx(r)); toast('In Studio, right-click StarterGui and choose Insert from File') })],
    ['download', `Place to open in Studio (.rbxlx)`, () => out(some, r => { save(`${leafOf(app.name)}.rbxlx`, toRbxlx(r)); toast('Open it in Studio: the screens are in StarterGui') })],
    ...(some.length === 1 ? [['content_copy', 'Copy as Luau', () => out(some, async r => { await navigator.clipboard.writeText(toLuau(r)); toast('Copied. Paste it in a ModuleScript; it returns the ScreenGui') })] as [string, string, () => void]] : []),
    null,
    ['image', 'Image of this preview (.png)', () => attempt(async () => save(`${leafOf(app.name)}.png`, await snapshot()))],
  ])
}

// MARK: keys

const typing = (e: Event) => !!(e.target as Element).closest?.('input, textarea, select, dialog, .menu') && (e.target as HTMLInputElement).type !== 'checkbox'
addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o' && !document.querySelector('dialog:modal')) { e.preventDefault(); return showFiles(null) }
  if (typing(e) || document.querySelector('dialog[open]')) return
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), one = single(), by = e.shiftKey ? 10 : 1
  const run = (f: () => void) => { e.preventDefault(); f() }
  // Only what does not touch the file, while it plays.
  if (k === 'p' && !mod) return run(() => playing() ? stop() : play())
  if (playing() && !mod && PAD[k] && !(e.target as Element).closest?.('button') && (PAD[k] === 'A' && e.repeat || PAD[k]!.startsWith('Button') && e.repeat || padKey(PAD[k]!))) return e.preventDefault()
  if (playing()) { if (k === 'escape') run(stop); else if (mod && k === 'z') run(e.shiftKey ? redo : undo); return }
  if (mod && k === 'z') run(e.shiftKey ? redo : undo)
  else if (mod && k === 'y') run(redo)
  else if (mod && k === 'd') run(duplicate)
  else if (mod && k === 'g') run(group)
  else if (mod && e.altKey && e.code === 'KeyK') run(() => void newComponent())
  else if (mod && k === 'a') run(() => { const p = one ? above(one.id!)[0] ?? one : screens().find(s => s.props?.Enabled !== false); select((p?.children ?? []).filter(isGui).map(c => c.id!)) })
  else if (mod && (k === '=' || k === '+')) run(() => zoomTo(camera.z * 1.25)); else if (mod && k === '-') run(() => zoomTo(camera.z / 1.25)); else if (mod && k === '0') run(() => zoomTo('fit')); else if (mod && k === '1') run(() => zoomTo(1))
  else if (mod && k === ']') run(() => stack(1, true)); else if (mod && k === '[') run(() => stack(-1, true))
  else if (mod || e.altKey) return
  else if (k === ']') run(() => stack(1)); else if (k === '[') run(() => stack(-1))
  else if (k === 'delete' || k === 'backspace') run(remove)
  else if (k === 'arrowleft') run(() => nudge(-by, 0)); else if (k === 'arrowright') run(() => nudge(by, 0)); else if (k === 'arrowup') run(() => nudge(0, -by)); else if (k === 'arrowdown') run(() => nudge(0, by))
  else if (k === 'escape') run(() => { if (toolNow()) return useTool(null); if (app.state || app.query) { app.state = app.query = null; return refresh() } if (app.component && (!one || one.id === app.component)) return openComponent(null); const p = one && above(one.id!)[0]; select(p && p.class !== 'ScreenGui' ? [p.id!] : []) })
  else if (k === 'enter' && one && !(e.target as Element).closest('button')) run(() => editText(one))
  else { const t = { v: '', f: 'Frame', t: 'TextLabel', b: 'TextButton', i: 'ImageLabel', n: 'TextBox', s: 'ScrollingFrame' }[k]; if (t !== undefined) run(() => useTool(t || null)) }
})
addEventListener('copy', e => { if (typing(e) || !app.selected.size || getSelection()?.toString()) return; e.preventDefault(); e.clipboardData!.setData('text/plain', copied()) })
addEventListener('cut', e => { if (typing(e) || !app.selected.size) return; e.preventDefault(); e.clipboardData!.setData('text/plain', copied()); remove() })
addEventListener('paste', e => { if (typing(e) || document.querySelector('dialog[open]')) return; const fs = [...e.clipboardData!.files]; if (fs.length) { e.preventDefault(); return void dropped(fs) } const t = e.clipboardData!.getData('text/plain'); if (isSvg(t)) { e.preventDefault(); return void dropped([new File([t], 'Icon.svg', { type: 'image/svg+xml' })]) } if (pasteText(t)) e.preventDefault() })

// MARK: images and agents

$('images').onclick = () => images(); $('settings').onclick = () => void settings(); $('sync').onclick = () => void sync()
/** Files dropped or pasted on the canvas. */
async function dropped(files: File[], at: Aim | null = null) {
  if (!files.some(takes)) return toast('Drop PNG, JPEG or SVG images')
  const from = app.name, ps = await bring(files); if (ps.length && app.name === from) await put(ps, at)
}
const COMPONENT = 'application/x-rbxui-component'
/** Not known until it is dropped, except that it is one picture. */
const onePicture = (t: DataTransfer) => t.types.includes(IMAGE) || t.items.length === 1 && t.items[0]!.kind === 'file'
$('stage').addEventListener('dragover', e => { const t = e.dataTransfer; if (!t?.types.some(x => x === 'Files' || x === COMPONENT || x === IMAGE)) return; e.preventDefault(); t.dropEffect = 'copy'; showAim(aim(e, onePicture(t))) })
$('stage').addEventListener('dragleave', () => showAim(null)); addEventListener('dragend', () => showAim(null))
$('stage').addEventListener('drop', e => {
  const t = e.dataTransfer; showAim(null); if (!t) return
  const c = t.getData(COMPONENT), i = t.getData(IMAGE), files = [...t.files]; if (!c && !i && !files.length) return
  e.preventDefault(); if (c) return dropComponent(c, e)
  const p = i && library.find(x => x.id === i); if (p) return void put([p], aim(e, true))
  if (files.length) void dropped(files, aim(e, files.length === 1))
})
// Not open the file instead, when a drop misses the canvas.
for (const k of ['dragover', 'drop'] as const) addEventListener(k, e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() })

const jobs = new Map<string, AbortController>()
/** What the server asks this tab to do for an agent. */
async function work(m: any): Promise<unknown> {
  if (m.kind === 'shot') { const r = []; for (const d of m.devices) r.push(await shoot(m.doc, DEVICE[d.id]!, d.upright, m.element, m.guides, m.component, m.state ? { state: m.state, on: m.element && !m.component ? new Set([m.element]) : null } : undefined, m.press ?? [], m.input ?? null)); return r }
  if (m.kind === 'svg') return svgToPng(m.text)
  if (m.kind === 'approve') { const c = new AbortController(); jobs.set(m.id, c); try { return await approveOf(m.ids, m.project ?? null, c.signal) } finally { jobs.delete(m.id) } }
  if (m.kind === 'approvesync') { const c = new AbortController(); jobs.set(m.id, c); try { return await approveSync(m, c.signal) } finally { jobs.delete(m.id) } }
  throw new Error(`This tab does not know how to do ${m.kind}. Reload it.`)
}
setOnOther(m => {
  // Asked again after the connection was lost: it is still on screen.
  if (m.type === 'job' && jobs.has(m.id)) return
  if (m.type === 'asking') { for (const [id, c] of jobs) if (!m.ids.includes(id)) c.abort(); return }
  if (m.type === 'job') void work(m).then(value => ask('answer', { id: m.id, value }), e => ask('answer', { id: m.id, tab, error: (e as Error).message })).catch(() => {})
  else if (m.type === 'drop') jobs.get(m.id)?.abort()
  else if (m.type === 'say') toast(m.text)
  else if (m.type === 'agent') { tick('agent'); agentHere(m.name) }
  else if (m.type === 'moved') tabsMoved(m.moved.from, m.moved.to)
  else if (m.type === 'gone') void attempt(() => gone(m.name))
  // Another project: they are told, and stay where they are.
  else if (m.type === 'elsewhere') toast(`${m.who ? called(m.who) : 'Your agent'} opened ${leafOf(m.name)} in ${projectOf(m.name) ?? 'your files'}`, false, ['Go there', () => void attempt(async () => { await list(); await settled(); await open(m.name); $<HTMLDialogElement>('browser').close(); land() })])
  else if (m.type === 'images' && (m.project ?? null) !== projectOf(app.name)) return
  else if (m.type === 'images') void loadImages().then(refresh, () => {})
  else if (m.type === 'open' && m.name !== app.name) void attempt(async () => { await list(); await open(m.name, 'followed'); $<HTMLDialogElement>('browser').close(); land(); for (const d of document.querySelectorAll<HTMLDialogElement>('dialog:is(.welcome, .agents)')) d.close() })
})

// MARK: begin

setOnFiles(() => { void list().catch(() => {}); filesChanged() })
beginSteps({
  change: () => toast('Click something on the canvas, then drag it or change it under Properties'),
  play: () => { if (!playing()) play() }, agent: agents, studio: () => void sync(),
})
async function begin() {
  await list(); connect()
  const here = await about(); if (here.agentAt) tick('agent')
  // The page still works without Studio's fonts, but says why its text is missing.
  await Promise.all([ready().catch(e => { if (here.studio) toast(`Text can't be shown: ${e.message}`, true) }), loadFonts()])
  const want = new URLSearchParams(location.search).get('file') ?? localStorage.getItem('rbxui.file'), have = listed.find(f => f.name === want) ?? listed[0]
  restoreTabs(listed.map(f => f.name))
  if (have) await open(have.name).catch(async e => { toast(e.message); const other = listed.find(f => f !== have); await (other ? open(other.name) : start('Untitled')) })
  if (new URLSearchParams(location.search).has('files') && have) showFiles()
  $('boot').remove(); land()
  // Someone new. An agent may have made a file meanwhile.
  if (!have) { await welcome(start, example); if (!app.name) await start('Untitled'); showSteps(true) }
  else if (!here.studio) { toast('Roblox Studio was not found, so text can’t be shown'); await welcome(start, example) }
}
begin().catch(e => { $('boot').textContent = (e as Error).message })
