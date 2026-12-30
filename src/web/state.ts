// The open file, what is selected, and the way changes are made: tried here at once, then kept by the server.

import { apply, index, type Doc, type Edit, type Place } from '../core/edits.ts'
import { DEVICE, DEVICES, type Device } from '../core/devices.ts'
import type { Insets } from '../core/layout.ts'
import type { Node } from '../core/model.ts'
import { toast } from './ui.ts'

interface Snapshot { name: string; doc: Doc; rev: number; canUndo: boolean; canRedo: boolean }
const saved = (k: string, or: string) => localStorage.getItem(`rbxui.${k}`) ?? or
export const keep = (k: string, v: string) => localStorage.setItem(`rbxui.${k}`, v)

export const app = {
  name: '', doc: { version: 1, screens: [] } as Doc,
  selected: new Set<string>(), canUndo: false, canRedo: false,
  device: DEVICE[saved('device', '')] ?? DEVICES[0]!, upright: saved('upright', '') === '1', safe: saved('safe', '1') === '1',
  /** What a drag changes: pixels, or a share of the parent. */
  units: saved('units', 'offset') as 'offset' | 'scale',
}
/** The last version that is not just being tried, and where everything is in the one that shows. */
let base = app.doc, places = new Map<string, Place>(), rev = 0, waiting = 0
let line: Promise<unknown> = Promise.resolve()

const watchers = new Set<() => void>()
export const watch = (f: () => void) => { watchers.add(f) }
let asked = false
export function refresh() { if (asked) return; asked = true; requestAnimationFrame(() => { asked = false; for (const f of watchers) f() }) }

export const place = (id: string | null | undefined) => id ? places.get(id) : undefined
export const node = (id: string | null | undefined) => place(id)?.node
export const parent = (id: string) => place(id)?.parent ?? null
export const chosen = (): Node[] => [...app.selected].map(id => node(id)).filter(n => n !== undefined)
/** The one element that is selected, if it is only one. */
export const single = () => app.selected.size === 1 ? chosen()[0] : undefined
export function above(id: string): Node[] { const out: Node[] = []; for (let p = parent(id); p; p = parent(p.id!)) out.push(p); return out }
/** Without those that are inside another one that is selected too. */
export const tops = (ids: Iterable<string>) => { const all = [...ids], set = new Set(all); return all.filter(id => node(id) && !above(id).some(p => set.has(p.id!))) }
export function select(ids: Iterable<string>) { app.selected = new Set([...ids].filter(id => places.has(id))); refresh() }

function show(doc: Doc) { app.doc = doc; places = index(doc); for (const id of app.selected) if (!places.has(id)) app.selected.delete(id); refresh() }
function take(s: Snapshot) { app.name = s.name; app.canUndo = s.canUndo; app.canRedo = s.canRedo; rev = s.rev; base = s.doc; show(s.doc) }

export async function ask<T = any>(what: string, body?: object): Promise<T> {
  let r: Response
  try { r = await fetch(`/api/${what}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) } catch { throw new Error('The editor is not running any more. Start it again with npm start.') }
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
  try { base = apply(base, edits) } catch (e) { toast((e as Error).message); return rewind() }
  if (then) app.selected = new Set(then)
  app.canUndo = true; app.canRedo = false // now, not when the answer comes: ⌘Z can be quicker
  show(base); void send('edit', { edits })
}
/** Show a change that may still go another way, as while dragging. */
export function preview(edits: Edit[]) { try { show(apply(base, edits)) } catch { /* not a state worth showing */ } }
export function rewind() { if (app.doc !== base) show(base) }
export const undo = () => { rewind(); void send('undo', {}) }, redo = () => { rewind(); void send('redo', {}) }

export async function open(name: string) {
  await line
  const s = await ask<Snapshot>(`file?name=${encodeURIComponent(name)}`)
  app.selected.clear(); take(s); remember()
}
export async function opened(p: Promise<Snapshot>) { app.selected.clear(); take(await p); remember() }
function remember() { void ask('showing', { name: app.name }).catch(() => {}); keep('file', app.name); history.replaceState(null, '', `?file=${encodeURIComponent(app.name)}`); document.title = `${app.name} · Roblox UI Web` }

export let onFiles = () => {}
export const setOnFiles = (f: () => void) => { onFiles = f }
/** What else the server may send: jobs for this tab, words to show, files to open. */
export let onOther: (m: any) => void = () => {}
export const setOnOther = (f: (m: any) => void) => { onOther = f }
export function connect() {
  const s = new EventSource(matchMedia('(max-width: 760px)').matches ? '/api/events?phone' : '/api/events')
  let lost = false
  s.onerror = () => { lost = true }
  s.onopen = () => { if (lost) { lost = false; onFiles(); onOther({ type: 'images' }); if (app.name) void ask('showing', { name: app.name }).catch(() => {}); if (app.name && !waiting) void ask<Snapshot>(`file?name=${encodeURIComponent(app.name)}`).then(take, () => {}) } }
  s.onmessage = e => {
    const m = JSON.parse(e.data)
    if (m.type === 'files') onFiles()
    else if (m.type !== 'doc') onOther(m)
    // Not over what is being dragged here: that ends in an answer from the server anyway.
    else if (m.doc.name === app.name && m.doc.rev > rev && !waiting && app.doc === base) take(m.doc)
  }
}

export function view(): { w: number; h: number; insets: Insets } {
  const d: Device = app.device, up = app.upright && !!d.port
  return up ? { w: d.h, h: d.w, insets: d.port! } : { w: d.w, h: d.h, insets: d.land }
}
