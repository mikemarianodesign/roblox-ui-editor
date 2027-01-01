// Styles, variants, tokens and queries as Roblox has them: a StyleSheet, a StyleLink and StyleQueries in the ScreenGui, and
// tags on the elements. What a rule must win over is taken off the instance, as a property set there beats every rule.

import { carried, expand, type Path } from './components.ts'
import type { Doc, Query, Token } from './edits.ts'
import { chosenIn, changed, range, slid } from './live.ts'
import { settle, stylesOf } from './resolve.ts'
import { SCRIPT, scriptOf, SELECTED } from './script.ts'
import { CLASSES, CORNERS, DEFAULTS, ENUMS, fontUrl, glides, isButton, isToken, lent, parseWhen, STATES, type ColorSeq, type FontFace, type Kind, type Layer, type Node, type NumberSeq, type Props, type State, type Glides, type Timings, type Transition, type Value } from './model.ts'

export interface Rule { selector: string; cls: string; props: Props; transition?: Glides; priority: number; /** Where it comes from: the style, or the elements that share it, and which variant. */ ids: string[]; when?: string }
export interface Piece { /** The element it is, if it is one. */ id?: string; class: string; name: string; props: Props; tags: string[]; children: Piece[]; rule?: Rule; query?: Query; tokens?: Token[]; /** A StyleLink's sheet. */ sheet?: Piece; /** A LocalScript's code. */ source?: string }
const piece = (cls: string, name: string, more: Partial<Piece> = {}): Piece => ({ class: cls, name, props: {}, tags: [], children: [], ...more })

const plainly = (v: unknown): string => { const f = v as FontFace; return f && typeof f === 'object' && 'family' in f ? `${fontUrl(f.family)} ${f.weight ?? 400} ${!!f.italic}` : JSON.stringify(v) }
/** Studio takes a property set to its default as one that is not set, and lets a style have it. */
const isDefault = (cls: string, k: string, v: Value) => plainly(v) === plainly(DEFAULTS[cls]?.[k])
const covers = (l: Layer) => new Set([...Object.keys(l.props ?? {}), ...Object.values(l.when ?? {}).flatMap(p => Object.keys(p))])

