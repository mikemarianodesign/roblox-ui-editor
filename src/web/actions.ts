// What the buttons, menus and keys do to the elements.

import { flowOf, fresh, index, newId, reorder, shown, apply, type Edit } from '../core/edits.ts'
import { isContainer, isGui, isModifier, type Node, type Value } from '../core/model.ts'
import { above, app, chosen, commit, node, parent, place, single, tops } from './state.ts'
import { toast } from './ui.ts'

const WHITE = '#ffffff', INK = '#1b1e24', FONT = { family: 'BuilderSans', weight: 500 }
const label = { FontFace: FONT, TextSize: 20, TextColor3: WHITE }
/** What a new one looks like. Studio's own (gray, bordered, size 8) is never what anyone wants. */
export const NEW: Record<string, { name: string; size: [number, number]; props: Record<string, Value>; children?: Node[] }> = {
  Frame: { name: 'Frame', size: [240, 160], props: { BackgroundColor3: '#2b3040' }, children: [{ class: 'UICorner', props: { CornerRadius: [0, 12] } }] },
  TextLabel: { name: 'Label', size: [200, 40], props: { ...label, Text: 'Label', BackgroundTransparency: 1 } },
  TextButton: { name: 'Button', size: [160, 48], props: { ...label, FontFace: { family: 'BuilderSans', weight: 700 }, Text: 'Button', BackgroundColor3: '#335fff' }, children: [{ class: 'UICorner', props: { CornerRadius: [0, 10] } }] },
  ImageLabel: { name: 'Image', size: [120, 120], props: { BackgroundTransparency: 1, ScaleType: 'Fit' } },
  TextBox: { name: 'Input', size: [240, 44], props: { ...label, TextSize: 18, Text: '', PlaceholderText: 'Type here', PlaceholderColor3: '#8b93a7', TextXAlignment: 'Left', BackgroundColor3: INK, ClearTextOnFocus: false }, children: [{ class: 'UICorner', props: { CornerRadius: [0, 8] } }, { class: 'UIPadding', props: { PaddingLeft: [0, 12], PaddingRight: [0, 12] } }] },
  ScrollingFrame: { name: 'Scroll', size: [260, 240], props: { BackgroundColor3: '#2b3040', CanvasSize: [0, 0, 0, 0], AutomaticCanvasSize: 'Y', ScrollingDirection: 'Y', ScrollBarThickness: 6 }, children: [{ class: 'UIListLayout', props: { SortOrder: 'LayoutOrder', Padding: [0, 8] } }] },
}
/** Like the others, but numbered: Button, Button2, Button3. Scripts find elements by name. */
export function named(want: string, p: Node | null) {
  const taken = new Set((p ? p.children ?? [] : app.doc.screens).map(c => c.name)), stem = want.replace(/\d+$/, '') || want
  let n = want; for (let i = 2; taken.has(n); i++) n = stem + i
  return n
}
const last = (p: Node | null) => Math.max(0, ...(p?.children ?? []).map(c => (c.props?.LayoutOrder as number | undefined) ?? 0)) + 1

export function make(cls: string, into: Node, at?: { x: number; y: number; w?: number; h?: number }, own?: { name: string; size: [number, number]; props: Record<string, Value> }) {
  const n = own ? { ...NEW[cls]!, ...own, props: { ...NEW[cls]!.props, ...own.props } } : NEW[cls]!, id = newId(), w = at?.w ?? n.size[0], h = at?.h ?? n.size[1], flow = flowOf(into)
  const spot: Record<string, Value> = flow ? { LayoutOrder: last(into) } : at ? { Position: [0, Math.round(at.x), 0, Math.round(at.y)] } : { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0] }
  commit([{ op: 'add', parent: into.id!, node: { class: cls, id, name: named(n.name, into), props: { Size: [0, Math.round(w), 0, Math.round(h)], ...spot, BorderSizePixel: 0, ...n.props }, children: (n.children ?? []).map(fresh) } }], [id])
}
export function addScreen() { const id = newId(); commit([{ op: 'add', parent: null, node: { class: 'ScreenGui', id, name: named('Screen', null), props: { ResetOnSpawn: false, ZIndexBehavior: 'Sibling', DisplayOrder: app.doc.screens.length } } }], [id]) }
export function addModifier(n: Node, cls: string, props: Record<string, Value> = {}) { commit([{ op: 'add', parent: n.id!, index: 0, node: { class: cls, id: newId(), props } }]) }

/** Where something new goes: in what is selected, or beside it, or on the first screen that shows. */
export function home(): Node | undefined {
  const s = single()
  if (s) { if (isContainer(s)) return s; const p = above(s.id!).find(isContainer); if (p) return p }
  return app.doc.screens.find(x => x.props?.Enabled !== false) ?? app.doc.screens[0]
}
export function remove() { const ids = tops(app.selected); if (ids.length) commit(ids.map(id => ({ op: 'delete', id })), []) }

