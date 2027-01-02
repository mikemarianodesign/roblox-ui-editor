// The open file, what is selected, and the way changes are made: tried here at once, then kept by the server.

import { apply, index, type Doc, type Edit, type Place } from '../core/edits.ts'
import { DEVICE, DEVICES, type Device } from '../core/devices.ts'
import { inputOf, type Input } from '../core/input.ts'
import type { Insets } from '../core/layout.ts'
import { definition, expand } from '../core/components.ts'
import { chosenIn, workedOn } from '../core/live.ts'
import { fixed, isButton, isContainer, whenKey, type Layer, type Node, type State, type Value } from '../core/model.ts'
import { centered } from '../core/anchor.ts'
import { leafOf, projectOf } from '../core/names.ts'
import { matching, resolve, settledStyle, staged, stylesOf, variants, type Look } from '../core/resolve.ts'
import { toast } from './ui.ts'

interface Snapshot { name: string; doc: Doc; rev: number; canUndo: boolean; canRedo: boolean }
export const saved = (k: string, or: string) => localStorage.getItem(`rbxui.${k}`) ?? or
/** What the canvas behind the device turns to in Play. */
export const PLAYING = '#24365f'
export const paintPlaying = () => document.documentElement.style.setProperty('--playing', saved('playing', PLAYING))
export const keep = (k: string, v: string) => localStorage.setItem(`rbxui.${k}`, v)

export const app = {
  name: '', doc: { version: 1, screens: [] } as Doc,
  selected: new Set<string>(), /** What shows on the canvas although the file has it closed: what is being worked on. */ peek: new Set<string>(), canUndo: false, canRedo: false,
  device: DEVICE[saved('device', '')] ?? DEVICES[0]!, upright: saved('upright', '') === '1', safe: saved('safe', '1') === '1',
  /** What the player uses, when it is not what goes with the device. */
  input: null as Input | null,
  /** What a drag changes: pixels, or a share of the parent. */
  units: saved('units', 'offset') as 'offset' | 'scale',
  /** The component on the canvas instead of the screens, and the variant that changes are for. */
  component: null as string | null, query: null as string | null, state: null as State | null,
}
/** The last version that is not just being tried, and where everything is in the one that shows. */
let base = app.doc, rev = 0, waiting = 0
let line: Promise<unknown> = Promise.resolve()

const watchers = new Set<() => void>()
export const watch = (f: () => void) => { watchers.add(f) }
let asked = false
export function refresh() { if (asked) return; asked = true; requestAnimationFrame(() => { asked = false; for (const f of watchers) f() }) }

// MARK: the file as it comes out on this device, in this variant

