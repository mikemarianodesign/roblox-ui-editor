// Every change to a file, by hand or by an agent, is a list of these. One list is one undo step.

import { check, CLASSES, isGui, isModifier, isText, valid, type Node, type Value } from './model.ts'

export interface Doc { version: 1; screens: Node[] }
export type Edit =
  | { op: 'add'; node: Node; parent: string | null; index?: number }
  | { op: 'set'; id: string; props?: Record<string, Value | null>; name?: string; locked?: boolean }
  | { op: 'move'; id: string; parent: string | null; index?: number }
  | { op: 'delete'; id: string }

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('')
/** A copy with ids of its own. */
export const fresh = (n: Node): Node => ({ ...structuredClone(n), id: newId(), ...(n.children ? { children: n.children.map(fresh) } : {}) })
export const blank = (): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', name: 'Screen', id: newId(), props: { ResetOnSpawn: false, ZIndexBehavior: 'Sibling' } }] })

export interface Place { node: Node; parent: Node | null; index: number }
export function index(doc: Doc): Map<string, Place> {
  const all = new Map<string, Place>()
  const walk = (list: Node[], parent: Node | null) => list.forEach((node, i) => { if (all.has(node.id!)) throw new Error(`Two elements share the id ${node.id}`); all.set(node.id!, { node, parent, index: i }); walk(node.children ?? [], node) })
  walk(doc.screens, null)
  return all
}

const ONE = new Set(['UICorner', 'UIPadding', 'UIScale', 'UIAspectRatioConstraint', 'UISizeConstraint', 'UITextSizeConstraint', 'UIFlexItem', 'UIGradient'])
/** Why this cannot go in there, if it cannot. */
export function refused(n: Node, parent: Node | null): string | null {
  if (!parent) return n.class === 'ScreenGui' ? null : `Only a ScreenGui can be at the top, not a ${n.class}`
  if (n.class === 'ScreenGui') return 'A ScreenGui can only be at the top'
  if (isModifier(parent) && !(parent.class === 'UIStroke' && n.class === 'UIGradient')) return `Nothing goes in a ${parent.class}`
  if (parent.class === 'ScreenGui' && isModifier(n) && ['UICorner', 'UIStroke', 'UIGradient', 'UIFlexItem', 'UISizeConstraint', 'UIAspectRatioConstraint'].includes(n.class)) return `A ${n.class} does nothing in a ScreenGui`
  if (n.class === 'UITextSizeConstraint' && !isText(parent)) return 'A UITextSizeConstraint is only for text'
  const others = (parent.children ?? []).filter(c => c !== n && c.id !== n.id)
  if (ONE.has(n.class) && others.some(c => c.class === n.class)) return `${parent.name ?? parent.class} already has a ${n.class}`
  if (/^UI(List|Grid)Layout$/.test(n.class) && others.some(c => /^UI(List|Grid)Layout$/.test(c.class))) return `${parent.name ?? parent.class} already has a layout`
  return null
}

