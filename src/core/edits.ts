// Every change to a file, by hand or by an agent, is a list of these. One list is one undo step.

import { type Links, definition, detach, everywhere, holds, inner, inside, instances } from './components.ts'
import { check, glides, unsound, type Code, type CodeList, REFS, isEmitter, type Burst, relinked, type Interaction, type Motion, CLASSES, CORNERS, fixed, isButton, isGui, isModifier, isText, isToken, parseWhen, valid, whenKey, type Kind, type Layer, type Node, type Props, type Transition, type Value, type Vec2, ENUMS } from './model.ts'

export const TOKEN_KINDS = ['Color3', 'number', 'UDim', 'UDim2', 'Vector2', 'Font', 'string'] as const
export type TokenKind = typeof TOKEN_KINDS[number]
export interface Token { name: string; kind: TokenKind; value: Value }
/** Holds while the ScreenGui is at least MinSize and smaller than MaxSize, in both directions. 0 and 100000 say nothing. */
export interface Query { name: string; MinSize?: Vec2; MaxSize?: Vec2; /** Holds while the player uses this. */ PreferredInput?: string }
export const NO_MAX = 100000
/** Styles are nodes too: the class is what they are for, the children are modifiers it gets, and later ones win. */
export interface Doc { version: 1; screens: Node[]; components?: Node[]; styles?: Node[]; tokens?: Token[]; queries?: Query[]; /** Never in a file: only on the way out, for some of its screens. */ links?: Links }
export type Top = 'screens' | 'components' | 'styles'
export type Edit =
  | { op: 'add'; node: Node; parent: string | null; index?: number; /** With no parent: a screen, unless this says otherwise. */ to?: Top }
  | { op: 'set'; id: string; props?: Record<string, Value | null>; /** In this variant only. */ when?: string; name?: string; locked?: boolean; styles?: string[] | null; transition?: Transition | null; interaction?: Interaction | null; motion?: Motion | null; shortcut?: string | null; burst?: Burst | null; /** Only what changes: null takes a name away, or all of them. */ code?: CodeEdit | null }
  | { op: 'move'; id: string; parent: string | null; index?: number }
  | { op: 'delete'; id: string }
  /** Add one, change it, rename it (with to.name), or with null remove it: what used a token keeps its value, and a query takes its variants with it. */
  | { op: 'token'; name: string; to: { name?: string; kind?: TokenKind; value?: Value } | null }
  | { op: 'query'; name: string; to: { name?: string; MinSize?: Vec2 | null; MaxSize?: Vec2 | null; PreferredInput?: string | null } | null }

export interface CodeEdit { props?: Record<string, string | null>; event?: string | null; list?: CodeList | null }
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('')
/** The same tree, with what its elements act on put through `f`: also what instances in it say of their parts. */
export const relink = (n: Node, f: (id: string) => string): Node => ({ ...relinked(n, f), ...(n.over ? { over: Object.fromEntries(Object.entries(n.over).map(([k, l]) => [k, relinked(l, f)])) } : {}), ...(n.children ? { children: n.children.map(c => relink(c, f)) } : {}) })
/** An id, or the start of an "instance/child", by a map; as it is if that has nothing. */
export const mapped = (m: Map<string, string>) => (id: string) => { const [a, ...rest] = id.split('/'); return [m.get(a!) ?? a!, ...rest].join('/') }
/** A copy with ids of its own. What it does to something inside it, the copy does to its own. */
export function fresh(n: Node): Node { const ids = new Map<string, string>(), copy = (n: Node): Node => { const id = newId(); if (n.id) ids.set(n.id, id); return { ...structuredClone(n), id, ...(n.children ? { children: n.children.map(copy) } : {}) } }, c = copy(n); return relink(c, mapped(ids)) }
export const blank = (): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', name: 'Screen', id: newId(), props: { ResetOnSpawn: false, ZIndexBehavior: 'Sibling' } }] })

