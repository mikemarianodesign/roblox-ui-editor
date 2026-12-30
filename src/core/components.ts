// Components: a definition in the file, and instances that say only what is different about them.

import { index, newId, type Doc, type Edit } from './edits.ts'
import { isGui, isToken, type Layer, type Node, type Props } from './model.ts'

export const definition = (doc: Doc, id: string | undefined) => id === undefined ? undefined : doc.components?.find(c => c.id === id)
const layered = (a: Record<string, Props> | undefined, b: Record<string, Props> | undefined) => { if (!a || !b) return a ?? b; const out = { ...a }; for (const [k, v] of Object.entries(b)) out[k] = { ...out[k], ...v }; return out }
function mix<T extends Layer>(under: T, over: Layer | undefined): T {
  if (!over) return under
  const when = layered(under.when, over.when), styles = over.styles ?? under.styles, transition = over.transition ?? under.transition
  return { ...under, props: { ...under.props, ...over.props }, ...(when ? { when } : {}), ...(styles ? { styles } : {}), ...(transition ? { transition } : {}) }
}

/** The tree with what is in each instance written out. What is inside one has the id "instance/child". */
export function expand(doc: Doc, n: Node, prefix = '', over: Record<string, Layer> = {}): Node {
  const def = definition(doc, n.component), own = mix(n, prefix ? over[n.id!] : undefined), id = prefix + n.id!
  if (!def) return { ...own, id, ...(n.children ? { children: n.children.map(c => expand(doc, c, prefix, over)) } : {}) }
  // What is said further out wins.
  const inner: Record<string, Layer> = { ...n.over }
  if (prefix) for (const [k, v] of Object.entries(over)) if (k.startsWith(`${n.id}/`)) { const at = k.slice(n.id!.length + 1); inner[at] = mix(inner[at] ?? {}, v) }
  const { over: _, ...root } = mix({ ...def, component: n.component }, own)
  return { ...root, id, name: n.name ?? def.name, ...(n.locked ? { locked: true } : {}), children: (def.children ?? []).map(c => expand(doc, c, `${id}/`, inner)) }
}
/** What "instance/child" is, in its component. */
export function inner(doc: Doc, id: string): { instance: Node; path: string; node: Node } | undefined {
  const [first, ...rest] = id.split('/'), instance = index(doc).get(first!)?.node; if (!instance?.component || !rest.length) return
  let at = instance; for (const x of rest) { const d = definition(doc, at.component), n = d && inside(d).find(c => c.id === x); if (!n) return; at = n }
  return { instance, path: rest.join('/'), node: at }
}
export const inside = (n: Node): Node[] => (n.children ?? []).flatMap(c => [c, ...inside(c)])
export const everywhere = (doc: Doc): Node[] => [...doc.screens, ...doc.components ?? [], ...doc.styles ?? []].flatMap(n => [n, ...inside(n)])
export const instances = (doc: Doc, component: string) => everywhere(doc).filter(n => n.component === component)
/** Whether this holds an instance of that component, however deep. */
export function holds(doc: Doc, n: Node, component: string, past = new Set<string>()): boolean {
  return [n, ...inside(n)].some(c => c.component !== undefined && (c.component === component || !past.has(c.component) && (past.add(c.component), true) && !!definition(doc, c.component) && holds(doc, definition(doc, c.component)!, component, past)))
}

const PLACE = ['Position', 'AnchorPoint', 'LayoutOrder', 'ZIndex', 'Rotation']
/** An element becomes a component, with an instance of it where it was. */
export function componentize(doc: Doc, id: string, name: string, as = newId()): Edit[] {
  const p = index(doc).get(id); if (!p || !p.parent) throw new Error('Choose an element inside a ScreenGui')
  if (p.in === 'styles') throw new Error('A style cannot be a component'); if (p.node.component) throw new Error('This already is an instance of a component'); if (!isGui(p.node)) throw new Error(`A ${p.node.class} is not an element`)
  const own = Object.fromEntries(Object.entries(p.node.props ?? {}).filter(([k]) => PLACE.includes(k))), props = Object.fromEntries(Object.entries(p.node.props ?? {}).filter(([k]) => !PLACE.includes(k)))
  // Where it is belongs to the instance, and in each variant too.
  const split = (keep: boolean) => { const w = Object.entries(p.node.when ?? {}).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([x]) => PLACE.includes(x) === keep))] as const).filter(([, v]) => Object.keys(v).length); return w.length ? Object.fromEntries(w) : undefined }
  const { when: _, locked, ...rest } = structuredClone(p.node), def: Node = { ...rest, id: as, name, props: { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], ...props }, ...(split(false) ? { when: split(false)! } : {}) }
  return [{ op: 'delete', id }, { op: 'add', parent: null, to: 'components', node: def }, { op: 'add', parent: p.parent.id!, index: p.index, node: { class: p.node.class, id, name: p.node.name ?? p.node.class, component: as, props: { AnchorPoint: [0, 0], Position: [0, 0, 0, 0], ...own }, ...(split(true) ? { when: split(true)! } : {}), ...(locked ? { locked } : {}) } }]
}
/** An instance becomes ordinary elements that look the same. */
export function detach(doc: Doc, id: string): Edit[] {
  const p = index(doc).get(id), def = definition(doc, p?.node.component); if (!p || !def) throw new Error('This is not an instance of a component')
  // Instances inside it stay instances, with what was said of them from out here.
  const over = p.node.over ?? {}, copy = (n: Node): Node => {
    const own = mix(n, over[n.id!]), out: Node = { ...structuredClone(own), id: newId() }
    if (n.component) { const more: Record<string, Layer> = { ...out.over }; for (const [k, v] of Object.entries(over)) if (k.startsWith(`${n.id}/`)) { const at = k.slice(n.id!.length + 1); more[at] = mix(more[at] ?? {}, v) } if (Object.keys(more).length) out.over = more }
    else if (n.children) out.children = n.children.map(copy)
    return out
  }
  const { component: _, over: __, ...root } = mix({ ...def }, p.node)
  return [{ op: 'delete', id }, { op: 'add', parent: p.parent?.id ?? null, index: p.index, node: { ...structuredClone(root), id, name: p.node.name ?? def.name!, ...(p.node.locked ? { locked: true } : {}), children: (def.children ?? []).map(copy) } }]
}

