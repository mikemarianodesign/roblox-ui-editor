// What an agent says, made into edits. It may name elements instead of using ids, and leaves out what Studio would get wrong.

import { apply, flowOf, fresh, index, newId, reorder, shown, type Doc, type Edit } from './edits.ts'
import { CLASSES, get, isGui, isText, type Kind, type Node, type Value } from './model.ts'

export type Said =
  | { op: 'add'; in?: string; before?: string; node: Node }
  | { op: 'set'; id: string | string[]; props?: Record<string, Value | null>; name?: string }
  | { op: 'move'; id: string; in?: string; before?: string }
  | { op: 'duplicate'; id: string; name?: string; newId?: string }
  | { op: 'delete'; id: string }

const HOW: Partial<Record<Kind, string>> = { UDim: '[scale, offset]', UDim2: '[xScale, xOffset, yScale, yOffset]', Vector2: '[x, y]', Color3: '"#rrggbb"', Rect: '[left, top, right, bottom]', Font: '{"family":"BuilderSans","weight":700}', ColorSequence: '[[0,"#rrggbb"],[1,"#rrggbb"]]', NumberSequence: '[[0,0],[1,1]]' }
export const howTo = (k: Kind) => HOW[k] ?? k

/** Several at once: a list, or a path with * in it, such as "Day*\/Icon". */
export function findAll(doc: Doc, refs: string | string[]): Node[] {
  const out = new Set<Node>()
  for (const ref of [refs].flat()) {
    if (!ref.includes('*')) { out.add(find(doc, ref)); continue }
    const all = index(doc), parts = ref.split('/').map(p => new RegExp(`^${p.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`)), was = out.size
    for (const p of all.values()) { let at: typeof p | undefined = p, i = parts.length - 1; for (; i >= 0 && at && parts[i]!.test(at.node.name ?? at.node.class); i--) at = at.parent ? all.get(at.parent.id!) : undefined; if (i < 0) out.add(p.node) }
    if (out.size === was) throw new Error(`Nothing matches ${ref}`)
  }
  return [...out]
}
/** By id, by name if only one has it, or by path: "Shop/Window/Buy". */
export function find(doc: Doc, ref: string): Node {
  const all = index(doc), direct = all.get(ref); if (direct) return direct.node
  const parts = ref.split('/'), full = (id: string): string[] => { const p = all.get(id)!; return [...(p.parent ? full(p.parent.id!) : []), p.node.name ?? p.node.class] }
  const hits = [...all.values()].filter(p => { if ((p.node.name ?? p.node.class) !== parts.at(-1)) return false; const f = full(p.node.id!); return parts.every((x, i) => f[f.length - parts.length + i] === x) })
  if (hits.length === 1) return hits[0]!.node
  throw new Error(hits.length ? `${hits.length} elements are called ${ref}: use one of these ids: ${hits.slice(0, 8).map(h => `${h.node.id} (${full(h.node.id!).join('/')})`).join(', ')}` : `There is no element ${ref}. get_document lists them.`)
}

/** "Enum.FillDirection.Vertical" and the like, as this has them. */
function plain(n: Node): Node {
  const props = Object.fromEntries(Object.entries(n.props ?? {}).map(([k, v]) => [k, enumed(n.class, k, v)]))
  return { ...n, props, ...(n.children ? { children: n.children.map(plain) } : {}) }
}
const enumed = (cls: string, k: string, v: Value) => CLASSES[cls]?.[k]?.startsWith('Enum.') && typeof v === 'string' ? v.split('.').at(-1)! : v
/** Studio's own start for these is never wanted: a border, tiny text in an old font, lists in order of name. */
function started(n: Node, parent: Node | null, at: number): Node {
  const p: Record<string, Value> = { ...n.props }
  if (n.class === 'ScreenGui') { p.ZIndexBehavior ??= 'Sibling'; p.ResetOnSpawn ??= false }
  if (isGui(n)) { p.BorderSizePixel ??= 0; if (get(flowOf(parent) ?? n, 'SortOrder') === 'LayoutOrder') p.LayoutOrder ??= at }
  if (isText(n)) { p.FontFace ??= { family: 'BuilderSans', weight: 500 }; if (p.TextSize === undefined && !p.TextScaled) p.TextSize = 18; p.Text ??= ''; p.TextColor3 ??= '#ffffff' }
  if (n.class === 'UIListLayout' || n.class === 'UIGridLayout') p.SortOrder ??= 'LayoutOrder'
  const out: Node = { ...n, props: p }; let i = 0
  // The layout has to have its start before its brothers ask about it.
  const kids = n.children?.map(c => c.class === 'UIListLayout' || c.class === 'UIGridLayout' ? started(c, null, 0) : c)
  if (kids) { out.children = kids; out.children = kids.map(c => started(c, out, isGui(c) ? ++i : 0)) }
  return out
}
const next = (p: Node | null) => Math.max(0, ...(p?.children ?? []).filter(isGui).map(c => (c.props?.LayoutOrder as number | undefined) ?? 0)) + 1