export interface Place { node: Node; parent: Node | null; index: number; in: Top }
export function index(doc: Doc): Map<string, Place> {
  const all = new Map<string, Place>()
  const walk = (list: Node[], parent: Node | null, top: Top) => list.forEach((node, i) => { if (all.has(node.id!)) throw new Error(`Two elements share the id ${node.id}`); all.set(node.id!, { node, parent, index: i, in: top }); walk(node.children ?? [], node, top) })
  walk(doc.screens, null, 'screens'); walk(doc.components ?? [], null, 'components'); walk(doc.styles ?? [], null, 'styles')
  return all
}

const ONE = new Set(['UICorner', 'UIPadding', 'UIScale', 'UIAspectRatioConstraint', 'UISizeConstraint', 'UITextSizeConstraint', 'UIFlexItem', 'UIGradient'])
/** Why this cannot go in there, if it cannot. */
export function refused(n: Node, parent: Node | null): string | null {
  if (!parent) return n.class === 'ScreenGui' ? null : `Only a ScreenGui can be at the top, not a ${n.class}`
  if (n.class === 'ScreenGui') return 'A ScreenGui can only be at the top'
  if (isModifier(parent) && !(['UIStroke', 'UIShadow'].includes(parent.class) && n.class === 'UIGradient')) return `Nothing goes in a ${parent.class}`
  if (parent.class === 'ScreenGui' && isModifier(n) && ['UICorner', 'UIStroke', 'UIShadow', 'UIGradient', 'UIFlexItem', 'UISizeConstraint', 'UIAspectRatioConstraint'].includes(n.class)) return `A ${n.class} does nothing in a ScreenGui`
  if (isEmitter(n) && !isGui(parent)) return `A ParticleEmitter2D has to be in an element, not in a ${parent.class}`
  if (n.class === 'UITextSizeConstraint' && !isText(parent)) return 'A UITextSizeConstraint is only for text'
  const others = (parent.children ?? []).filter(c => c !== n && c.id !== n.id)
  if (ONE.has(n.class) && others.some(c => c.class === n.class)) return `${parent.name ?? parent.class} already has a ${n.class}`
  if (/^UI(List|Grid)Layout$/.test(n.class) && others.some(c => /^UI(List|Grid)Layout$/.test(c.class))) return `${parent.name ?? parent.class} already has a layout`
  return null
}

/** The same for the top of the file, and for what only goes in some of it. */
function refusedAt(n: Node, parent: Node | null, top: Top): string | null {
  if (n.component) { if (top === 'styles') return 'A component cannot go in a style'; if (n.children?.length) return 'What is in an instance comes from its component' }
  if (parent?.component) return `${parent.name ?? 'This'} is an instance: change its component, or detach it first`
  if (parent) {
    if (top === 'styles') { if (!isModifier(n) || /Layout$|FlexItem$|^Particle/.test(n.class)) return `A style can have modifiers such as UICorner and UIStroke in it, not a ${n.class}`; if (parent.children?.some(c => c !== n && c.id !== n.id && c.class === n.class)) return `The style already has a ${n.class}` }
    return refused(n, parent)
  }
  if (top === 'screens') return refused(n, null)
  if (!isGui(n)) return top === 'styles' ? `A style is for an element, not a ${n.class}` : `A component is an element, not a ${n.class}`
  return top === 'components' && n.component ? 'A component cannot itself be an instance' : null
}

const TOKEN_FITS: Record<string, TokenKind> = { int: 'number', float: 'number' }
/** Whether a token can be the value of a property of this kind. */
export const fits = (kind: Kind, t: Token) => (TOKEN_FITS[kind] ?? kind) === t.kind && (kind !== 'int' || Number.isInteger(t.value))
const kindOf = (t: TokenKind): Kind => t === 'number' ? 'float' : t
const CALLED = /^[A-Za-z]\w*$/, STYLED = /^[A-Za-z][\w-]*$/
const layers = (n: Node): Layer[] => [n, ...Object.values(n.over ?? {})]
const sets = (l: Layer): Props[] => [...l.props ? [l.props] : [], ...Object.values(l.when ?? {})]