/** The file after these edits. The one given is left as it was; if any edit is wrong, none is made. */
export function apply(doc: Doc, edits: Edit[]): Doc {
  const next = structuredClone(doc)
  for (const e of edits) {
    const all = index(next), at = (id: string) => { const p = all.get(id); if (!p) throw new Error(`There is no element ${id}`); return p }
    const list = (parent: string | null) => { if (parent === null) return next.screens; const p = at(parent).node; return p.children ??= [] }
    const put = (n: Node, parent: string | null, i?: number) => {
      const why = refused(n, parent === null ? null : at(parent).node); if (why) throw new Error(why)
      const l = list(parent); l.splice(Math.max(0, Math.min(i ?? l.length, l.length)), 0, n)
    }
    if (e.op === 'add') {
      const n = structuredClone(e.node)
      const walk = (c: Node, parent?: Node) => { c.id ??= newId(); if (typeof c.id !== 'string' || all.has(c.id)) throw new Error(`The id ${c.id} is taken`); if (parent) { const why = refused(c, parent); if (why) throw new Error(why) } c.children?.forEach(x => walk(x, c)) }
      const bad = check(n); if (bad.length) throw new Error(bad[0])
      walk(n); put(n, e.parent, e.index)
    } else if (e.op === 'set') {
      const n = at(e.id).node
      for (const [k, v] of Object.entries(e.props ?? {})) {
        const kind = CLASSES[n.class]![k]
        if (!kind || !Object.hasOwn(CLASSES[n.class]!, k)) throw new Error(`${n.class} has no ${k}`)
        if (v === null) { delete n.props?.[k]; continue }
        if (!valid(kind, v)) throw new Error(`${k}: ${JSON.stringify(v)} is not a ${kind}`)
        ;(n.props ??= {})[k] = structuredClone(v)
      }
      if (e.name !== undefined) n.name = String(e.name).slice(0, 100) || n.class
      if (e.locked !== undefined) { if (e.locked) n.locked = true; else delete n.locked }
    } else if (e.op === 'move') {
      const { node, parent, index: i } = at(e.id)
      const inside = (n: Node): boolean => n.id === e.parent || !!n.children?.some(inside)
      if (inside(node)) throw new Error('An element cannot go inside itself')
      list(parent?.id ?? null).splice(i, 1)
      put(node, e.parent, e.index)
    } else if (e.op === 'delete') {
      const { parent, index: i } = at(e.id)
      list(parent?.id ?? null).splice(i, 1)
    } else throw new Error(`${JSON.stringify((e as any).op)} is not an edit`)
  }
  index(next)
  return next
}

/** Checks a file read from disk, and gives an id to whatever has none. */
export function parse(raw: unknown): Doc {
  const d = raw as Doc
  if (!d || d.version !== 1 || !Array.isArray(d.screens)) throw new Error('This is not a Roblox UI file')
  const bad = d.screens.flatMap(s => check(s)); if (bad.length) throw new Error(bad[0])
  const walk = (n: Node, parent: Node | null) => { const why = refused(n, parent); if (why) throw new Error(why); n.id ??= newId(); n.children?.forEach(c => walk(c, n)) }
  d.screens.forEach(s => walk(s, null)); index(d)
  return d
}

/** Children in the order they are seen: a layout goes by LayoutOrder, or by name. */
export function shown(n: Node): Node[] {
  const kids = (n.children ?? []).filter(isGui), flow = flowOf(n)
  if (!flow) return kids
  const by = flow.props?.SortOrder ?? 'Name', o = (c: Node) => (c.props?.LayoutOrder as number | undefined) ?? 0
  return kids.map((c, i) => ({ c, i })).sort((a, b) => (by === 'Name' ? (a.c.name ?? '') < (b.c.name ?? '') ? -1 : (a.c.name ?? '') > (b.c.name ?? '') ? 1 : 0 : o(a.c) - o(b.c)) || a.i - b.i).map(x => x.c)
}
export const flowOf = (n: Node | null | undefined) => n?.children?.find(c => c.class === 'UIListLayout' || c.class === 'UIGridLayout')

/** Put these in a parent before one of its children (or last), and number them if a layout goes by number. */
export function reorder(doc: Doc, ids: string[], parent: Node | null, before: string | null): Edit[] {
  const all = index(doc), kids = parent ? shown(parent) : doc.screens, rest = kids.filter(c => !ids.includes(c.id!)), i = before ? rest.findIndex(c => c.id === before) : rest.length
  const order = [...rest.slice(0, i), ...ids.map(id => all.get(id)!.node), ...rest.slice(i)], other = (parent?.children ?? []).filter(c => !isGui(c))
  // Modifiers stay first, so an element's place among its siblings can be counted.
  const out: Edit[] = order.map((c, n) => ({ op: 'move', id: c.id!, parent: parent?.id ?? null, index: other.length + n }))
  other.forEach((c, n) => out.unshift({ op: 'move', id: c.id!, parent: parent!.id!, index: other.length - 1 - n }))
  const flow = flowOf(parent)
  if (flow?.props?.SortOrder === 'LayoutOrder') order.forEach((c, n) => { if ((c.props?.LayoutOrder ?? 0) !== n + 1) out.push({ op: 'set', id: c.id!, props: { LayoutOrder: n + 1 } }) })
  return out
}