export function compile(doc: Doc): Piece[] { doc = cornered(doc); return doc.screens.map(s => screen(doc, s)) }
/** CornerRadius sets all four corners in the engine, so beside a corner set by itself what comes out would hang on the order. Then each is written on its own. */
function cornered(doc: Doc): Doc {
  const said = JSON.stringify([doc.screens, doc.components, doc.styles]); if (!CORNERS.some(k => said.includes(`"${k}"`))) return doc
  const all = (p: Props): Props => { const { CornerRadius: r, ...rest } = p; return r === undefined ? p : { ...Object.fromEntries(CORNERS.map(k => [k, r])), ...rest } }
  const layer = <T extends Layer>(l: T): T => ({ ...l, ...(l.props ? { props: all(l.props) } : {}), ...(l.when ? { when: Object.fromEntries(Object.entries(l.when).map(([k, p]) => [k, all(p)])) } : {}) })
  const walk = (n: Node): Node => ({ ...layer(n), ...(n.over ? { over: Object.fromEntries(Object.entries(n.over).map(([k, l]) => [k, layer(l)])) } : {}), ...(n.children ? { children: n.children.map(walk) } : {}) })
  return { ...doc, screens: doc.screens.map(walk), ...(doc.components ? { components: doc.components.map(walk) } : {}), ...(doc.styles ? { styles: doc.styles.map(walk) } : {}) }
}
function screen(doc: Doc, root: Node): Piece {
  const used = carried(doc, [root]), rules: (Omit<Rule, 'priority'> & { level: number })[] = [], names = new Set([SELECTED, ...(used.styles ?? []).map(s => s.name!)]), tagged = new Map<string, { tag: string; ids: string[] }>(), queries = (used.queries ?? []).map(q => q.name)
  const states: readonly State[] = STATES, is = (s: State) => s === 'Selected' ? `.${SELECTED}` : `:${s}`
  /** What wins over what: queries, then states, then both, as in resolve. */
  const rank = (w: { query?: string; state?: State }) => w.query && w.state ? 2000 + queries.indexOf(w.query) * 10 + states.indexOf(w.state) : w.state ? 1000 + states.indexOf(w.state) : 1 + queries.indexOf(w.query!)
  const say = (l: Layer, cls: string, base: number, t: Transition | undefined, selector: (state?: State) => string | null, ids: string[], always = false) => {
    // A style's timing is for its modifiers too, which have other properties.
    const add = (to: string | null, props: Props, level: number, time: Timings | undefined, when?: string, always = false) => { const g = Object.fromEntries(Object.entries(glides(time)).filter(([k]) => k === '*' || Object.hasOwn(CLASSES[cls]!, k))), has = Object.keys(g).length > 0; if (to && (always || has || Object.keys(props).length)) rules.push({ selector: to, cls, props, level, ids, ...(when ? { when } : {}), ...(has ? { transition: g } : {}) }) }
    add(selector(), l.props ?? {}, base, t, undefined, always)
    for (const k of new Set([...Object.keys(l.when ?? {}), ...Object.keys(t?.when ?? {})])) { const w = parseWhen(k)!, to = selector(w.state); add(to && `${w.query ? `@${w.query} >> ` : ''}${to}`, l.when?.[k] ?? {}, base + rank(w), t?.when?.[k], k) }
  }
  for (const s of used.styles ?? []) {
    const at = (tail: string) => (state?: State) => `${s.class}.${s.name}${state ? is(state) : ''}${tail}`
    say(s, s.class, 0, s.transition, at(''), [s.id!])
    const mods = (n: Node, tail: string, time = s.transition) => { for (const c of n.children ?? []) { const t = `${tail}::${c.class}`, k = Object.keys(CLASSES[c.class]!)[0]!; say(Object.keys(c.props ?? {}).length ? c : { ...c, props: { [k]: DEFAULTS[c.class]![k]! } }, c.class, 0, c.transition ?? time, at(t), [c.id!], true); mods(c, t, c.transition ?? time) } }
    mods(s, '')
  }
  const chosen = JSON.stringify(doc.screens).includes('"interaction"') || JSON.stringify(doc.components ?? []).includes('"interaction"') ? chosenIn(doc.screens.map(s => settle(doc, expand(doc, s), []))) : new Set<string>()
  const walk = (n: Node, button: string | null): Piece => {
    const self = isButton(n), styles = stylesOf(doc, n, n.class), under = new Set(styles.flatMap(s => [...covers(s)])), changes = new Set(Object.values(n.when ?? {}).flatMap(p => Object.keys(p)))
    if (self) button = n.class
    const props: Props = {}, base: Props = {}
    for (const [k, v] of Object.entries(n.props ?? {})) (isToken(v) || changes.has(k) || under.has(k) && isDefault(n.class, k, v) ? base : props)[k] = v
    const out = piece(n.class, n.name ?? n.class, { ...(n.id ? { id: n.id } : {}), props, tags: styles.map(s => s.name!) })
    if (Object.keys(base).length || changes.size || n.transition && under.size) {
      const mine: Layer = { props: base, ...(n.when ? { when: n.when } : {}) }, stem = (n.name ?? n.class).replace(/[^\w-]+/g, '').replace(/^[^A-Za-z]+/, '').replace(/(?<=[A-Za-z])[-_]?\d+$/, '') || n.class, key = JSON.stringify([stem, n.class, self ? '' : button, mine, n.transition])
      const had = tagged.get(key); let tag = had?.tag; had?.ids.push(n.id!)
      if (!tag) {
        tag = stem; for (let i = 2; names.has(tag); i++) tag = `${stem}-${i}`
        names.add(tag); const t = tag, ids = [n.id!]; tagged.set(key, { tag, ids })
        say(mine, n.class, 10000, n.transition, s => !s ? `.${t}` : self ? `.${t}${is(s)}` : button ? `${button}${is(s)} >> .${t}` : null, ids)
      }
      out.tags.push(tag)
    }
    if (chosen.has(n.id!)) out.tags.push(SELECTED)
    out.children = (n.children ?? []).map(c => walk(lent(n, c), button)); return out
  }
  const tree = started(doc, expand(doc, root)), out = walk(tree, null), code = () => { const at = paths(out), source = scriptOf(doc, tree, id => at.get(id)); if (source) out.children.push(piece('LocalScript', SCRIPT, { source })); return out }
  if (!rules.length) return code()
  const tokens = [...used.tokens ?? []]
  // Text such as "$100" would be taken for a token, so it becomes one.
  const literal = (v: Value): Value => { if (typeof v !== 'string' || !/^\$\w+$/.test(v)) return v; let t = tokens.find(t => t.kind === 'string' && t.value === v); if (!t) { let i = 1; while (tokens.some(t => t.name === `Text${i}`)) i++; tokens.push(t = { name: `Text${i}`, kind: 'string', value: v }) } return { token: t.name } }
  const sheet = piece('StyleSheet', 'Styles', { children: rules.map((r, i) => ({ r, i })).sort((a, b) => a.r.level - b.r.level || a.i - b.i).map(({ r: { level: _, ...r } }, i) => piece('StyleRule', r.selector, { rule: { ...r, props: Object.fromEntries(Object.entries(r.props).map(([k, v]) => [k, literal(v)])), priority: i + 1 } })) })
  sheet.tokens = tokens
  out.children.unshift(sheet, piece('StyleLink', 'StyleLink', { sheet }), ...(used.queries ?? []).map(q => piece('StyleQuery', q.name, { query: q }))); return code()
}
/** The way to each element from its screen, as the script walks it. */
export function paths(root: Piece): Map<string, Path> {
  const out = new Map<string, Path>(), go = (p: Piece, path: Path) => { if (p.id) out.set(p.id, path); const seen = new Map<string, number>(); for (const c of p.children) { const n = (seen.get(c.name) ?? 0) + 1; seen.set(c.name, n); go(c, [...path, n > 1 ? [c.name, n] : c.name]) } }
  go(root, []); return out
}
/** Sliders where their value has them, so that it looks right in Studio too, where no script runs. */
export function started(doc: Doc, root: Node): Node {
  const now = new Map<string, Node>(), all = (n: Node, to: Map<string, Node>) => { to.set(n.id!, n); n.children?.forEach(c => all(c, to)) }; if (!JSON.stringify(root).includes('"Slider"')) return root; all(settle(doc, root, []), now)
  const put = new Map<string, Props>(); for (const n of now.values()) if (n.interaction?.does === 'Slider') for (const [id, p] of slid(n.interaction, range(n.interaction).value, id => now.get(id) && { Size: now.get(id)!.props?.Size ?? [0, 0, 0, 0], Position: now.get(id)!.props?.Position ?? [0, 0, 0, 0] })) put.set(id, { ...put.get(id), ...p })
  // Its other sizes, for some screens, are only for the height.
  const varied = (n: Node): Node => { const p = put.get(n.id!), kids = n.children?.map(varied); return { ...n, ...(p && n.when ? { when: Object.fromEntries(Object.entries(n.when).map(([k, w]) => [k, Object.fromEntries(Object.entries(w).map(([x, v]) => [x, (x === 'Size' || x === 'Position') && p[x] && Array.isArray(v) ? [(p[x] as number[])[0], 0, v[2], v[3]] : v])) as Props])) } : {}), ...(kids ? { children: kids } : {}) } }
  return varied(changed([root], put)[0]!)
}