const HOLDS = ['Frame', 'ScrollingFrame', 'CanvasGroup']
/** Whether a player can use it in a way that code can be told of. */
const hears = (l: Layer, cls: string) => isButton({ class: cls }) || cls === 'TextBox' || l.interaction?.does === 'Slider'
/** What only makes sense with the rest of the file: names that have to lead somewhere. */
function sound(doc: Doc) {
  const no = (s: string): never => { throw new Error(s) }, once = (what: string, names: (string | undefined)[], like: RegExp) => { const had = new Set<string>(); for (const n of names) { if (typeof n !== 'string' || !like.test(n)) no(`${JSON.stringify(n)} is not a name a ${what} can have: use letters, digits and _, starting with a letter`); if (had.has(n!)) no(`There already is a ${what} called ${n}`); had.add(n!) } }
  once('token', (doc.tokens ?? []).map(t => t.name), CALLED); once('query', (doc.queries ?? []).map(q => q.name), CALLED); once('style', (doc.styles ?? []).map(s => s.name), STYLED); once('component', (doc.components ?? []).map(c => c.name), /./)
  for (const t of doc.tokens ?? []) if (!TOKEN_KINDS.includes(t.kind) || isToken(t.value) || !valid(kindOf(t.kind), t.value)) no(`Token ${t.name}: ${JSON.stringify(t.value)} is not a ${t.kind}`)
  for (const q of doc.queries ?? []) if (q.PreferredInput !== undefined && !Object.hasOwn(ENUMS.PreferredInput!, q.PreferredInput)) no(`Query ${q.name}: PreferredInput is ${Object.keys(ENUMS.PreferredInput!).join(', ')}`)
  for (const q of doc.queries ?? []) for (const k of ['MinSize', 'MaxSize'] as const) if (q[k] !== undefined && !valid('Vector2', q[k])) no(`Query ${q.name}: ${k} is [width, height]`)
  const tokens = new Map((doc.tokens ?? []).map(t => [t.name, t])), queries = new Set((doc.queries ?? []).map(q => q.name)), styles = new Map((doc.styles ?? []).map(s => [s.id!, s]))
  const ids = index(doc), what = (id: string) => ids.get(id)?.node ?? inner(doc, id)?.node
  const act = (l: Layer, cls: string, who: string, under?: Layer) => {
    if (l.shortcut && !isButton({ class: cls })) no(`${who}: a shortcut is for a TextButton or an ImageButton, not a ${cls}`)
    if (l.burst) { if (!isEmitter({ class: cls })) no(`${who}: a burst is for a ParticleEmitter2D, not a ${cls}`); const id = l.burst.button, n = id === undefined ? undefined : what(id); if (id !== undefined && (!n || ids.get(id)?.in === 'styles')) delete l.burst.button; else if (n && !isButton(n)) no(`${who}: ${n.name ?? n.class} is a ${n.class}: a burst goes off with a TextButton or an ImageButton`) }
    if (l.transition && isEmitter({ class: cls })) no(`${who}: a ParticleEmitter2D has no transitions, only what goes over the life of each particle`)
    // A name for what this no longer has goes with it.
    if (l.code) { const c = l.code; for (const k of Object.keys(c.props ?? {})) if (!Object.hasOwn(CLASSES[cls]!, k)) delete c.props![k]; if (c.props && !Object.keys(c.props).length) delete c.props; if (!hears(l, cls) && !(under && hears(under, cls))) delete c.event; if (!HOLDS.includes(cls)) delete c.list; if (!Object.keys(c).length) delete l.code }
    const a = l.interaction; if (!a) return
    if (a.does !== 'Slider' && !isButton({ class: cls })) no(`${who}: ${a.does} is for a TextButton or an ImageButton, not a ${cls}`)
    if (a.does === 'Slider' && !isGui({ class: cls })) no(`${who}: a ${cls} cannot be a slider`)
    for (const k of REFS) { const id = a[k]; if (id === undefined) continue; const n = what(id); if (!n || ids.get(id)?.in === 'styles') { delete a[k]; continue } if (isModifier(n) || n.class === 'ScreenGui' && (k !== 'target' || a.does === 'Tab')) no(`${who}: ${n.name ?? n.class} is a ${n.class}, which ${a.does} cannot use as its ${k}`); if (k === 'label' && !isText(n)) no(`${who}: ${n.name ?? n.class} has no text to show the value in`) }
    // What it was for is gone. An instance may leave it to its component.
    if (['Open', 'Close', 'OpenClose', 'Tab'].includes(a.does) && a.target === undefined) delete l.interaction
  }
  const layer = (l: Layer, cls: string, who: string, button: boolean) => {
    for (const p of sets(l)) for (const [k, v] of Object.entries(p)) if (isToken(v)) { const t = tokens.get(v.token) ?? no(`${who}.${k}: there is no token ${v.token}`), kind = CLASSES[cls]?.[k]; if (!kind || !fits(kind, t)) no(`${who}.${k} is a ${kind} and the token ${t.name} is a ${t.kind}${kind === 'int' && t.kind === 'number' ? ' that is not whole' : ''}`) }
    for (const w of Object.keys(l.when ?? {})) { const p = parseWhen(w)!; if (p.query && !queries.has(p.query)) no(`${who}: there is no query ${p.query}`); if (p.state && !button) no(`${who}: a ${cls} has no ${p.state}. Styles for TextButton and ImageButton do, and what is in a button follows its state`) }
    for (const id of l.styles ?? []) { const s = styles.get(id) ?? no(`${who}: there is no style ${id}`); if (s.class !== cls) no(`${who} is a ${cls} and the style ${s.name} is for a ${s.class}`) }
  }
  for (const s of doc.styles ?? []) for (const n of [s, ...inside(s)]) { if (n.transition?.when && !isButton(s)) no(`Style ${s.name}: a ${s.class} has no states`); if (n.styles || n.component) no(`${s.name}: a style cannot have styles`); if (n.interaction || n.motion || n.shortcut || n.code) no(`${s.name}: a style cannot do anything`); layer(n, n.class, `Style ${s.name}`, isButton(s)) }
  for (const c of doc.components ?? []) if (inside(c).some(x => holds(doc, x, c.id!))) no(`${c.name} would be inside itself`)
  for (const n of [...doc.screens, ...doc.components ?? []].flatMap(r => [r, ...inside(r)])) {
    const who = n.name ?? n.class; layer(n, n.class, who, true); act(n, n.class, who, definition(doc, n.component)); if (n.motion && !isGui(n)) no(`${who}: a ${n.class} cannot be animated`)
    if (n.component === undefined) { if (n.over) no(`${who} is not an instance`); continue }
    const d = definition(doc, n.component) ?? no(`${who}: there is no component ${n.component}`); if (d.class !== n.class) no(`${who} is a ${n.class} and ${d.name} is a ${d.class}`)
    // What was said of something that is gone from the component goes too.
    for (const [path, l] of Object.entries(n.over ?? {})) { const at = inner(doc, `${n.id}/${path}`); if (!at) delete n.over![path]; else { layer(l, at.node.class, `${who}/${at.node.name ?? at.node.class}`, true); act(l, at.node.class, `${who}/${at.node.name ?? at.node.class}`, at.node); if (!Object.keys(l).length) delete n.over![path] } }
    if (n.over && !Object.keys(n.over).length) delete n.over
  }
}
/** Checks what a layer is given, and writes it. Null takes it away again. */
function write(l: Layer, cls: string, props: Record<string, Value | null>, when?: string) {
  if (when !== undefined && !parseWhen(when)) throw new Error(`${JSON.stringify(when)} is not a variant. Use @Query, :Hover, :Press, :Selected, :NonInteractable, or both as @Query:Hover`)
  const to = when === undefined ? l.props ?? {} : l.when?.[when] ?? {}
  // As in the engine: CornerRadius is all four corners at once.
  if (props.CornerRadius) for (const k of CORNERS) if (!(k in props)) delete to[k]
  for (const [k, v] of Object.entries(props)) {
    const kind = CLASSES[cls]![k]
    if (!kind || !Object.hasOwn(CLASSES[cls]!, k)) throw new Error(`${cls} has no ${k}`)
    if (v === null) { delete to[k]; continue }
    if ((when !== undefined || isToken(v)) && fixed(cls, k)) throw new Error(`${cls}.${k} cannot ${when !== undefined ? 'change in a variant' : 'use a token'}`)
    if (!isToken(v) && !valid(kind, v)) throw new Error(`${k}: ${JSON.stringify(v)} is not a ${kind}`)
    to[k] = structuredClone(v)
  }
  if (when === undefined) { if (l.props || Object.keys(to).length) l.props = to }
  else if (Object.keys(to).length) (l.when ??= {})[when] = to
  else if (l.when) { delete l.when[when]; if (!Object.keys(l.when).length) delete l.when }
}
function dress(l: Layer, cls: string, e: { styles?: string[] | null; transition?: Transition | null; when?: string; interaction?: Interaction | null; motion?: Motion | null; shortcut?: string | null; burst?: Burst | null; code?: CodeEdit | null }) {
  if (e.transition !== undefined && e.when !== undefined && !e.when.startsWith(':')) throw new Error('A transition can be for a state, such as :Hover, and not for a query')
  const bad = unsound({ ...(e.interaction ? { interaction: e.interaction } : {}), ...(e.motion ? { motion: e.motion } : {}), ...(e.shortcut ? { shortcut: e.shortcut } : {}), ...(e.burst ? { burst: e.burst } : {}), ...(e.transition ? { transition: e.when === undefined ? e.transition : { when: { [e.when]: e.transition } } } : {}) }, 'interaction'); if (bad.length) throw new Error(bad[0])
  if (e.interaction === null) delete l.interaction; else if (e.interaction) l.interaction = { ...e.interaction }
  if (e.motion === null) delete l.motion; else if (e.motion) l.motion = { ...e.motion }
  if (e.burst === null) delete l.burst; else if (e.burst) l.burst = { ...e.burst }
  if (e.shortcut === null) delete l.shortcut; else if (e.shortcut) l.shortcut = e.shortcut
  if (e.code === null) delete l.code
  else if (e.code) {
    const c: Code = structuredClone(l.code ?? {}), { props, event, list, ...odd } = e.code; if (Object.keys(odd).length) throw new Error(`code has props, event and list, not ${Object.keys(odd)[0]}`)
    for (const [k, v] of Object.entries(props ?? {})) { if (!Object.hasOwn(CLASSES[cls]!, k)) throw new Error(`${cls} has no ${k}`); if (v === null) delete c.props?.[k]; else (c.props ??= {})[k] = v } if (c.props && !Object.keys(c.props).length) delete c.props
    if (event === null) delete c.event; else if (event !== undefined) c.event = event
    if (list === null) delete c.list; else if (list) { if (!HOLDS.includes(cls)) throw new Error(`A list is what a ${HOLDS.join(', a ')} holds, not a ${cls}`); c.list = { ...list } }
    const bad = unsound({ code: c }, 'code'); if (bad.length) throw new Error(bad[0]); if (Object.keys(c).length) l.code = c; else delete l.code
  }
  // An instance with an empty list has none, whatever its component has.
  if (e.styles === null) delete l.styles; else if (e.styles) l.styles = [...new Set(e.styles)]
  if (e.transition === undefined) return
  for (const t of [e.transition, ...Object.values(e.transition?.when ?? {})]) for (const k of Object.keys(t?.props ?? {})) if (!Object.hasOwn(CLASSES[cls]!, k)) throw new Error(`${cls} has no ${k}`)
  const to: Transition = e.when === undefined ? structuredClone(e.transition ?? {}) : { ...l.transition, when: { ...l.transition?.when } }
  if (e.when !== undefined) { if (e.transition) to.when![e.when] = structuredClone(e.transition); else delete to.when![e.when] }
  if (to.when) { for (const [k, t] of Object.entries(to.when)) if (!Object.keys(glides(t)).length) delete to.when[k]; if (!Object.keys(to.when).length) delete to.when }
  if (Object.keys(glides(to)).length || to.when) l.transition = to; else delete l.transition
}