let places = new Map<string, Place>(), tree: Node[] = [], raw = new Map<string, Place>(), authored = new Map<string, Node>(), keys: { queries: string[]; states: Map<string, State[]> } = { queries: [], states: new Map() }, was: Doc | null = null, how = ''
function sync() {
  if (app.component && !definition(app.doc, app.component)) app.component = null
  if (app.query && !app.doc.queries?.some(q => q.name === app.query)) app.query = null
  const now = JSON.stringify([app.device.id, app.upright, app.input, app.component, app.state, app.state && [...app.selected]]); if (was === app.doc && how === now) return
  if (was !== app.doc) { raw = index(app.doc); authored = new Map(); const walk = (n: Node) => { authored.set(n.id!, n); n.children?.forEach(walk) }; for (const n of [...app.doc.screens, ...app.doc.components ?? []]) walk(expand(app.doc, n)); app.doc.styles?.forEach(walk) }
  was = app.doc; how = now
  const doc = app.component ? staged(app.doc, app.component) : app.doc, v = view(), queries = matching(app.doc, v), put = (look?: Look) => { tree = resolve(doc, v, look); places = index({ version: 1, screens: tree, styles: (app.doc.styles ?? []).map(s => settledStyle(app.doc, s, variants(app.doc, queries, isButton(s) && app.state ? [app.state] : []))) }) }
  put(); if (app.state) put({ state: app.state, on: shownIn() })
  const states = new Map<string, State[]>(), on = app.state ? shownIn() : null, chosen = chosenIn(tree), walk = (n: Node, s: State[]) => { if (isButton(n)) s = [...(n.props?.Interactable === false ? ['NonInteractable' as const] : app.state && (!on || on.has(n.id!)) ? [app.state] : []), ...(chosen.has(n.id!) ? ['Selected' as const] : [])]; states.set(n.id!, s); n.children?.forEach(c => walk(c, s)) }
  tree.forEach(n => walk(n, [])); for (const s of app.doc.styles ?? []) walkStyle(s, isButton(s) && app.state ? [app.state] : [], states)
  keys = { queries, states }
}
const walkStyle = (n: Node, s: State[], out: Map<string, State[]>) => { out.set(n.id!, s); n.children?.forEach(c => walkStyle(c, s, out)) }
/** The buttons that show the state: those that are selected or hold what is, or have the style that is; all if there are none. */
function shownIn(): Set<string> | null {
  const out = new Set<string>(), up = (id: string | undefined) => { for (let p = id ? places.get(id) : undefined; p; p = p.parent ? places.get(p.parent.id!) : undefined) if (isButton(p.node)) { out.add(p.node.id!); return } }
  for (const id of app.selected) if (places.get(id)?.in === 'styles') { const top = styleOf(id); for (const p of places.values()) if (top && p.node.styles?.includes(top.id!)) out.add(p.node.id!) } else up(id)
  return out.size ? out : null
}
/** The style that this is, or is in. */
export function styleOf(id: string | undefined): Node | undefined { let p = id ? places.get(id) : undefined; if (p?.in !== 'styles') return; while (p.parent) p = places.get(p.parent.id!)!; return p.node }
/** The screens, or the component being edited on one of its own, with everything put in. */
export const screens = () => { sync(); return tree }
/** The same as a file, for what reads one. */
export const seen = (): Doc => ({ version: 1, screens: screens() })
/** What the file itself says, which is nothing for what is in an instance. */
export const own = (id: string) => { sync(); return raw.get(id) }
export const place = (id: string | null | undefined) => { sync(); return id ? places.get(id) : undefined }
/** Whether something can be put in there. */
export const opens = (n: Node) => isContainer(n) && !n.component && !n.id!.includes('/') && !n.id!.startsWith('~')
/** What is said of this at its own level: by the element, or by the instance it is in. */
export function layer(id: string): Layer | undefined { const p = own(id); if (p) return p.node; const [first, ...rest] = id.split('/'); return raw.get(first!)?.node.over?.[rest.join('/')] }
/** The variants that hold for this now, the strongest last. */
const active = (id: string) => variants(app.doc, keys.queries, keys.states.get(id))
/** The variant that changes to this are for. A state only means something in a button. */
export function variant(id: string): string { const p = place(id); if (!p || p.node.class === 'ScreenGui') return ''; return whenKey({ ...(app.query ? { query: app.query } : {}), ...(app.state && keys.states.get(id)?.includes(app.state) ? { state: app.state } : {}) }) }
/** Where a property is changed: in the variant chosen, or else where its value on the canvas comes from. */
export function where(id: string, k: string): string {
  const n = place(id)?.node; if (!n || fixed(n.class, k)) return ''
  const v = variant(id); if (v) return v
  const l = authored.get(id); return active(id).findLast(w => l?.when?.[w] && k in l.when[w]!) ?? ''
}
export const said = (id: string, k: string): Value | undefined => { const w = where(id, k), l = layer(id); return w ? l?.when?.[w]?.[k] : l?.props?.[k] }
/** Whether taking it away would show what is under it: a style, a component, or the element without the variant. */
export const resets = (id: string, k: string) => { if (said(id, k) === undefined) return false; const n = place(id)?.node; return !!n && (!!where(id, k) || id.includes('/') || !!n.component || place(id)?.in === 'styles' || stylesOf(app.doc, n, n.class).some(s => k in (s.props ?? {}))) }
/** The same edits, each property in the variant it belongs to. */
function varied(edits: Edit[]): Edit[] {
  if (edits.some(e => e.op === 'add' || e.op === 'delete' || e.op === 'move' && (own(e.id)?.parent?.id ?? null) !== e.parent)) return edits
  let moved = false
  const out = edits.flatMap((e): Edit[] => {
    if (e.op !== 'set' || !e.props || e.when !== undefined) return [e]
    const by = new Map<string, Record<string, Value | null>>(); for (const [k, v] of Object.entries(e.props)) { const w = where(e.id, k); by.set(w, { ...by.get(w), [k]: v }) }
    const { props: _, ...rest } = e; if ([...by.keys()].some(Boolean)) moved = true
    return [...by].map(([w, props], i) => ({ ...(i ? { op: 'set' as const, id: e.id } : rest), props, ...(w ? { when: w } : {}) }))
  })
  // A button that says how it looks when pressed should not also be darkened by Roblox.
  for (const id of new Set(out.flatMap(e => e.op === 'set' && e.when?.includes(':') ? [e.id] : []))) { let b: Node | null | undefined = styleOf(id) ?? node(id); while (b && !isButton(b)) b = parent(b.id!); if (b?.props?.AutoButtonColor !== false && b && !out.some(e => e.op === 'set' && e.id === b.id && e.props?.AutoButtonColor === false)) out.push({ op: 'set', id: b.id!, props: { AutoButtonColor: false } }) }
  // The order in one variant is LayoutOrder's alone.
  return moved ? out.filter(e => e.op !== 'move') : out
}
/** What an element is without its styles put in: for copying what is in an instance, and for what it is made of. */
export const written = (id: string): Node | undefined => { sync(); return own(id)?.node ?? authored.get(id) }

