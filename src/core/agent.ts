// What an agent says, made into edits. It may name elements instead of using ids, and leaves out what Studio would get wrong.

import { componentize, detach, expand } from './components.ts'
import { apply, flowOf, fresh, index, newId, NO_MAX, reorder, shown, TOKEN_KINDS, type Doc, type Edit, type Place, type TokenKind } from './edits.ts'
import { CLASSES, get, isButton, isGui, isText, parseWhen, type Kind, type Layer, type Node, type Props, type Transition, type Value } from './model.ts'

export type Said =
  | { op: 'add'; in?: string; to?: 'components' | 'styles'; before?: string; node: Node }
  | { op: 'set'; id: string | string[]; props?: Record<string, Value | null>; when?: string; styles?: string[] | null; transition?: Transition | null; name?: string }
  | { op: 'move'; id: string; in?: string; before?: string }
  | { op: 'duplicate'; id: string; name?: string; newId?: string }
  | { op: 'delete'; id: string }
  | { op: 'component'; id: string; name: string }
  | { op: 'detach'; id: string }
  | { op: 'token'; name: string; kind?: TokenKind; value?: Value; rename?: string; remove?: boolean }
  | { op: 'query'; name: string; MinSize?: [number, number] | null; MaxSize?: [number, number] | null; rename?: string; remove?: boolean }

const HOW: Partial<Record<Kind, string>> = { UDim: '[scale, offset]', UDim2: '[xScale, xOffset, yScale, yOffset]', Vector2: '[x, y]', Color3: '"#rrggbb"', Rect: '[left, top, right, bottom]', Font: '{"family":"BuilderSans","weight":700}', ColorSequence: '[[0,"#rrggbb"],[1,"#rrggbb"]]', NumberSequence: '[[0,0],[1,1]]' }
export const howTo = (k: Kind) => HOW[k] ?? k

/** Everything by id, with what is in instances written out; screens first, then components and styles. */
function everything(doc: Doc): Map<string, Place>[] {
  const { screens, components = [], styles = [] } = doc, of = (list: Node[]) => index({ version: 1, screens: list })
  return [of(screens.map(s => expand(doc, s))), of(components.map(c => expand(doc, c))), of(styles)]
}
/** Several at once: a list, or a path with * in it, such as "Day*\/Icon". */
export function findAll(doc: Doc, refs: string | string[]): Node[] {
  const out = new Set<Node>()
  for (const ref of [refs].flat()) {
    if (!ref.includes('*')) { out.add(find(doc, ref)); continue }
    const all = new Map(everything(doc).flatMap(m => [...m])), parts = ref.split('/').map(p => new RegExp(`^${p.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`)), was = out.size
    for (const p of all.values()) { let at: typeof p | undefined = p, i = parts.length - 1; for (; i >= 0 && at && parts[i]!.test(at.node.name ?? at.node.class); i--) at = at.parent ? all.get(at.parent.id!) : undefined; if (i < 0) out.add(p.node) }
    if (out.size === was) throw new Error(`Nothing matches ${ref}`)
  }
  return [...out]
}
/** By id, by name if only one has it, or by path: "Shop/Window/Buy". */
export function find(doc: Doc, ref: string): Node {
  const maps = everything(doc); for (const m of maps) { const direct = m.get(ref); if (direct) return direct.node }
  // On a screen before in a component or a style of the same name.
  const all = maps.find(m => at(m).length) ?? maps[0]!, hits = at(all)
  if (hits.length === 1) return hits[0]!.node
  throw new Error(hits.length ? `${hits.length} elements are called ${ref}: use one of these ids: ${hits.slice(0, 8).map(h => `${h.node.id} (${full(all, h.node.id!).join('/')})`).join(', ')}` : `There is no element ${ref}. get_document lists them.`)
  function full(all: Map<string, Place>, id: string): string[] { const p = all.get(id)!; return [...(p.parent ? full(all, p.parent.id!) : []), p.node.name ?? p.node.class] }
  function at(all: Map<string, Place>) { const parts = ref.split('/'); return [...all.values()].filter(p => { if ((p.node.name ?? p.node.class) !== parts.at(-1)) return false; const f = full(all, p.node.id!); return parts.every((x, i) => f[f.length - parts.length + i] === x) }) }
}
/** The element itself and not a view of it, for what cannot be done inside an instance. */
function real(doc: Doc, n: Node): Place { const p = index(doc).get(n.id!); if (!p) throw new Error(`${n.name ?? n.class} is part of an instance: change its component, or detach the instance first`); return p }
const style = (doc: Doc, ref: string) => doc.styles?.find(s => s.id === ref || s.name === ref)?.id ?? (() => { throw new Error(`There is no style ${ref}. ${doc.styles?.length ? `These are: ${doc.styles.map(s => s.name).join(', ')}` : 'Add it first, with to: "styles"'}`) })()