/** Copies of these into a parent, each named like nothing else there. */
function paste(nodes: Node[], into: (n: Node) => Node | null, nudge: number, after = false) {
  const ids: string[] = []; let doc = app.doc
  const edits: Edit[] = []
  try {
    for (const n of nodes) {
      const p = into(n), here = p ? index(doc).get(p.id!)!.node : null, c = fresh(n); ids.push(c.id!)
      if (n.class === 'ScreenGui' ? p : !p) continue
      const taken = new Set((here ? here.children ?? [] : doc.screens).map(x => x.name)), stem = (c.name ?? c.class).replace(/\d+$/, '') || c.class
      for (let i = 2; taken.has(c.name); i++) c.name = stem + i
      if (here && flowOf(here)) c.props = { ...c.props, LayoutOrder: Math.max(0, ...(here.children ?? []).map(x => (x.props?.LayoutOrder as number | undefined) ?? 0)) + 1 }
      else if (nudge && c.props?.Position) { const q = c.props.Position as number[]; c.props.Position = [q[0]!, q[1]! + nudge, q[2]!, q[3]! + nudge] }
      const e: Edit[] = [{ op: 'add', parent: p?.id ?? null, node: c }]
      doc = apply(doc, e); edits.push(...e)
      if (after && here && flowOf(here)) { const now = index(doc).get(here.id!)!.node, order = shown(now), at = order.findIndex(x => x.id === n.id); const r = reorder(doc, [c.id!], now, order[at + 1]?.id === c.id ? null : order[at + 1]?.id ?? null); doc = apply(doc, r); edits.push(...r) }
    }
  } catch (e) { return toast((e as Error).message) }
  if (edits.length) commit(edits, ids)
}
export const duplicate = () => paste(tops(app.selected).map(id => node(id)!), n => parent(n.id!), 12, true)

const MARK = 'roblox-ui-web'
export const copied = () => JSON.stringify({ [MARK]: 1, nodes: tops(app.selected).map(id => node(id)) })
export function pasteText(text: string): boolean {
  let d: any; try { d = JSON.parse(text) } catch { return false }
  if (!d?.[MARK] || !Array.isArray(d.nodes)) return false
  const s = single(), to = home()
  // Pasted where it was copied, it goes beside the first one, not inside it.
  const same = s && d.nodes.some((n: Node) => n.id === s.id) ? parent(s.id!) : to
  paste(d.nodes, n => n.class === 'ScreenGui' ? null : same ?? null, 12)
  return true
}

/** One step, or all the way, to the front or back. Siblings paint by ZIndex first, so that is made the same. */
export function stack(way: 1 | -1, all = false) {
  const s = single(); if (!s || !isGui(s)) return
  const p = parent(s.id!)!, kids = p.children!.filter(isGui)
  const z = (n: Node) => (n.props?.ZIndex as number | undefined) ?? 1
  const order = kids.map((c, i) => ({ c, i })).sort((a, b) => z(a.c) - z(b.c) || a.i - b.i).map(x => x.c), at = order.indexOf(s)
  const to = all ? (way > 0 ? order.length - 1 : 0) : Math.max(0, Math.min(order.length - 1, at + way)); if (to === at) return
  order.splice(at, 1); order.splice(to, 0, s)
  const mods = p.children!.filter(isModifier).length
  const edits: Edit[] = p.children!.filter(isModifier).map((m, i) => ({ op: 'move', id: m.id!, parent: p.id!, index: i }))
  order.forEach((c, i) => edits.push({ op: 'move', id: c.id!, parent: p.id!, index: mods + i }))
  const least = z(order[0]!), flat = order.every(c => z(c) === least)
  if (!flat) order.forEach(c => { if (z(c) !== 1) edits.push({ op: 'set', id: c.id!, props: { ZIndex: 1 } }) })
  commit(edits)
}

/** Put what is selected in a new frame around it. `box` is their bounds in the parent, in its pixels. */
export function wrap(box: { x: number; y: number; w: number; h: number } | null, rects: Map<string, { x: number; y: number; ax: number; ay: number; w: number; h: number }>) {
  const ids = tops(app.selected).filter(id => isGui(node(id)!)); if (!ids.length || !box) return
  const p = parent(ids[0]!)!; if (ids.some(id => parent(id) !== p)) return toast('Only elements with the same parent can go in one frame')
  const id = newId(), edits: Edit[] = [], order = shown(p).filter(c => ids.includes(c.id!)), first = Math.min(...order.map(c => place(c.id!)!.index))
  const lead = order[0]!, flow = flowOf(p)
  edits.push({ op: 'add', parent: p.id!, index: first, node: { class: 'Frame', id, name: named('Group', p), props: { Position: [0, Math.round(box.x), 0, Math.round(box.y)], Size: [0, Math.round(box.w), 0, Math.round(box.h)], BackgroundTransparency: 1, BorderSizePixel: 0, ...(flow ? { LayoutOrder: lead.props?.LayoutOrder ?? 0 } : {}) } } })
  p.children!.filter(c => ids.includes(c.id!)).forEach(c => { const r = rects.get(c.id!)!; edits.push({ op: 'move', id: c.id!, parent: id }, { op: 'set', id: c.id!, props: { Position: [0, Math.round(r.x - Math.round(box.x) + r.ax * r.w), 0, Math.round(r.y - Math.round(box.y) + r.ay * r.h)], Size: [0, Math.round(r.w), 0, Math.round(r.h)] } }) })
  commit(edits, [id])
}
export const setAll = (props: Record<string, Value | null>, among = chosen()): Edit[] => among.map(n => ({ op: 'set', id: n.id!, props }))
