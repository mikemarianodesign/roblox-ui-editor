// What a file comes to on one screen: instances written out, styles, variants and tokens put in. The result is plain
// elements, so layout, drawing and the check know nothing of styles. The order is the one the export's rules have.

import { expand } from './components.ts'
import type { Doc, Query, Token } from './edits.ts'
import { screenArea, type Insets } from './layout.ts'
import { CORNERS, get, isButton, isToken, parseWhen, whenKey, type Layer, type Node, type Props, type State, type Value } from './model.ts'

export interface View { w: number; h: number; insets: Insets }
/** A state to show, on these buttons, or on all of them. */
export interface Look { state: State; on: Set<string> | null }

export const matches = (q: Query, w: number, h: number) => (!q.MinSize || w >= q.MinSize[0] && h >= q.MinSize[1]) && (!q.MaxSize || w < q.MaxSize[0] && h < q.MaxSize[1])
/** The queries that hold in a ScreenGui of this kind. */
export const matching = (doc: Doc, v: View, insets = 'CoreUISafeInsets') => { const a = screenArea(insets, v.w, v.h, v.insets); return (doc.queries ?? []).filter(q => matches(q, a.w, a.h)).map(q => q.name) }
/** Queries first, in the file's order, then the state, then both together. */
export function variants(doc: Doc, on: Iterable<string>, state?: State): string[] {
  const has = new Set(on), qs = (doc.queries ?? []).map(q => q.name).filter(n => has.has(n))
  return [...qs.map(q => whenKey({ query: q })), ...(state ? [whenKey({ state }), ...qs.map(q => whenKey({ query: q, state }))] : [])]
}
/** The styles of an element that count, in the order of the sheet. */
export const stylesOf = (doc: Doc, l: Layer, cls: string) => l.styles?.length ? (doc.styles ?? []).filter(s => s.class === cls && l.styles!.includes(s.id!)) : []

/** One layer over another. CornerRadius is all four corners, so it takes away what was said of one before. */
const lay = (to: Props, p?: Props) => { if (p?.CornerRadius !== undefined) for (const k of CORNERS) delete to[k]; Object.assign(to, p) }
function blend(under: Layer[], own: Layer | undefined, keys: string[], tokens: Map<string, Token>): Props {
  const out: Props = {}
  for (const s of under) lay(out, s.props)
  for (const k of keys) for (const s of under) lay(out, s.when?.[k])
  if (own) { lay(out, own.props); for (const k of keys) lay(out, own.when?.[k]) }
  for (const [k, v] of Object.entries(out)) if (isToken(v)) { const t = tokens.get(v.token); if (t) out[k] = t.value; else delete out[k] }
  return out
}
/** The modifiers that styles give, less those the element has of its own. */
function given(under: Node[], own: Node[], keys: string[], tokens: Map<string, Token>, id: string): Node[] {
  const classes = [...new Set(under.flatMap(s => s.children ?? []).map(c => c.class))].filter(c => !own.some(o => o.class === c))
  return classes.map(cls => { const from = under.flatMap(s => (s.children ?? []).filter(c => c.class === cls)), at = `${id}~${cls}`, kids = given(from, [], keys, tokens, at); return { class: cls, id: at, styled: true, props: blend(from, undefined, keys, tokens), ...(kids.length ? { children: kids } : {}) } })
}

/** One tree, written out already, with these queries holding. */
export function settle(doc: Doc, root: Node, queries: string[], look?: Look): Node {
  const tokens = new Map((doc.tokens ?? []).map(t => [t.name, t])), keys = new Map<State | undefined, string[]>()
  const of = (s?: State) => { let k = keys.get(s); if (!k) keys.set(s, k = variants(doc, queries, s)); return k }
  const walk = (n: Node, state: State | undefined, dead: boolean): Node => {
    dead ||= get(n, 'Interactable') === false
    if (isButton(n)) state = dead ? 'NonInteractable' : look && (!look.on || look.on.has(n.id!)) ? look.state : undefined
    const k = of(state), under = stylesOf(doc, n, n.class), kids = n.children ?? [], { when: _, props: __, children: ___, ...rest } = n
    const all = [...given(under, kids, k, tokens, n.id!), ...kids.map(c => walk(c, state, dead))]
    return { ...rest, props: blend(under, n, k, tokens), ...(all.length ? { children: all } : {}) }
  }
  return walk(root, undefined, false)
}
/** The screens as they are on this device. */
export const resolve = (doc: Doc, v: View, look?: Look): Node[] => doc.screens.map(s => settle(doc, expand(doc, s), matching(doc, v, get<string>(s, 'ScreenInsets')), look))
/** A component's definition on a screen of its own, to look at and to edit. */
export const STAGE = '~stage'
export const staged = (doc: Doc, component: string): Doc => { const c = doc.components?.find(x => x.id === component); if (!c) throw new Error('There is no such component'); return { ...doc, screens: [{ class: 'ScreenGui', id: STAGE, name: c.name, props: { ZIndexBehavior: 'Sibling' }, children: [c] }] } }
/** A style by itself, for a panel: what it sets, in this variant. */
export function settledStyle(doc: Doc, s: Node, keys: string[]): Node {
  const tokens = new Map((doc.tokens ?? []).map(t => [t.name, t])), walk = (n: Node): Node => ({ ...n, props: blend([], n, keys, tokens), ...(n.children ? { children: n.children.map(walk) } : {}) })
  return walk(s)
}
export const tokenValue = (doc: Doc, v: Value): Value => isToken(v) ? doc.tokens?.find(t => t.name === v.token)?.value ?? v : v