/** The file after these edits. The one given is left as it was; if any edit is wrong, none is made. */
export function apply(doc: Doc, edits: Edit[]): Doc {
  let next = structuredClone(doc)
  for (const e of edits) {
    const all = index(next), at = (id: string) => { const p = all.get(id); if (!p) throw new Error(id?.includes?.('/') ? 'This is part of an instance: change its component, or detach it first' : `There is no element ${id}`); return p }
    const list = (parent: string | null, top: Top) => { if (parent === null) return next[top] ??= []; const p = at(parent).node; return p.children ??= [] }
    const put = (n: Node, parent: string | null, top: Top, i?: number) => {
      const p = parent === null ? null : at(parent), why = refusedAt(n, p?.node ?? null, p?.in ?? top); if (why) throw new Error(why)
      const l = list(parent, top); l.splice(Math.max(0, Math.min(i ?? l.length, l.length)), 0, n)
    }
    if (e.op === 'add') {
      const n = structuredClone(e.node), top = e.parent === null ? e.to ?? 'screens' : at(e.parent).in
      if (!['screens', 'components', 'styles'].includes(top)) throw new Error(`${JSON.stringify(e.to)} is not screens, components or styles`)
      const walk = (c: Node, parent?: Node) => { c.id ??= newId(); if (typeof c.id !== 'string' || c.id.includes('/') || all.has(c.id)) throw new Error(`The id ${c.id} is taken`); if (parent) { const why = refusedAt(c, parent, top); if (why) throw new Error(why) } c.children?.forEach(x => walk(x, c)) }
      const bad = check(n); if (bad.length) throw new Error(bad[0])
      walk(n); put(n, e.parent, top, e.index)
    } else if (e.op === 'set') {
      const part = e.id.includes('/') ? inner(next, e.id) : undefined
      if (part) {
        if (e.name !== undefined || e.locked !== undefined) throw new Error('What is in an instance has its name from the component')
        const l = (part.instance.over ??= {})[part.path] ??= {}
        if (e.props) write(l, part.node.class, e.props, e.when); dress(l, part.node.class, e)
        if (l.props && !Object.keys(l.props).length) delete l.props
        if (!Object.keys(l).length) delete part.instance.over[part.path]; if (!Object.keys(part.instance.over).length) delete part.instance.over
        continue
      }
      const n = at(e.id).node
      if (e.props) write(n, n.class, e.props, e.when); dress(n, n.class, e)
      if (e.name !== undefined) n.name = String(e.name).slice(0, 100) || n.class
      if (e.locked !== undefined) { if (e.locked) n.locked = true; else delete n.locked }
    } else if (e.op === 'move') {
      const { node, parent, index: i, in: top } = at(e.id)
      const within = (n: Node): boolean => n.id === e.parent || !!n.children?.some(within)
      if (within(node)) throw new Error('An element cannot go inside itself')
      list(parent?.id ?? null, top).splice(i, 1)
      put(node, e.parent, top, e.index)
    } else if (e.op === 'delete') {
      const p = at(e.id)
      if (p.in === 'components' && !p.parent) { for (let i; (i = instances(next, e.id).find(n => n.id !== e.id)); ) next = apply(next, detach(next, i.id!)); next.components!.splice(next.components!.findIndex(c => c.id === e.id), 1); continue }
      list(p.parent?.id ?? null, p.in).splice(p.index, 1)
      if (p.in === 'styles' && !p.parent) for (const n of everywhere(next)) for (const l of layers(n)) if (l.styles?.includes(e.id)) { l.styles = l.styles.filter(s => s !== e.id); if (!l.styles.length) delete l.styles }
    } else if (e.op === 'token') {
      const ts = next.tokens ??= [], t = ts.find(x => x.name === e.name), use = (f: (p: Props, k: string) => void) => { for (const n of everywhere(next)) for (const l of layers(n)) for (const p of sets(l)) for (const [k, v] of Object.entries(p)) if (isToken(v) && v.token === e.name) f(p, k) }
      if (e.to === null) { if (!t) throw new Error(`There is no token ${e.name}`); use((p, k) => { p[k] = structuredClone(t.value) }); ts.splice(ts.indexOf(t), 1) }
      else if (!t) { if (e.to.kind === undefined || e.to.value === undefined) throw new Error(`There is no token ${e.name}. To add it, give kind and value`); ts.push({ name: e.to.name ?? e.name, kind: e.to.kind, value: structuredClone(e.to.value) }) }
      else { if (e.to.kind) t.kind = e.to.kind; if (e.to.value !== undefined) t.value = structuredClone(e.to.value); if (e.to.name !== undefined && e.to.name !== t.name) { const to = e.to.name; use((p, k) => { p[k] = { token: to } }); t.name = to } }
    } else if (e.op === 'query') {
      const qs = next.queries ??= [], q = qs.find(x => x.name === e.name), rekey = (to: string | null) => { for (const n of everywhere(next)) for (const l of layers(n)) if (l.when) { l.when = Object.fromEntries(Object.entries(l.when).flatMap(([k, v]) => { const w = parseWhen(k)!; return w.query !== e.name ? [[k, v]] : to === null ? [] : [[whenKey({ ...w, query: to }), v]] })); if (!Object.keys(l.when).length) delete l.when } }
      if (e.to === null) { if (!q) throw new Error(`There is no query ${e.name}`); rekey(null); qs.splice(qs.indexOf(q), 1); continue }
      const at = q ?? { name: e.name }; if (!q) qs.push(at)
      for (const k of ['MinSize', 'MaxSize'] as const) { const v = e.to[k]; if (v === null) delete at[k]; else if (v !== undefined) at[k] = [...v] }
      if (e.to.PreferredInput === null) delete at.PreferredInput; else if (e.to.PreferredInput !== undefined) at.PreferredInput = e.to.PreferredInput
      if (e.to.name !== undefined && e.to.name !== at.name) { if (q) rekey(e.to.name); at.name = e.to.name }
    } else throw new Error(`${JSON.stringify((e as any).op)} is not an edit`)
  }
  for (const k of ['components', 'styles', 'tokens', 'queries'] as const) if (next[k] && !next[k]!.length) delete next[k]
  index(next); sound(next)
  return next
}