// MARK: the packed form that Roblox files keep these in, read from what Studio writes

class Bytes {
  private out: number[] = []
  private view = new DataView(new ArrayBuffer(8))
  private from(n: number) { for (let i = 0; i < n; i++) this.out.push(this.view.getUint8(i)); return this }
  u8(...v: number[]) { this.out.push(...v); return this }
  u16(v: number) { this.view.setUint16(0, v, true); return this.from(2) }
  u32(v: number) { this.view.setUint32(0, v, true); return this.from(4) }
  i32(v: number) { this.view.setInt32(0, v, true); return this.from(4) }
  f32(...a: number[]) { for (const v of a) { this.view.setFloat32(0, v, true); this.from(4) } return this }
  f64(v: number) { this.view.setFloat64(0, v, true); return this.from(8) }
  text(s: string) { const b = new TextEncoder().encode(s); this.u32(b.length); for (const x of b) this.out.push(x); return this }
  base64() { return btoa(this.out.map(b => String.fromCharCode(b)).join('')) }
}
export const base64 = (s: string) => { const b = new TextEncoder().encode(s); return btoa(Array.from(b, x => String.fromCharCode(x)).join('')) }
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
function value(o: Bytes, kind: Kind | 'number' | 'token', v: Value) {
  const a = v as number[]
  if (kind.startsWith('Enum.')) return o.u8(0x15).text(kind.slice(5)).u32(ENUMS[kind.slice(5)]![v as string]!)
  switch (kind) {
    case 'token': return o.u8(0x02).text(`$${(v as { token: string }).token}`)
    case 'string': case 'Content': return o.u8(0x02).text(v as string)
    case 'bool': return o.u8(0x03, v ? 1 : 0)
    case 'int': case 'float': case 'number': return o.u8(0x06).f64(v as number)
    case 'UDim': return o.u8(0x09).f32(a[0]!).i32(Math.round(a[1]!))
    case 'UDim2': return o.u8(0x0A).f32(a[0]!).i32(Math.round(a[1]!)).f32(a[2]!).i32(Math.round(a[3]!))
    case 'Color3': return o.u8(0x0F).f32(...rgb(v as string))
    case 'Vector2': return o.u8(0x10).f32(...a)
    case 'Rect': return o.u8(0x1C).f32(...a)
    case 'NumberSequence': { const s = v as NumberSeq; o.u8(0x17).u32(s.length); for (const [t, x] of s) o.f32(0, t, x); return o }
    case 'ColorSequence': { const s = v as ColorSeq; o.u8(0x19).u32(s.length); for (const [t, c] of s) o.f32(0, t, ...rgb(c)); return o }
    case 'Font': { const f = v as FontFace; return o.u8(0x21).u16(f.weight ?? 400).u8(f.italic ? 1 : 0).text(fontUrl(f.family)).text('') }
    default: throw new Error(`${kind} cannot go in a style`)
  }
}
/** Sorted by name, as Studio has them. */
export function packed(entries: [string, Kind | 'number' | 'token', Value][]): string { const o = new Bytes().u32(entries.length); for (const [k, kind, v] of [...entries].sort((a, b) => a[0] < b[0] ? -1 : 1)) value(o.text(k), kind, v); return o.base64() }
export function packedTransition(g: Glides): string { const all = Object.entries(g).sort((a, b) => a[0] < b[0] ? -1 : 1), o = new Bytes().u8(2, 0).u32(all.length); for (const [k, t] of all) o.text(k).u8(0x24).f32(t.time, t.delay ?? 0).i32(0).u32(ENUMS.EasingStyle![t.style ?? 'Quad']!).u32(ENUMS.EasingDirection![t.direction ?? 'Out']!).u8(0); return o.base64() }
export const kinds = (r: Rule): [string, Kind | 'token', Value][] => Object.entries(r.props).map(([k, v]) => [k, isToken(v) ? 'token' : CLASSES[r.cls]![k]!, v])
export const conditions = (q: Query): [string, Kind, Value][] => [...(['MinSize', 'MaxSize'] as const).flatMap(k => q[k] ? [[k, 'Vector2', q[k]!] as [string, Kind, Value]] : []), ...(q.PreferredInput ? [['PreferredInput', 'Enum.PreferredInput', q.PreferredInput] as [string, Kind, Value]] : [])]
