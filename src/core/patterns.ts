// Ready-made steps that take several edits: a gamepad button with its picture on a button, and a menu that becomes one
// button where there is no room for it.

import { newId, NO_MAX, type Doc, type Edit, type Query } from './edits.ts'
import { index } from './edits.ts'
import { inside } from './components.ts'
import { get, glyph, glyphKey, isButton, isGui, isModifier, type Node, type Props, type UDim2 } from './model.ts'

const LAYOUTS = ['UIListLayout', 'UIGridLayout', 'UIPageLayout', 'UITableLayout']
const free = (doc: Doc, stem: string) => { let name = stem; for (let i = 2; doc.queries?.some(q => q.name === name); i++) name = `${stem}${i}`; return name }
/** The query for this, made if the file has none. */
function query(doc: Doc, is: (q: Query) => boolean, stem: string, to: Omit<Query, 'name'>): { name: string; edits: Edit[] } { const had = doc.queries?.find(is); if (had) return { name: had.name, edits: [] }; const name = free(doc, stem); return { name, edits: [{ op: 'query', name, to } as Edit] } }
const place = (doc: Doc, id: string) => { const p = index(doc).get(id); if (!p) throw new Error('That is part of an instance: change its component'); return p }

/** A shortcut on a button, with a picture of it that shows while a gamepad is used. */
export function hint(doc: Doc, id: string, key: string): Edit[] {
  const { node: n } = place(doc, id); if (!isButton(n)) throw new Error(`${n.name ?? n.class} is a ${n.class}, and a shortcut is for a button`)
  const set: Edit = { op: 'set', id, shortcut: key }, had = inside(n).find(c => c.class === 'ImageLabel' && glyphKey(c.props?.Image)); if (had) return [set, { op: 'set', id: had.id!, props: { Image: glyph(key) } }]
  if (n.component) throw new Error(`${n.name ?? n.class} is an instance: add the hint in its component, and then each instance can have its own shortcut`)
  const face = n.children?.find(c => c.name === 'Face' && isGui(c)), to = face && !face.component ? face : n, listed = !!to.children?.some(c => LAYOUTS.includes(c.class)), q = query(doc, q => q.PreferredInput === 'Gamepad' && !q.MinSize && !q.MaxSize, 'Gamepad', { PreferredInput: 'Gamepad' })
  // On its corner, where it covers no words, or just inside if it would be cut off there.
  let cut = get(n, 'ClipsDescendants') === true || get(to, 'ClipsDescendants') === true; for (let p = place(doc, id).parent; p; p = index(doc).get(p.id!)?.parent ?? null) if (p.class === 'ScrollingFrame' || p.class === 'CanvasGroup' || get(p, 'ClipsDescendants') === true) cut = true
  const at: Props = listed ? { LayoutOrder: -1000 } : cut ? { Position: [0, 4, 0, 4] } : { AnchorPoint: [0.5, 0.5], Position: [0, 4, 0, 4] }
  return [set, ...q.edits, { op: 'add', parent: to.id!, node: { class: 'ImageLabel', id: newId(), name: 'Hint', props: { Image: glyph(key), Size: [0, 28, 0, 28], ...at, ZIndex: 10, Visible: false, BackgroundColor3: '#1b1b1f', BackgroundTransparency: 0 }, when: { [`@${q.name}`]: { Visible: true } }, children: [{ class: 'UICorner', id: newId(), props: { CornerRadius: [0.5, 0] } }] } }]
}