/** What there is instead of a property that there is not. */
function hint(m: string): string {
  const x = /(\w+) has no (\w+)/.exec(m), has = x && Object.hasOwn(CLASSES, x[1]!) ? Object.keys(CLASSES[x[1]!]!) : null; if (!x || !has) return ''
  const by = Object.keys(CLASSES).filter(c => Object.hasOwn(CLASSES[c]!, x[2]!))
  return `${/^TextStroke/.test(x[2]!) ? '. For an outline add a UIStroke in it' : by.length ? `, which belongs to ${by.slice(0, 6).join(', ')}` : ''}. It has ${has.join(', ')}`
}

/** The edits, and the elements they made. Each sees what those before it did. */
export function edits(doc: Doc, said: Said[]): { edits: Edit[]; made: { id: string; name: string }[]; doc: Doc } {
  const out: Edit[] = [], made: { id: string; name: string }[] = []; let d = doc
  const run = (e: Edit[]) => { if (e.length) { d = apply(d, e); out.push(...e) } }
  said.forEach((s, i) => {
    try {
      if (s.op === 'add') {
        const into = s.in === undefined ? null : find(d, s.in)
        if (!s.node || typeof s.node.class !== 'string' || !Object.hasOwn(CLASSES, s.node.class)) throw new Error(`${s.node?.class} is not supported. These are: ${Object.keys(CLASSES).join(', ')}`)
        const n = started(plain(s.node), into, next(into)), before = s.before === undefined ? undefined : find(d, s.before)
        const ids = (c: Node) => { c.id ??= newId(); if (!/^[\w-]{1,40}$/.test(c.id)) throw new Error(`${JSON.stringify(c.id)} is not an id: use letters, digits, _ and -`); c.children?.forEach(ids) }; ids(n)
        run([{ op: 'add', node: n, parent: into?.id ?? null, index: isGui(n) || !into ? undefined : 0 }])
        if (before) run(reorder(d, [n.id!], into && find(d, into.id!), before.id!))
        made.push({ id: n.id!, name: n.name ?? n.class })
      } else if (s.op === 'set') {
        for (const n of findAll(d, s.id)) run([{ op: 'set', id: n.id!, ...(s.props ? { props: Object.fromEntries(Object.entries(s.props).map(([k, v]) => [k, v === null ? v : enumed(n.class, k, v)])) } : {}), ...(s.name !== undefined ? { name: s.name } : {}) }])
      } else if (s.op === 'move') {
        const n = find(d, s.id), had = index(d).get(n.id!)!.parent, into = s.in === undefined ? had : find(d, s.in)
        const before = s.before === undefined ? null : find(d, s.before).id!
        if (before && index(d).get(before)!.parent?.id !== into?.id) throw new Error(`${s.before} is not in ${into?.name ?? 'the file'}`)
        if (into?.id !== had?.id) run([{ op: 'move', id: n.id!, parent: into?.id ?? null }])
        if (isGui(n) || !into) run(reorder(d, [n.id!], into && find(d, into.id!), before))
      } else if (s.op === 'duplicate') {
        const n = find(d, s.id), p = index(d).get(n.id!)!.parent, c = fresh(n); c.id = s.newId ?? c.id; if (s.name) c.name = s.name
        const order = p ? shown(p) : d.screens, after = order[order.findIndex(x => x.id === n.id) + 1]
        run([{ op: 'add', node: c, parent: p?.id ?? null }]); if (isGui(n) || !p) run(reorder(d, [c.id!], p && find(d, p.id!), after?.id ?? null))
        made.push({ id: c.id!, name: c.name ?? c.class })
      } else if (s.op === 'delete') run([{ op: 'delete', id: find(d, s.id).id! }])
      else throw new Error(`${JSON.stringify((s as any).op)} is not an op`)
    } catch (e) { const m = (e as Error).message; throw new Error(`Edit ${i + 1} (${s.op}): ${m}${hint(m)}. Nothing was changed.`) }
  })
  return { edits: out, made, doc: d }
}

/** The tree in as few words as say it all: one line each, with only what is set. */
export function outline(roots: Node[], depth = Infinity): string {
  const line = (n: Node, d: number): string => `${'  '.repeat(d)}${n.class} ${n.name ?? n.class} #${n.id}${n.locked ? ' (locked)' : ''}${Object.keys(n.props ?? {}).length ? ' ' + JSON.stringify(n.props) : ''}`
  const walk = (n: Node, d: number): string[] => [line(n, d), ...(d < depth ? (n.children ?? []).flatMap(c => walk(c, d + 1)) : n.children?.length ? [`${'  '.repeat(d + 1)}… ${n.children.length} in it`] : [])]
  return roots.flatMap(r => walk(r, 0)).join('\n')
}