/** The same with its component put in: what it does and how it moves can come from there. */
export const whole = (id: string): Node | undefined => { sync(); return authored.get(id) }

export const node = (id: string | null | undefined) => place(id)?.node
export const parent = (id: string) => place(id)?.parent ?? null
export const chosen = (): Node[] => [...app.selected].map(id => node(id)).filter(n => n !== undefined)
/** The one element that is selected, if it is only one. */
export const single = () => app.selected.size === 1 ? chosen()[0] : undefined
export function above(id: string): Node[] { const out: Node[] = []; for (let p = parent(id); p; p = parent(p.id!)) out.push(p); return out }
/** Without those that are inside another one that is selected too. */
export const tops = (ids: Iterable<string>) => { const all = [...ids], set = new Set(all); return all.filter(id => node(id) && !above(id).some(p => set.has(p.id!))) }
export function select(ids: Iterable<string>) { sync(); app.selected = new Set([...ids].filter(id => places.has(id))); app.peek = new Set(app.selected); refresh() }
/** Put a component on the canvas by itself, or with null go back to the screens. */
export function openComponent(id: string | null) { app.component = id; app.selected = new Set(id ? [id] : []); refresh() }

function show(doc: Doc) { app.doc = doc; sync(); for (const id of app.selected) if (!places.has(id)) app.selected.delete(id); refresh() }
function take(s: Snapshot) { app.name = s.name; app.canUndo = s.canUndo; app.canRedo = s.canRedo; rev = s.rev; base = s.doc; show(s.doc) }