/** A group of buttons that becomes one Menu button on narrow screens, and opens from it. */
export function collapse(doc: Doc, id: string, o: { name?: string; query?: string } = {}): { edits: Edit[]; button: string } {
  const p = place(doc, id), n = p.node, who = n.name ?? n.class; if (!isGui(n) || isButton(n) || !p.parent) throw new Error(`${who} is a ${n.class}: collapse is for the element that holds a group of buttons`)
  if (get(n, 'Visible') === false) throw new Error(`${who} is hidden: collapse is for a menu that shows where there is room`)
  if ([...index(doc).values()].some(x => x.node.interaction?.target === id && x.node.interaction.autoClose)) throw new Error(`${who} already has a menu button`)
  if (o.query && !doc.queries?.some(q => q.name === o.query)) throw new Error(`There is no query ${o.query}`)
  const q = o.query ? { name: o.query, edits: [] as Edit[] } : query(doc, q => !q.PreferredInput && !q.MinSize && !!q.MaxSize && q.MaxSize[0] >= 450 && q.MaxSize[0] <= 700 && q.MaxSize[1] >= NO_MAX, 'Narrow', { MaxSize: [600, NO_MAX] }), on = `@${q.name}`
  const like = inside(n).find(isButton), face = like?.children?.find(c => c.name === 'Face' && isGui(c)), look = face ?? like, pick = (k: string) => look?.props?.[k] ?? like?.props?.[k]
  const now = { ...n.props, ...n.when?.[on] }, a = Array.isArray(now.AnchorPoint) ? now.AnchorPoint as number[] : [0, 0], at = Array.isArray(now.Position) ? now.Position as UDim2 : [0, 0, 0, 0], size = 48, by = size + 8, ink = pick('TextColor3') ?? '#ffffff', button = newId()
  // The menu opens next to its button: under it, over it, or beside it when it is in the middle of an edge.
  const open: UDim2 = a[1] === 0.5 ? [at[0], at[1] + (a[0]! > 0.5 ? -by : by), at[2], at[3]] : [at[0], at[1], at[2], at[3] + (a[1]! > 0.5 ? -by : by)]
  const bar = (i: number): Node => ({ class: 'Frame', id: newId(), name: `Bar${i + 1}`, props: { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, (i - 1) * 7], Size: [0, 22, 0, 3], BackgroundColor3: ink }, children: [{ class: 'UICorner', id: newId(), props: { CornerRadius: [0, 2] } }] })
  const copy = (c: Node): Node => ({ class: c.class, id: newId(), ...(c.name ? { name: c.name } : {}), ...(c.props ? { props: structuredClone(c.props) } : {}) }), dress = (look?.children ?? []).filter(c => isModifier(c) && ['UICorner', 'UIStroke', 'UIGradient'].includes(c.class)).map(copy)
  const back = pick('BackgroundColor3'), clear = look?.props?.BackgroundTransparency
  const node: Node = { class: 'TextButton', id: button, name: o.name ?? 'MenuButton', interaction: { does: 'OpenClose', target: id, autoClose: true },
    props: { Text: '', AnchorPoint: a, Position: at, Size: [0, size, 0, size], BackgroundColor3: back ?? '#2a2d3a', BackgroundTransparency: typeof clear === 'number' && clear < 0.6 ? clear : 0, Visible: false, ...(now.LayoutOrder !== undefined ? { LayoutOrder: now.LayoutOrder } : {}), ...(now.ZIndex !== undefined ? { ZIndex: now.ZIndex } : {}) },
    when: { [on]: { Visible: true } }, children: [...(dress.some(c => c.class === 'UICorner') ? dress : [{ class: 'UICorner', id: newId(), props: { CornerRadius: [0, 12] } }, ...dress]), ...[0, 1, 2].map(bar)] }
  const listed = !!p.parent.children?.some(c => LAYOUTS.includes(c.class))
  return { button, edits: [...q.edits, { op: 'add', parent: p.parent.id!, index: p.index, node }, { op: 'set', id, when: on, props: { Visible: false, ZIndex: Math.max(10, Number(now.ZIndex ?? 1)), ...(listed ? {} : { Position: open }) } }, ...(n.motion ? [] : [{ op: 'set', id, motion: { from: 'Scale', time: 0.16, style: 'Back', close: { from: 'Scale', time: 0.1 } } } as Edit])] }
}