/** "Enum.FillDirection.Vertical" and the like, as this has them. */
function plain(doc: Doc, n: Node): Node {
  if (n.component !== undefined) { const c = doc.components?.find(x => x.id === n.component || x.name === n.component); if (!c) throw new Error(`There is no component ${n.component}`); n = { ...n, class: c.class, component: c.id! } }
  if (typeof n.class !== 'string' || !Object.hasOwn(CLASSES, n.class)) throw new Error(`${n.class} is not supported. These are: ${Object.keys(CLASSES).join(', ')}`)
  const set = (p: Props) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, enumed(n.class, k, v)]))
  return { ...n, props: set(n.props ?? {}), ...(n.when ? { when: Object.fromEntries(Object.entries(n.when).map(([k, p]) => [k, set(p)])) } : {}), ...(n.styles ? { styles: n.styles.map(s => style(doc, s)) } : {}), ...(n.children ? { children: n.children.map(c => plain(doc, c)) } : {}) }
}
const enumed = (cls: string, k: string, v: Value) => CLASSES[cls]?.[k]?.startsWith('Enum.') && typeof v === 'string' ? v.split('.').at(-1)! : v
/** Studio's own start for these is never wanted: a border, tiny text in an old font, lists in order of name. */
function started(doc: Doc, n: Node, parent: Node | null, at: number): Node {
  const own: Props = n.props ?? {}, p: Props = { ...own }, order = isGui(n) && get(flowOf(parent) ?? n, 'SortOrder') === 'LayoutOrder'
  if (n.component !== undefined) { if (order) p.LayoutOrder ??= at; return { ...n, props: p } }
  if (n.class === 'ScreenGui') { p.ZIndexBehavior ??= 'Sibling'; p.ResetOnSpawn ??= false }
  if (isGui(n)) { p.BorderSizePixel ??= 0; if (order) p.LayoutOrder ??= at }
  if (isButton(n) && stated(n)) p.AutoButtonColor ??= false
  if (isText(n)) { p.FontFace ??= { family: 'BuilderSans', weight: 500 }; if (p.TextSize === undefined && !p.TextScaled) p.TextSize = 18; p.Text ??= ''; p.TextColor3 ??= '#ffffff' }
  if (n.class === 'UIListLayout' || n.class === 'UIGridLayout') p.SortOrder ??= 'LayoutOrder'
  // Not over what its styles say.
  for (const s of doc.styles ?? []) if (n.styles?.includes(s.id!)) for (const k of Object.keys(s.props ?? {})) if (!Object.hasOwn(own, k)) delete p[k]
  const out: Node = { ...n, props: p }; let i = 0
  // The layout has to have its start before its brothers ask about it.
  const kids = n.children?.map(c => c.class === 'UIListLayout' || c.class === 'UIGridLayout' ? started(doc, c, null, 0) : c)
  if (kids) { out.children = kids; out.children = kids.map(c => started(doc, c, out, isGui(c) ? ++i : 0)) }
  return out
}
/** Whether it says anything of its own for a state. Roblox's own darkening would then come on top of that. */
const stated = (l: Layer) => Object.keys(l.when ?? {}).some(k => parseWhen(k)?.state)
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
        if (!s.node) throw new Error('Give a node'); if (s.to && into) throw new Error('Give in or to, not both')
        const said = plain(d, s.node), n = s.to === 'styles' || into && index(d).get(into.id!)?.in === 'styles' ? { ...said, ...(isButton(said) && stated(said) ? { props: { AutoButtonColor: false, ...said.props } } : {}) } : started(d, said, s.to ? null : into, next(into)), before = s.before === undefined ? undefined : find(d, s.before)
        const ids = (c: Node) => { c.id ??= newId(); if (!/^[\w-]{1,40}$/.test(c.id)) throw new Error(`${JSON.stringify(c.id)} is not an id: use letters, digits, _ and -`); c.children?.forEach(ids) }; ids(n)
        run([{ op: 'add', node: n, parent: into?.id ?? null, ...(s.to ? { to: s.to } : {}), index: isGui(n) || !into ? undefined : 0 }])
        if (before) run(reorder(d, [n.id!], into && find(d, into.id!), before.id!))
        made.push({ id: n.id!, name: n.name ?? n.class })
      } else if (s.op === 'set') {
        for (const n of findAll(d, s.id)) run([{ op: 'set', id: n.id!, ...(s.when !== undefined ? { when: s.when } : {}), ...(s.styles !== undefined ? { styles: s.styles && s.styles.map(x => style(d, x)) } : {}), ...(s.transition !== undefined ? { transition: s.transition } : {}), ...(s.props ? { props: Object.fromEntries(Object.entries(s.props).map(([k, v]) => [k, v === null ? v : enumed(n.class, k, v)])) } : {}), ...(s.name !== undefined ? { name: s.name } : {}) }, ...(s.when && parseWhen(s.when)?.state && isButton(n) && n.props?.AutoButtonColor === undefined && !d.styles?.some(x => n.styles?.includes(x.id!) && x.props?.AutoButtonColor !== undefined) ? [{ op: 'set', id: n.id!, props: { AutoButtonColor: false } } as Edit] : [])])
      } else if (s.op === 'move') {
        const n = find(d, s.id), had = real(d, n).parent, into = s.in === undefined ? had : find(d, s.in)
        const before = s.before === undefined ? null : find(d, s.before).id!
        if (before && index(d).get(before)!.parent?.id !== into?.id) throw new Error(`${s.before} is not in ${into?.name ?? 'the file'}`)
        if (into?.id !== had?.id) run([{ op: 'move', id: n.id!, parent: into?.id ?? null }])
        if (isGui(n) || !into) run(reorder(d, [n.id!], into && find(d, into.id!), before))
      } else if (s.op === 'duplicate') {
        const { node: n, parent: p, in: top } = real(d, find(d, s.id)), c = fresh(n); c.id = s.newId ?? c.id; if (s.name) c.name = s.name
        const order = p ? shown(p) : d[top] ?? [], after = order[order.findIndex(x => x.id === n.id) + 1]
        run([{ op: 'add', node: c, parent: p?.id ?? null, ...(p ? {} : { to: top }) }]); if (isGui(n) || !p) run(reorder(d, [c.id!], p && find(d, p.id!), after?.id ?? null))
        made.push({ id: c.id!, name: c.name ?? c.class })
      } else if (s.op === 'delete') run([{ op: 'delete', id: find(d, s.id).id! }])
      else if (s.op === 'component') { const n = find(d, s.id), id = newId(); real(d, n); run(componentize(d, n.id!, s.name, id)); made.push({ id, name: s.name }) }
      else if (s.op === 'detach') run(detach(d, real(d, find(d, s.id)).node.id!))
      else if (s.op === 'token') run([{ op: 'token', name: s.name, to: s.remove ? null : { ...(s.kind ? { kind: s.kind } : {}), ...(s.value !== undefined ? { value: s.value } : {}), ...(s.rename ? { name: s.rename } : {}) } }])
      else if (s.op === 'query') run([{ op: 'query', name: s.name, to: s.remove ? null : { ...(s.MinSize !== undefined ? { MinSize: s.MinSize } : {}), ...(s.MaxSize !== undefined ? { MaxSize: s.MaxSize && [s.MaxSize[0] || NO_MAX, s.MaxSize[1] || NO_MAX] } : {}), ...(s.rename ? { name: s.rename } : {}) } }])
      else throw new Error(`${JSON.stringify((s as any).op)} is not an op`)
    } catch (e) { const m = (e as Error).message; throw new Error(`Edit ${i + 1} (${s.op}): ${m}${hint(m)}. Nothing was changed.`) }
  })
  return { edits: out, made, doc: d }
}