/** Checks a file read from disk, and gives an id to whatever has none. */
export function parse(raw: unknown): Doc {
  const d = raw as Doc
  if (!d || d.version !== 1 || !Array.isArray(d.screens)) throw new Error('This is not a Roblox UI file')
  for (const top of ['screens', 'components', 'styles'] as const) {
    const bad = (d[top] ?? []).flatMap(s => check(s)); if (bad.length) throw new Error(bad[0])
    const walk = (n: Node, parent: Node | null) => { const why = refusedAt(n, parent, top); if (why) throw new Error(why); n.id ??= newId(); n.children?.forEach(c => walk(c, n)) }
    d[top]?.forEach(s => walk(s, null))
  }
  index(d); sound(d)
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
  const all = index(doc), kids = parent ? shown(parent) : doc[ids[0] ? all.get(ids[0])?.in ?? 'screens' : 'screens'] ?? [], rest = kids.filter(c => !ids.includes(c.id!)), i = before ? rest.findIndex(c => c.id === before) : rest.length
  const order = [...rest.slice(0, i), ...ids.map(id => all.get(id)!.node), ...rest.slice(i)], other = (parent?.children ?? []).filter(c => !isGui(c) && !c.styled)
  // Modifiers stay first, so an element's place among its siblings can be counted.
  const out: Edit[] = order.map((c, n) => ({ op: 'move', id: c.id!, parent: parent?.id ?? null, index: other.length + n }))
  other.forEach((c, n) => out.unshift({ op: 'move', id: c.id!, parent: parent!.id!, index: other.length - 1 - n }))
  const flow = flowOf(parent)
  if (flow?.props?.SortOrder === 'LayoutOrder') order.forEach((c, n) => { if ((c.props?.LayoutOrder ?? 0) !== n + 1) out.push({ op: 'set', id: c.id!, props: { LayoutOrder: n + 1 } }) })
  return out
}
