// What a file comes to on one screen: instances written out, styles, variants and tokens put in. The result is plain
// elements, so layout, drawing and the check know nothing of styles. The order is the one the export's rules have.

import { expand } from './components.ts'
import type { Doc, Query, Token } from './edits.ts'
import type { Input } from './input.ts'
import { screenArea, type Insets } from './layout.ts'
import { arranged, chosenIn, type Live } from './live.ts'
import { CORNERS, get, glides, isButton, isToken, lent, parseWhen, STATES, whenKey, type Glides, type Layer, type Node, type Props, type State, type Value } from './model.ts'

/** `input` is what the player holds: a mouse, if it is not said. */
export interface View { w: number; h: number; insets: Insets; input?: Input }
/** A state to show, on these buttons, or on all of them. */
export interface Look { state: State; on: Set<string> | null }

export const matches = (q: Query, w: number, h: number, input: Input = 'KeyboardAndMouse') => (!q.PreferredInput || q.PreferredInput === input) && (!q.MinSize || w >= q.MinSize[0] && h >= q.MinSize[1]) && (!q.MaxSize || w < q.MaxSize[0] && h < q.MaxSize[1])
/** The queries that hold in a ScreenGui of this kind. */
export const matching = (doc: Doc, v: View, insets = 'CoreUISafeInsets') => { const a = screenArea(insets, v.w, v.h, v.insets); return (doc.queries ?? []).filter(q => matches(q, a.w, a.h, v.input)).map(q => q.name) }
/** Queries first, in the file's order, then the states, then both together. */
export function variants(doc: Doc, on: Iterable<string>, states: State[] = []): string[] {
  states = STATES.filter(s => states.includes(s))
  const has = new Set(on), qs = (doc.queries ?? []).map(q => q.name).filter(n => has.has(n))
  return [...qs.map(q => whenKey({ query: q })), ...states.map(state => whenKey({ state })), ...qs.flatMap(query => states.map(state => whenKey({ query, state })))]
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
/** How long each property takes to get to how it is now, in the same order as the properties. */
function glide(under: Layer[], own: Layer | undefined, keys: string[]): Glides | undefined {
  const out: Glides = {}; for (const layers of [under, own ? [own] : []]) { for (const s of layers) Object.assign(out, glides(s.transition)); for (const k of keys) for (const s of layers) Object.assign(out, glides(s.transition?.when?.[k])) }
  return Object.keys(out).length ? out : undefined
}
/** Whether a UIScale gets smaller on :Press, for the check: the variants themselves are gone after this. */
const shrinks = (cls: string, layers: Layer[], props: Props) => cls === 'UIScale' && layers.some(l => Object.entries(l.when ?? {}).some(([k, p]) => parseWhen(k)?.state === 'Press' && Number(p.Scale) < Math.min(1, Number(props.Scale ?? 1)))) ? { shrinks: true } : {}
/** The modifiers that styles give, less those the element has of its own. */
function given(under: Node[], own: Node[], keys: string[], tokens: Map<string, Token>, id: string): Node[] {
  const classes = [...new Set(under.flatMap(s => s.children ?? []).map(c => c.class))].filter(c => !own.some(o => o.class === c))
  return classes.map(cls => { const from = under.flatMap(s => (s.children ?? []).filter(c => c.class === cls).map(c => ({ ...c, transition: c.transition ?? s.transition }))), at = `${id}~${cls}`, kids = given(from, [], keys, tokens, at), g = glide(from, undefined, keys); const props = blend(from, undefined, keys, tokens); return { class: cls, id: at, styled: true, ...(g ? { glides: g } : {}), ...shrinks(cls, from, props), props, ...(kids.length ? { children: kids } : {}) } })
}

/** One tree, written out already, with these queries holding. */
export function settle(doc: Doc, root: Node, queries: string[], look?: Look, chosen?: Set<string>): Node {
  const tokens = new Map((doc.tokens ?? []).map(t => [t.name, t])), keys = new Map<string, string[]>()
  const of = (s: State[]) => { const n = s.join(); let k = keys.get(n); if (!k) keys.set(n, k = variants(doc, queries, s)); return k }
  const walk = (n: Node, states: State[], dead: boolean): Node => {
    dead ||= get(n, 'Interactable') === false
    if (isButton(n)) states = [...(dead ? ['NonInteractable' as const] : look && (!look.on || look.on.has(n.id!)) ? [look.state] : []), ...(chosen?.has(n.id!) ? ['Selected' as const] : [])]
    const k = of(states), under = stylesOf(doc, n, n.class), kids = n.children ?? [], { when: _, props: __, children: ___, transition: ____, ...rest } = n
    const all = [...given(under, kids, k, tokens, n.id!), ...kids.map(c => walk(lent(n, c), states, dead))], g = glide(under, n, k), props = blend(under, n, k, tokens)
    return { ...rest, ...(g ? { glides: g } : {}), ...shrinks(n.class, [...under, n], props), props, ...(all.length ? { children: all } : {}) }
  }
  return walk(root, [], false)
}
/** The screens as they are on this device. */
export function resolve(doc: Doc, v: View, look?: Look, live?: Live): Node[] {
  const trees = doc.screens.map(s => ({ t: expand(doc, s), q: matching(doc, v, get<string>(s, 'ScreenInsets')) })), put = (chosen?: Set<string>) => arranged(trees.map(({ t, q }) => settle(doc, t, q, look, chosen)), live)
  // Which button is selected depends on what shows, so that is found out first.
  const first = put(), chosen = chosenIn(first, live); return chosen.size ? put(chosen) : first
}
/** A component's definition on a screen of its own, to look at and to edit. */
export const STAGE = '~stage'
export const staged = (doc: Doc, component: string): Doc => { const c = doc.components?.find(x => x.id === component); if (!c) throw new Error('There is no such component'); return { ...doc, screens: [{ class: 'ScreenGui', id: STAGE, name: c.name, props: { ZIndexBehavior: 'Sibling' }, children: [c] }] } }
/** A style by itself, for a panel: what it sets, in this variant. */
export function settledStyle(doc: Doc, s: Node, keys: string[]): Node {
  const tokens = new Map((doc.tokens ?? []).map(t => [t.name, t])), walk = (n: Node): Node => ({ ...n, props: blend([], n, keys, tokens), ...(n.children ? { children: n.children.map(walk) } : {}) })
  return walk(s)
}
export const tokenValue = (doc: Doc, v: Value): Value => isToken(v) ? doc.tokens?.find(t => t.name === v.token)?.value ?? v : v