// MARK: what goes along with some elements

export type Pack = Pick<Doc, 'components' | 'styles' | 'tokens' | 'queries'>
const tokensOf = (l: Layer | undefined): string[] => [l?.props, ...Object.values(l?.when ?? {})].flatMap(p => Object.values(p ?? {})).filter(isToken).map(t => t.token)
/** The components, styles, tokens and queries that these use, and those that those use, in the file's order. */
export function carried(doc: Doc, nodes: Node[]): Pack {
  const components = new Set<string>(), styles = new Set<string>(), tokens = new Set<string>(), queries = new Set<string>()
  const layer = (l: Layer) => { tokensOf(l).forEach(t => tokens.add(t)); for (const w of Object.keys(l.when ?? {})) { const q = /^@(\w+)/.exec(w)?.[1]; if (q) queries.add(q) } for (const s of l.styles ?? []) if (!styles.has(s)) { styles.add(s); const n = doc.styles?.find(x => x.id === s); if (n) [n, ...inside(n)].forEach(layer) } }
  const walk = (n: Node) => { layer(n); Object.values(n.over ?? {}).forEach(layer); if (n.component && !components.has(n.component)) { components.add(n.component); const d = definition(doc, n.component); if (d) [d, ...inside(d)].forEach(walk) } }
  nodes.flatMap(n => [n, ...inside(n)]).forEach(walk)
  const some = <T>(all: T[] | undefined, f: (x: T) => boolean) => { const l = (all ?? []).filter(f); return l.length ? l : undefined }
  const c = some(doc.components, x => components.has(x.id!)), s = some(doc.styles, x => styles.has(x.id!)), t = some(doc.tokens, x => tokens.has(x.name)), q = some(doc.queries, x => queries.has(x.name))
  return { ...(c ? { components: c } : {}), ...(s ? { styles: s } : {}), ...(t ? { tokens: t } : {}), ...(q ? { queries: q } : {}) }
}
/** Only these screens, and what they need. */
export const slim = (doc: Doc, screens: Node[]): Doc => ({ version: 1, screens, ...carried(doc, screens) })
/** What has to be added to a file before it can hold elements from another one. What has the same id or name is taken to be the same. */
export function bring(doc: Doc, pack: Pack): Edit[] {
  const out: Edit[] = [], free = (list: { name?: string }[] | undefined, name: string) => { let n = name; for (let i = 2; list?.some(x => x.name === n); i++) n = `${name}${i}`; return n }
  for (const t of pack.tokens ?? []) if (!doc.tokens?.some(x => x.name === t.name)) out.push({ op: 'token', name: t.name, to: { kind: t.kind, value: t.value } })
  for (const { name, ...q } of pack.queries ?? []) if (!doc.queries?.some(x => x.name === name)) out.push({ op: 'query', name, to: q })
  for (const s of pack.styles ?? []) if (!doc.styles?.some(x => x.id === s.id)) out.push({ op: 'add', parent: null, to: 'styles', node: { ...s, name: free(doc.styles, s.name!) } })
  // Those inside others first.
  const left = (pack.components ?? []).filter(c => !doc.components?.some(x => x.id === c.id))
  while (left.length) { const i = Math.max(0, left.findIndex(c => !left.some(o => o !== c && inside(c).some(x => x.component === o.id)))), c = left.splice(i, 1)[0]!; out.push({ op: 'add', parent: null, to: 'components', node: { ...c, name: free(doc.components, c.name!) } }) }
  return out
}