export async function ask<T = any>(what: string, body?: object): Promise<T> {
  let r: Response
  // Images and the like are of the project whose file is open, unless it says another.
  try { r = await fetch(`/api/${what}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectOf(app.name), ...body }) } : {}) } catch { throw new Error('The editor is not running any more. Start it again with npm start.') }
  const v = await r.json(); if (!r.ok) throw new Error(v.error ?? 'That did not work'); return v
}
/** One at a time, in order. What the server says is only shown once nothing newer is on its way to it. */
function send(what: string, body: object) {
  waiting++
  const mine = app.name
  line = line.then(async () => {
    try { const s = await ask<Snapshot>(what, { name: mine, ...body }); waiting--; if (!waiting && app.name === mine) take(s) }
    catch (e) { waiting--; toast((e as Error).message); if (!waiting && app.name === mine) await ask<Snapshot>(`file?name=${encodeURIComponent(mine)}`).then(take, () => {}) }
  })
  return line
}
export const settled = () => line

/** Make a change that stays: one undo step. */
export function commit(edits: Edit[], then?: string[]) {
  if (!edits.length) { rewind(); return }
  edits = varied(edits)
  try { edits = centered(base, edits).edits } catch { /* what is wrong is said below */ }
  try { base = apply(base, edits) } catch (e) { toast((e as Error).message); return rewind() }
  if (then) app.selected = new Set(then), app.peek = new Set(then)
  // The eye was used: what it says is what shows.
  if (edits.some(e => e.op === 'set' && e.props && ('Visible' in e.props || 'Enabled' in e.props))) app.peek.clear()
  app.canUndo = true; app.canRedo = false // now, not when the answer comes: ⌘Z can be quicker
  show(base); void send('edit', { edits })
}
/** Show a change that may still go another way, as while dragging. */
export function preview(edits: Edit[]) { try { show(apply(base, varied(edits))) } catch { /* not a state worth showing */ } }
export function rewind() { if (app.doc !== base) show(base) }
export const undo = () => { rewind(); void send('undo', {}) }, redo = () => { rewind(); void send('redo', {}) }

const leave = () => { app.selected.clear(); app.peek.clear(); app.component = app.query = app.state = null }
type How = 'chose' | 'followed' | 'again'
/** This tab, to the server. */
export const tab = crypto.randomUUID()
const tell = (how: How) => { if (app.name) void ask('showing', { name: app.name, tab, how }).catch(() => {}) }
export async function open(name: string, how: How = 'chose') {
  await line
  await opened(ask<Snapshot>(`file?name=${encodeURIComponent(name)}`), how)
}
export async function opened(p: Promise<Snapshot>, how: How = 'chose') { const s = await p, was = app.name; leave(); take(s); remember(); tell(how); if (!was || projectOf(was) !== projectOf(s.name)) onOther({ type: 'images', project: projectOf(s.name) }) }
/** The open file is gone: nothing is open. */
export function closed() { leave(); app.name = ''; app.canUndo = app.canRedo = false; base = { version: 1, screens: [] }; show(base); remember() }
function remember() {
  keep('file', app.name); const p = projectOf(app.name)
  history.replaceState(null, '', app.name ? `?file=${encodeURIComponent(app.name).replace('%2F', '/')}` : location.pathname); document.title = `${app.name ? `${leafOf(app.name)} · ${p === null ? '' : `${p} · `}` : ''}Roblox UI Editor`
}
/** The file is called something else now, or is in another project. */
function renamed({ from, to }: { from: string; to: string }) {
  const now = app.name === from ? to : from.endsWith('/') && app.name.startsWith(from) ? to + app.name.slice(from.length) : ''; if (!now || now === app.name) return
  const p = projectOf(app.name); app.name = now; remember(); refresh(); if (projectOf(now) !== p) onOther({ type: 'images', project: projectOf(now) })
}

export let onFiles = () => {}
export const setOnFiles = (f: () => void) => { onFiles = f }
/** What else the server may send: jobs for this tab, words to show, files to open. */
export let onOther: (m: any) => void = () => {}
export const setOnOther = (f: (m: any) => void) => { onOther = f }
export function connect() {
  const s = new EventSource(`/api/events?tab=${tab}${matchMedia('(max-width: 760px)').matches ? '&phone' : ''}`)
  let lost = false
  s.onerror = () => { lost = true }
  s.onopen = () => { if (lost) { lost = false; onFiles(); onOther({ type: 'images', project: projectOf(app.name) }); tell('again'); if (app.name && !waiting) void ask<Snapshot>(`file?name=${encodeURIComponent(app.name)}`).then(take, () => {}) } }
  s.onmessage = e => {
    const m = JSON.parse(e.data)
    if (m.type === 'files') onFiles()
  else if (m.type === 'moved') { onOther(m); renamed(m.moved) }
    else if (m.type !== 'doc') onOther(m)
    // Not over what is being dragged here: that ends in an answer from the server anyway.
    else if (m.doc.name === app.name && m.doc.rev > rev && !waiting && app.doc === base) {
      // An agent at work in a window that starts closed: show it, or there is nothing to watch.
      const before = app.doc.screens; take(m.doc); const at = workedOn(before, app.doc.screens, screens()); if (at && !app.selected.size) { app.peek = new Set([at]); refresh() }
    }
  }
}

export function view(): { w: number; h: number; insets: Insets; input: Input } {
  const d: Device = app.device, up = app.upright && !!d.port, input = app.input ?? inputOf(d.kind)
  return up ? { w: d.h, h: d.w, insets: d.port!, input } : { w: d.w, h: d.h, insets: d.land, input }
}