/** The tree in as few words as say it all: one line each, with only what is set. */
export function outline(roots: Node[], depth = Infinity, doc?: Doc): string {
  const styled = (l: Layer) => `${l.styles?.length ? ` styles ${l.styles.map(id => doc?.styles?.find(s => s.id === id)?.name ?? id).join(', ')}` : ''}${Object.keys(l.props ?? {}).length ? ' ' + JSON.stringify(l.props) : ''}${Object.entries(l.when ?? {}).map(([k, v]) => ` ${k} ${JSON.stringify(v)}`).join('')}${l.transition ? ` transition ${JSON.stringify(l.transition)}` : ''}`
  const line = (n: Node, d: number): string => { const c = n.component && doc?.components?.find(c => c.id === n.component); return `${'  '.repeat(d)}${n.class} ${n.name ?? n.class} #${n.id}${n.locked ? ' (locked)' : ''}${c ? ` (instance of ${c.name})` : ''}${styled(n)}${Object.entries(n.over ?? {}).map(([k, l]) => `\n${'  '.repeat(d + 1)}its #${n.id}/${k}:${styled(l)}`).join('')}` }
  const walk = (n: Node, d: number): string[] => [line(n, d), ...(d < depth ? (n.children ?? []).flatMap(c => walk(c, d + 1)) : n.children?.length ? [`${'  '.repeat(d + 1)}… ${n.children.length} in it`] : [])]
  return roots.flatMap(r => walk(r, 0)).join('\n')
}
/** A whole file: what is shared first, then the screens. */
export function describe(doc: Doc, depth?: number): string {
  const part = (title: string, body: string) => body ? `${title}\n${body}\n` : ''
  return part('Tokens', (doc.tokens ?? []).map(t => `  ${t.name}: ${t.kind} ${JSON.stringify(t.value)}`).join('\n')) + part('Queries', (doc.queries ?? []).map(q => `  @${q.name}${q.MinSize ? ` MinSize ${JSON.stringify(q.MinSize)}` : ''}${q.MaxSize ? ` MaxSize ${JSON.stringify(q.MaxSize)}` : ''}`).join('\n'))
    + part('Styles', outline(doc.styles ?? [], undefined, doc)) + part('Components', outline(doc.components ?? [], undefined, doc)) + (doc.styles || doc.components || doc.tokens || doc.queries ? 'Screens\n' : '') + (outline(doc.screens, depth, doc) || '(empty: add a ScreenGui)')
}
export { TOKEN_KINDS }
