// What an agent says, made into edits. It may name elements instead of using ids, and leaves out what Studio would get wrong.

import { bring, carried, componentize, detach, expand, type Pack } from './components.ts'
import { apply, fits, flowOf, fresh, index, newId, NO_MAX, reorder, shown, TOKEN_KINDS, type CodeEdit, type Doc, type Edit, type Place, type Token, type TokenKind } from './edits.ts'
import { nameEvent, nameProp, spoken, tells } from './code.ts'
import { collapse, hint as shortcut } from './patterns.ts'
import { familyOf, fontName } from './fonts.ts'
import { parts as guess } from './suggest.ts'
import { effect, effectsIn, fitting, layered } from './effects.ts'
import { emitter, preset, PRESETS } from './particles.ts'
import { REFS, type Burst, type Interaction, type Motion, CLASSES, fixed, get, isButton, isGui, isText, parseWhen, type Kind, type Layer, type Node, type Props, type Timings, type Transition, type Value } from './model.ts'

/** An instance can say at once what is different about its parts: {"Label":{"Text":"Sound"}}. Null leaves a property to its style or to Roblox. */
export type Said1 = Omit<Node, 'children'> & { parts?: Record<string, Record<string, Value | null>>; children?: Said1[] }
/** What it does. Elements are named as anywhere here, from the element outward, and null is for none. */
export type Said2 = { [K in keyof Interaction]: Interaction[K] | null }
export type Said =
  | { op: 'add'; in?: string; to?: 'components' | 'styles'; before?: string; node: Said1 }
  | { op: 'set'; id: string | string[]; props?: Record<string, Value | null>; when?: string; styles?: string[] | null; transition?: Transition | null; interaction?: Said2 | null; motion?: Motion | null; shortcut?: string | null; burst?: Burst | null; name?: string; code?: CodeEdit | null }
  /** An emitter with a preset's settings and picture. */
  | { op: 'particles'; in: string; preset: string; on?: 'Press' | 'Open' | 'Always'; count?: number; button?: string; props?: Record<string, Value | null>; name?: string; scale?: number; color?: string; delay?: number }
  /** A gamepad button for this one, with its picture on it. */
  | { op: 'hint'; id: string; key: string }
  /** A group of buttons that becomes one menu button where there is no room. */
  | { op: 'collapse'; id: string; name?: string; query?: string }
  | { op: 'move'; id: string; in?: string; before?: string }
  | { op: 'duplicate'; id: string; name?: string; newId?: string }
  | { op: 'delete'; id: string }
  /** From another file, with what it uses. */
  | { op: 'copy'; from: string; id: string | string[]; in?: string; before?: string; name?: string }
  /** Another file's tokens, queries, styles and components. With replace, tokens in both take its values. */
  | { op: 'theme'; from: string; replace?: boolean }
  | { op: 'convert'; id: string; to: string }
  | { op: 'component'; id: string; name: string }
  | { op: 'detach'; id: string }
  | { op: 'token'; name: string; kind?: TokenKind; value?: Value; rename?: string; remove?: boolean; /** Whatever has this value now takes the token. */ link?: boolean }
  | { op: 'query'; name: string; MinSize?: [number, number] | null; MaxSize?: [number, number] | null; PreferredInput?: string | null; rename?: string; remove?: boolean }

const HOW: Partial<Record<Kind, string>> = { UDim: '[scale, offset]', UDim2: '[xScale, xOffset, yScale, yOffset]', Vector2: '[x, y]', Color3: '"#rrggbb"', Rect: '[left, top, right, bottom]', Font: '{"family":"BuilderSans","weight":700}', ColorSequence: '[[0,"#rrggbb"],[1,"#rrggbb"]]', NumberSequence: '[[0,0],[1,1]]', NumberRange: '[min, max]' }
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
    for (const p of all.values()) { let at: typeof p | undefined = p, i = parts.length - 1; for (; i >= 0 && at && (parts[i]!.test(at.node.name ?? at.node.class) || i === 0 && at.node.id === ref.split('/')[0]); i--) at = at.parent ? all.get(at.parent.id!) : undefined; if (i < 0) out.add(p.node) }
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
  // A level or two left out is fine, while only one fits.
  const loose = (m: Map<string, Place>) => { const parts = ref.split('/'); return parts.length < 2 ? [] : [...m.values()].filter(p => { if ((p.node.name ?? p.node.class) !== parts.at(-1)) return false; let i = parts.length - 2; for (let q = p.parent && m.get(p.parent.id!); q && i >= 0; q = q.parent && m.get(q.parent.id!)) if ((q.node.name ?? q.node.class) === parts[i] || i === 0 && q.node.id === parts[0]) i--; return i < 0 }) }
  if (!hits.length) for (const m of maps) { const near = loose(m); if (near.length === 1) return near[0]!.node; if (near.length) { hits.push(...near); break } }
  const last = ref.split('/').at(-1)!, alike = hits.length ? [] : maps.flatMap(m => [...m.values()].filter(p => (p.node.name ?? p.node.class) === last).map(p => full(m, p.node.id!).join('/')))
  if (alike.length) throw new Error(`There is no element ${ref}. There is ${alike.slice(0, 6).join(', ')}`)
  throw new Error(hits.length ? `${hits.length} elements are called ${ref}: use one of these ids: ${hits.slice(0, 8).map(h => `${h.node.id} (${full(maps.find(m => m.get(h.node.id!) === h)!, h.node.id!).join('/')})`).join(', ')}` : `There is no element ${ref}. get_document lists them.`)
  function full(all: Map<string, Place>, id: string): string[] { const p = all.get(id)!; return [...(p.parent ? full(all, p.parent.id!) : []), p.node.name ?? p.node.class] }
  function at(all: Map<string, Place>) { const parts = ref.split('/'), top = parts.length > 1 ? all.get(parts[0]!) : undefined; if (top) return [...all.values()].filter(p => { let q: Place | undefined = p; for (let i = parts.length - 1; i > 0; i--) { if (!q || (q.node.name ?? q.node.class) !== parts[i]) return false; q = q.parent ? all.get(q.parent.id!) : undefined } return q === top }); return [...all.values()].filter(p => { if ((p.node.name ?? p.node.class) !== parts.at(-1)) return false; const f = full(all, p.node.id!); return parts.every((x, i) => f[f.length - parts.length + i] === x) }) }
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
/** Fonts are said by name. */
const fonted = (v: Value): Value => { const f = v as { family?: unknown } | null; return f && typeof f === 'object' && !Array.isArray(f) && typeof f.family === 'string' ? { ...f, family: familyOf(f.family) } as Value : v }
const asSaid = (_: string, v: unknown) => v && typeof v === 'object' && typeof (v as any).family === 'string' ? { ...v, family: fontName((v as any).family) } : v
const enumed = (cls: string, k: string, v: Value) => CLASSES[cls]?.[k] === 'Font' ? fonted(v) : CLASSES[cls]?.[k]?.startsWith('Enum.') && typeof v === 'string' ? v.split('.').at(-1)! : v
/** Studio's own start for these is never wanted: a border, tiny text in an old font, lists in order of name. */
function started(doc: Doc, n: Node, parent: Node | null, at: number): Node {
  const own: Props = n.props ?? {}, p: Props = { ...own }, order = isGui(n) && get(flowOf(parent) ?? n, 'SortOrder') === 'LayoutOrder'
  if (n.component !== undefined) { if (order) p.LayoutOrder ??= at; return { ...n, props: p } }
  if (n.class === 'ScreenGui') { p.ZIndexBehavior ??= 'Sibling'; p.ResetOnSpawn ??= false }
  if (isGui(n)) { p.BorderSizePixel ??= 0; if (order) p.LayoutOrder ??= at }
  if (isButton(n) && stated(n)) p.AutoButtonColor ??= false
  if (isText(n)) { p.FontFace ??= { family: 'BuilderSans', weight: 500 }; if (p.TextSize === undefined && !p.TextScaled) p.TextSize = 18; p.Text ??= ''; p.TextColor3 ??= '#ffffff' }
  if (n.class === 'UIListLayout' || n.class === 'UIGridLayout') p.SortOrder ??= 'LayoutOrder'
  for (const [k, v] of Object.entries(own)) if (v === null) delete p[k]
  // Not over what its styles say.
  for (const s of doc.styles ?? []) if (n.styles?.includes(s.id!)) for (const k of Object.keys(s.props ?? {})) if (!Object.hasOwn(own, k)) delete p[k]
  const out: Node = { ...n, props: p }; let i = 0
  // The layout has to have its start before its brothers ask about it.
  const kids = n.children?.map(c => c.class === 'UIListLayout' || c.class === 'UIGridLayout' ? started(doc, c, null, 0) : c)
  if (kids) { out.children = kids; out.children = kids.map(c => started(doc, c, out, isGui(c) ? ++i : 0)) }
  return out
}
/** Without the nulls, which were there to keep a start from being given. */
function bare(n: Node): Node { const no = (p: Props) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== null)); return { ...n, ...(n.props ? { props: no(n.props) } : {}), ...(n.when ? { when: Object.fromEntries(Object.entries(n.when).map(([k, p]) => [k, no(p)])) } : {}), ...(n.children ? { children: n.children.map(bare) } : {}) } }
/** Every place that has the token's value, linked to it. */
function linked(doc: Doc, t: Token): Edit[] {
  const out: Edit[] = [], same = JSON.stringify(t.value).toLowerCase(), by = new Map(everything(doc).flatMap(m => [...m])), of = (id: string, cls: string, l: Layer) => {
    for (const [when, p] of [[undefined, l.props], ...Object.entries(l.when ?? {})] as [string | undefined, Props | undefined][]) { const props = Object.fromEntries(Object.entries(p ?? {}).filter(([k, v]) => CLASSES[cls]?.[k] && fits(CLASSES[cls]![k]!, t) && !fixed(cls, k) && JSON.stringify(v).toLowerCase() === same).map(([k]) => [k, { token: t.name }])); if (Object.keys(props).length) out.push({ op: 'set', id, props, ...(when ? { when } : {}) }) }
  }
  for (const { node: n } of index(doc).values()) { of(n.id!, n.class, n); for (const [path, l] of Object.entries(n.over ?? {})) { const x = by.get(`${n.id}/${path}`); if (x) of(`${n.id}/${path}`, x.node.class, l) } }
  return out
}
/** Whether it says anything of its own for a state. Roblox's own darkening would then come on top of that. */
const stated = (l: Layer) => Object.keys(l.when ?? {}).some(k => parseWhen(k)?.state)
const next = (p: Node | null) => Math.max(0, ...(p?.children ?? []).filter(isGui).map(c => (c.props?.LayoutOrder as number | undefined) ?? 0)) + 1

/** What there is instead of a property that there is not. */
function hint(m: string): string {
  const bad = /: "\$?[A-Za-z]\w*" is not a (Color3|UDim2?|Vector2|Font|float|int)$/.exec(m); if (bad) return `. Give ${howTo(bad[1] as Kind)}, or for a token {"token":"Name"}`
  const x = /(\w+) has no (\w+)/.exec(m), has = x && Object.hasOwn(CLASSES, x[1]!) ? Object.keys(CLASSES[x[1]!]!) : null; if (!x || !has) return ''
  const by = Object.keys(CLASSES).filter(c => Object.hasOwn(CLASSES[c]!, x[2]!))
  return `${/^TextStroke/.test(x[2]!) ? '. For an outline add a UIStroke in it' : by.length ? `, which belongs to ${by.slice(0, 6).join(', ')}` : ''}. It has ${has.join(', ')}`
}

/** The same element as another class, with what both have. */
function converted(n: Node, to: string): Node {
  if (!Object.hasOwn(CLASSES, to) || !isGui({ class: to })) throw new Error(`${to} is not a class an element can have`)
  if (n.component) throw new Error('This is an instance: detach it first')
  const keep = (p: Props) => Object.fromEntries(Object.entries(p).filter(([k]) => Object.hasOwn(CLASSES[to]!, k) && CLASSES[to]![k] === CLASSES[n.class]![k]))
  const { styles: _, when, transition, ...rest } = structuredClone(n), has = (k: string) => Object.hasOwn(CLASSES[to]!, k), only = <T extends Timings>(t: T): T => ({ ...t, ...(t.props ? { props: Object.fromEntries(Object.entries(t.props).filter(([k]) => has(k))) } : {}) }), w = Object.entries(when ?? {}).map(([k, p]) => [k, keep(p)] as const).filter(([, p]) => Object.keys(p).length)
  if (!isButton({ class: to })) delete rest.shortcut
  if (rest.interaction && rest.interaction.does !== 'Slider' && !isButton({ class: to })) delete rest.interaction
  const t = transition && { ...only(transition), ...(transition.when ? { when: Object.fromEntries(Object.entries(transition.when).map(([k, x]) => [k, only(x)])) } : {}) }
  return { ...rest, class: to, ...(t ? { transition: t } : {}), props: keep(n.props ?? {}), ...(n.name === n.class ? { name: to } : {}), ...(w.length ? { when: Object.fromEntries(w) } : {}) }
}

/** The edits, and the elements they made. Each sees what those before it did. `read` gives another file. */
export function edits(doc: Doc, said: Said[], read?: (file: string) => Doc, texture?: (name: string) => string): { edits: Edit[]; made: { id: string; name: string }[]; notes: string[]; doc: Doc } {
  const out: Edit[] = [], notes: string[] = [], other = (file: string) => { if (!read) throw new Error('There are no other files here'); return read(file) }
  /** What is in both by name but not the same is worth a word: this file's stays. */
  const differ = (pack: Pack) => { const t = (pack.tokens ?? []).filter(t => d.tokens?.some(x => x.name === t.name && JSON.stringify(x.value) !== JSON.stringify(t.value))).map(t => t.name); if (t.length) notes.push(`This file already had ${t.join(', ')} with another value, which it keeps.`) }
  const made: { id: string; name: string }[] = []; let d = doc
  const run = (e: Edit[]) => { if (e.length) { d = apply(d, e); out.push(...e) } }
  /** What elements do, which can be said before what they do it to is there. */
  const waiting: { go: () => void; i: number; op: string }[] = []
  const wire = (id: string, a: Said2) => {
    const maps = everything(d), all = maps.find(m => m.has(id)); if (!all) return
    const old = all.get(id)!.node.interaction, now: Record<string, unknown> = { ...(old?.does === (a.does ?? old?.does) ? old : {}) }
    for (const [k, v] of Object.entries(a)) { if (v === null) delete now[k]; else now[k] = (REFS as readonly string[]).includes(k) && typeof v === 'string' ? nearest(d, all, id, v).id : v }
    if (now.does === 'Slider' && old?.does !== 'Slider') { const top = [...all.values()].filter(p => !p.parent).map(p => p.node); for (const [k, v] of Object.entries(guess(top, id))) if (!Object.hasOwn(a, k)) now[k] = v }
    if (['Open', 'Close', 'OpenClose', 'Tab'].includes(now.does as string) && now.target === undefined) throw new Error(`${now.does} needs a target`)
    run([{ op: 'set', id, interaction: now as unknown as Interaction }])
  }
  const later = (go: () => void, i: number, op: string) => { try { go() } catch { waiting.push({ go, i, op }) } }, does = (id: string, a: Said2, i: number, op: string) => later(() => wire(id, a), i, op)
  /** When an emitter goes off. Its button is said as anywhere. */
  const bursts = (id: string, b: Burst, i: number, op: string) => later(() => { const all = everything(d).find(m => m.has(id)); run([{ op: 'set', id, burst: { ...b, ...(b.button !== undefined && all ? { button: nearest(d, all, id, b.button).id! } : {}) } }]) }, i, op)
  const fail = (e: unknown, i: number, op: string) => { const m = (e as Error).message; return new Error(`Edit ${i + 1} (${op}): ${(m + hint(m)).replace(/\.$/, '')}. Nothing was changed.`) }
  said.forEach((s, i) => {
    try {
      if (s.op === 'add') {
        const into = s.in === undefined ? null : find(d, s.in)
        if (!s.node) throw new Error('Give a node'); if (s.to && into) throw new Error('Give in or to, not both')
        const acts: [string, Said2][] = [], sets: [string, Burst][] = [], parts: [Node, Record<string, Record<string, Value | null>>][] = [], take = (c: Said1): Node => { const { parts: p, children, interaction, burst, ...rest } = c as Said1 & { interaction?: Said2 }; if (burst) { rest.id ??= newId(); sets.push([rest.id, burst]) } if (interaction) { rest.id ??= newId(); acts.push([rest.id, interaction]) } const out: Node = { ...rest, ...(children ? { children: children.map(take) } : {}) }; if (p) { if (c.component === undefined) throw new Error('parts is for an instance of a component; give children instead'); out.id ??= newId(); parts.push([out, p]) } return out }
        const said = plain(d, take(s.node)), n = bare(s.to === 'styles' || into && index(d).get(into.id!)?.in === 'styles' ? { ...said, ...(isButton(said) && stated(said) ? { props: { AutoButtonColor: false, ...said.props } } : {}) } : started(d, said, s.to ? null : into, next(into))), before = s.before === undefined ? undefined : find(d, s.before)
        const ids = (c: Node) => { c.id ??= newId(); if (!/^[\w-]{1,40}$/.test(c.id)) throw new Error(`${JSON.stringify(c.id)} is not an id: use letters, digits, _ and -`); c.children?.forEach(ids) }; ids(n)
        run([{ op: 'add', node: n, parent: into?.id ?? null, ...(s.to ? { to: s.to } : {}), index: isGui(n) || !into ? undefined : 0 }])
        if (before) run(reorder(d, [n.id!], into && find(d, into.id!), before.id!))
        for (const [c, p] of parts) for (const [path, props] of Object.entries(p)) for (const x of findAll(d, `${c.id}/${path}`)) run([{ op: 'set', id: x.id!, props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v === null ? v : enumed(x.class, k, v)])) }])
        for (const [id, a] of acts) does(id, a, i, s.op)
        for (const [id, b] of sets) bursts(id, b, i, s.op)
        made.push({ id: n.id!, name: n.name ?? n.class })
      } else if (s.op === 'set') {
        // A * takes in modifiers as well: those that have none of this are not meant.
        const all = findAll(d, s.id), can = (n: Node) => Object.keys(s.props ?? {}).every(k => Object.hasOwn(CLASSES[n.class]!, k)), some = [s.id].flat().some(r => r.includes('*')) && all.some(can) ? all.filter(can) : all
        if (s.interaction || s.interaction === null || s.motion !== undefined || s.shortcut !== undefined) { if (s.when) throw new Error('interaction, motion and shortcut are the same in every variant: leave out when'); for (const n of some) { if (s.shortcut !== undefined) run([{ op: 'set', id: n.id!, shortcut: s.shortcut }]); if (s.interaction === null) run([{ op: 'set', id: n.id!, interaction: null }]); if (s.motion !== undefined) run([{ op: 'set', id: n.id!, motion: s.motion }]) } }
        for (const n of some) run([{ op: 'set', id: n.id!, ...(s.when !== undefined ? { when: s.when } : {}), ...(s.styles !== undefined ? { styles: s.styles && s.styles.map(x => style(d, x)) } : {}), ...(s.transition !== undefined ? { transition: s.transition } : {}), ...(s.props ? { props: Object.fromEntries(Object.entries(s.props).map(([k, v]) => [k, v === null ? v : enumed(n.class, k, v)])) } : {}), ...(s.name !== undefined ? { name: s.name } : {}) }, ...(s.when && parseWhen(s.when)?.state && isButton(n) && n.props?.AutoButtonColor === undefined && !d.styles?.some(x => n.styles?.includes(x.id!) && x.props?.AutoButtonColor !== undefined) ? [{ op: 'set', id: n.id!, props: { AutoButtonColor: false } } as Edit] : [])])
        if (s.interaction) for (const n of some) does(n.id!, s.interaction, i, s.op)
        if (s.burst) for (const n of some) bursts(n.id!, s.burst, i, s.op); else if (s.burst === null) run(some.map(n => ({ op: 'set', id: n.id!, burst: null })))
        // In an item of a list a name goes to the same spot in every item, as it does for the person. The list comes first: it decides that.
        if (s.code !== undefined) for (const n of some) { const { props, event, list } = s.code ?? {}; if (s.when) throw new Error('code is the same in every variant: leave out when'); if (s.code === null) run([{ op: 'set', id: n.id!, code: null }]); if (list !== undefined) run([{ op: 'set', id: n.id!, code: { list } }]); for (const [k, v] of Object.entries(props ?? {})) { if (!Object.hasOwn(CLASSES[n.class]!, k)) throw new Error(`${n.class} has no ${k}`); run(nameProp(d, n.id!, k, v)) } if (event !== undefined) { if (event !== null && tells(n) === null) throw new Error(`A ${n.class} is not used by players: an event goes on a button, a slider or a TextBox`); run(nameEvent(d, n.id!, event)) } }
      } else if (s.op === 'particles') {
        const whole = effect(s.preset), p = whole ? PRESETS[0]! : preset(s.preset), into = find(d, s.in); if (!isGui(into)) throw new Error(`Particles come out of an element, and ${s.in} is a ${into.class}`)
        if (!texture) throw new Error('There are no pictures for presets here')
        const wait = (b: Burst) => s.delay ? { delay: Math.round(((b.delay ?? 0) + s.delay) * 100) / 100 } : {}
        const inButton = () => { for (let q = index(d).get(into.id!); q; q = q.parent ? index(d).get(q.parent.id!) : undefined) if (isButton(q.node)) return true; return false }
        if (whole) {
          if (s.count !== undefined || s.props) throw new Error(`${whole.name} is made of ${whole.parts.length} emitters: count and props are for a preset of one. An effect takes scale and color; set changes one of its emitters afterward`)
          if (s.on === 'Always' && whole.parts.some(x => x.burst)) throw new Error(`${whole.name} is a burst: on is Press or Open`); if (s.on === 'Open' && s.button !== undefined) throw new Error('button goes with on: "Press"')
          if (s.color !== undefined && !/^#[0-9a-f]{6}$/i.test(s.color)) throw new Error('color is like "#a45cff"')
          const size = get<[number, number, number, number]>(into, 'Size'), w = size[0] ? 0 : size[1], h = size[2] ? 0 : size[3], name = s.name ?? whole.name; if (name.includes(':')) throw new Error('The name of an effect has no colon')
          if (effectsIn(into.children ?? []).some(g => g.name === name)) throw new Error(`${s.in} already has ${name}: give this one a name`)
          for (const n of layered(whole, texture, { on: s.on === 'Open' || s.on === undefined && s.button === undefined && !inButton() ? 'Open' : 'Press' }, s.scale ?? (w && h ? fitting(w, h) : 1), s.color)) {
            const id = newId(), b = n.burst; delete n.burst; run([{ op: 'add', parent: into.id!, node: { ...n, id, name: n.name!.replace(whole.name, name) } }]); if (b) bursts(id, { ...b, ...wait(b), ...(s.button !== undefined ? { button: s.button } : {}) }, i, s.op); made.push({ id, name: n.name!.replace(whole.name, name) })
          }
          return
        }
        if (s.scale !== undefined || s.color !== undefined) throw new Error(`scale and color are for the effects. ${p.name} takes props, such as Size and Color`)
        const on = s.on ?? (s.button !== undefined ? 'Press' : !p.burst ? 'Always' : inButton() ? 'Press' : 'Open'); if (on !== 'Press' && s.button !== undefined) throw new Error('button goes with on: "Press"')
        const n = emitter(p, texture(p.texture), on === 'Always' ? undefined : { on, count: s.count ?? p.burst ?? 20 }), id = newId(), b = n.burst; delete n.burst
        const props: Record<string, Value | null> = { ...n.props, ...(on === 'Always' ? { Enabled: null } : {}), ...s.props }
        run([{ op: 'add', parent: into.id!, node: { ...n, id, name: s.name ?? n.name!, props: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== null).map(([k, v]) => [k, enumed(n.class, k, v as Value)])) as Props } }])
        if (b) bursts(id, { ...b, ...wait(b), ...(s.button !== undefined ? { button: s.button } : {}) }, i, s.op)
        made.push({ id, name: s.name ?? n.name! })
      } else if (s.op === 'hint') run(shortcut(d, real(d, find(d, s.id)).node.id!, s.key))
      else if (s.op === 'collapse') { const m = collapse(d, real(d, find(d, s.id)).node.id!, { ...(s.name ? { name: s.name } : {}), ...(s.query ? { query: s.query } : {}) }); run(m.edits); made.push({ id: m.button, name: s.name ?? 'MenuButton' })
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
      } else if (s.op === 'copy') {
        const from = other(s.from), into = s.in === undefined ? null : find(d, s.in), all = index(from), before = s.before === undefined ? null : find(d, s.before).id!
        for (const n of findAll(from, s.id)) {
          const p = all.get(n.id!); if (!p) throw new Error(`${n.name ?? n.class} is part of an instance there: copy the instance, or its component`)
          if (p.in === 'styles' || p.in === 'components' && !p.parent) { const pack: Pack = carried(from, [p.node]), whole = { ...pack, [p.in]: [...(pack[p.in] ?? []).filter(x => x.id !== n.id), p.node] }; differ(whole); run(bring(d, whole)); made.push({ id: n.id!, name: n.name ?? n.class }); continue }
          const pack = carried(from, [p.node]); differ(pack); run(bring(d, pack))
          const c = fresh(p.node); if (s.name) c.name = s.name
          const lost: string[] = [], has = everything(d), mine = new Set<string>(), walk = (x: Node, f: (x: Node) => void) => { f(x); x.children?.forEach(y => walk(y, f)) }; walk(c, x => mine.add(x.id!)); walk(c, x => { const t = x.interaction?.target; if (t && !mine.has(t.split('/')[0]!) && !has.some(m => m.has(t))) lost.push(x.name ?? x.class) }); if (lost.length) notes.push(`${lost.join(', ')} had a target that is not in this file, so ${lost.length > 1 ? 'they do' : 'it does'} nothing here yet.`)
          run([{ op: 'add', node: c, parent: into?.id ?? null, ...(isGui(c) || !into ? {} : { index: 0 }) }]); if (isGui(c) || !into) run(reorder(d, [c.id!], into && find(d, into.id!), before))
          made.push({ id: c.id!, name: c.name ?? c.class })
        }
      } else if (s.op === 'theme') {
        const from = other(s.from), { tokens, queries, styles, components } = from, pack: Pack = { ...(tokens ? { tokens } : {}), ...(queries ? { queries } : {}), ...(styles ? { styles } : {}), ...(components ? { components } : {}) }
        if (!Object.keys(pack).length) throw new Error(`${s.from} has no tokens, queries, styles or components. Give it tokens first, or use copy for its elements`)
        if (s.replace) for (const t of tokens ?? []) if (d.tokens?.some(x => x.name === t.name)) run([{ op: 'token', name: t.name, to: { kind: t.kind, value: t.value } }])
        differ(pack); run(bring(d, pack))
      } else if (s.op === 'convert') {
        const p = real(d, find(d, s.id)), n = converted(p.node, s.to); if (p.in !== 'screens' && !p.parent) throw new Error('Only an element in a screen or in a component can change its class')
        if (!isGui(p.node)) throw new Error(`A ${p.node.class} is not an element`)
        const lost = Object.keys(p.node.props ?? {}).filter(k => !Object.hasOwn(n.props!, k)); if (lost.length || p.node.styles) notes.push(`${n.name ?? n.class} lost ${[...lost, ...(p.node.styles ? ['its styles'] : [])].join(', ')}.`)
        run([{ op: 'delete', id: n.id! }, { op: 'add', node: n, parent: p.parent?.id ?? null, index: p.index }])
      } else if (s.op === 'delete') run([{ op: 'delete', id: find(d, s.id).id! }])
      else if (s.op === 'component') { const n = find(d, s.id), id = newId(); real(d, n); run(componentize(d, n.id!, s.name, id)); made.push({ id, name: s.name }) }
      else if (s.op === 'detach') run(detach(d, real(d, find(d, s.id)).node.id!))
      else if (s.op === 'token') run([{ op: 'token', name: s.name, to: s.remove ? null : { ...(s.kind ? { kind: s.kind } : {}), ...(s.value !== undefined ? { value: fonted(s.value) } : {}), ...(s.rename ? { name: s.rename } : {}) } }]), s.link && run(linked(d, d.tokens!.find(t => t.name === (s.rename ?? s.name))!))
      else if (s.op === 'query') run([{ op: 'query', name: s.name, to: s.remove ? null : { ...(s.MinSize !== undefined ? { MinSize: s.MinSize } : {}), ...(s.MaxSize !== undefined ? { MaxSize: s.MaxSize && [s.MaxSize[0] || NO_MAX, s.MaxSize[1] || NO_MAX] } : {}), ...(s.PreferredInput !== undefined ? { PreferredInput: s.PreferredInput } : {}), ...(s.rename ? { name: s.rename } : {}) } }])
      else throw new Error(`${JSON.stringify((s as any).op)} is not an op`)
    } catch (e) { throw fail(e, i, s.op) }
  })
  for (const w of waiting) try { w.go() } catch (e) { throw fail(e, w.i, w.op) }
  return { edits: out, made, notes: [...new Set(notes)], doc: d }
}

/** By name from here outward: what is in it, then in its parent, and so on, so that a row's own Fill is meant and not another's. */
function nearest(doc: Doc, all: Map<string, Place>, id: string, ref: string): Node {
  const direct = all.get(ref); if (direct) return direct.node
  const want = ref.split('/'), under = (n: Node, at: string[]): [Node, string[]][] => (n.children ?? []).flatMap(c => { const p = [...at, c.name ?? c.class]; return [[c, p] as [Node, string[]], ...under(c, p)] })
  for (let p = all.get(id); p; p = p.parent ? all.get(p.parent.id!) : undefined) { const top = [p.node.name ?? p.node.class], hits = [[p.node, top] as [Node, string[]], ...under(p.node, top)].filter(([, at]) => want.every((w, i) => at[at.length - want.length + i] === w)); if (hits.length === 1) return hits[0]![0]; if (hits.length) break }
  return find(doc, ref)
}
/** The file as if these were showing, or not: for looking at a popup without opening it in the file. With `only`, no other ScreenGui is there. */
export function revealed(doc: Doc, show: string[], hide: string[], only?: string): Doc {
  let d = doc; const set = (n: Node, on: boolean) => {
    if (n.class === 'ScreenGui') { d = apply(d, [{ op: 'set', id: n.id!, props: { Enabled: on } }]); return }
    if (!isGui(n)) throw new Error(`${n.name ?? n.class} is a ${n.class}, which has no Visible`)
    d = apply(d, [{ op: 'set', id: n.id!, props: { Visible: on } }, ...Object.entries(n.when ?? {}).filter(([, p]) => 'Visible' in p).map(([when]): Edit => ({ op: 'set', id: n.id!, when, props: { Visible: on } }))])
  }
  const up = (id: string): Node[] => { const all = everything(d)[0]!, out: Node[] = []; for (let p = all.get(id); p; p = p.parent ? all.get(p.parent.id!) : undefined) out.push(p.node); return out }
  for (const n of findAll(d, hide)) set(n, false)
  for (const n of findAll(d, show)) for (const p of up(n.id!)) if (off(p)) set(p, true)
  if (only) { const s = up(only).at(-1); if (s) d = { ...d, screens: d.screens.filter(x => x.id === s.id) } }
  return d
}
const off = (n: Node) => n.class === 'ScreenGui' ? get(n, 'Enabled') === false : isGui(n) && (get(n, 'Visible') === false || Object.values(n.when ?? {}).some(p => p.Visible === false))
/** What scripts could not reach by name: `Buy.Text` is what the button says, and not the label in it called Text. */
export function shadowed(doc: Doc): Map<string, string> {
  const out = new Map<string, string>(), more = ['Name', 'Parent', 'ClassName', 'AbsoluteSize', 'AbsolutePosition', 'AbsoluteRotation', 'TextBounds', 'TextFits', 'ContentText', 'Activated', 'Changed', 'Destroy', 'Clone']
  const walk = (n: Node) => { for (const c of n.children ?? []) { const x = c.name ?? c.class; if (Object.hasOwn(CLASSES[n.class] ?? {}, x) || more.includes(x)) out.set(c.id!, `${n.name ?? n.class}.${x}`); walk(c) } }
  for (const r of [...doc.screens, ...(doc.components ?? [])]) walk(r); return out
}
/** What is not showing, on any screen, each by its path: the outermost only. */
export function hidden(doc: Doc): string[] {
  const walk = (n: Node, at: string): string[] => { const path = at + (n.name ?? n.class); return (n.class === 'ScreenGui' ? get(n, 'Enabled') : !isGui(n) || get(n, 'Visible') || Object.values(n.when ?? {}).some(p => p.Visible === true)) === false ? [path] : (n.children ?? []).flatMap(c => walk(c, `${path}/`)) }
  return doc.screens.flatMap(s => walk(expand(doc, s), ''))
}

/** The tree in as few words as say it all: one line each, with only what is set. */
export function outline(roots: Node[], depth = Infinity, doc?: Doc): string {
  const styled = (l: Layer) => `${l.styles?.length ? ` styles ${l.styles.map(id => doc?.styles?.find(s => s.id === id)?.name ?? id).join(', ')}` : ''}${Object.keys(l.props ?? {}).length ? ' ' + JSON.stringify(l.props, asSaid) : ''}${Object.entries(l.when ?? {}).map(([k, v]) => ` ${k} ${JSON.stringify(v, asSaid)}`).join('')}${l.transition ? ` transition ${JSON.stringify(l.transition)}` : ''}${l.interaction ? ` interaction ${JSON.stringify(l.interaction)}` : ''}${l.motion ? ` motion ${JSON.stringify(l.motion)}` : ''}${l.shortcut ? ` shortcut ${l.shortcut}` : ''}${l.burst ? ` burst ${JSON.stringify(l.burst)}` : ''}${l.code ? ` code ${JSON.stringify(l.code)}` : ''}`
  const line = (n: Node, d: number): string => { const c = n.component && doc?.components?.find(c => c.id === n.component); return `${'  '.repeat(d)}${n.class} ${n.name ?? n.class} #${n.id}${n.locked ? ' (locked)' : ''}${c ? ` (instance of ${c.name})` : ''}${styled(n)}${Object.entries(n.over ?? {}).map(([k, l]) => `\n${'  '.repeat(d + 1)}its #${n.id}/${k}:${styled(l)}`).join('')}` }
  const walk = (n: Node, d: number): string[] => [line(n, d), ...(d < depth ? (n.children ?? []).flatMap(c => walk(c, d + 1)) : n.children?.length ? [`${'  '.repeat(d + 1)}… ${n.children.length} in it`] : [])]
  return roots.flatMap(r => walk(r, 0)).join('\n')
}
/** A whole file: what is shared first, then the screens. */
export function describe(doc: Doc, depth?: number): string {
  const code = spoken(doc), part = (title: string, body: string) => body ? `${title}\n${body}\n` : ''
  return part('Tokens', (doc.tokens ?? []).map(t => `  ${t.name}: ${t.kind} ${JSON.stringify(t.value, asSaid)}`).join('\n')) + part('Queries', (doc.queries ?? []).map(q => `  @${q.name}${q.MinSize ? ` MinSize ${JSON.stringify(q.MinSize)}` : ''}${q.MaxSize ? ` MaxSize ${JSON.stringify(q.MaxSize.map(x => x === NO_MAX ? 0 : x))}` : ''}${q.PreferredInput ? ` PreferredInput ${q.PreferredInput}` : ''}`).join('\n'))
    + part('Styles', outline(doc.styles ?? [], undefined, doc)) + part('Components', outline(doc.components ?? [], undefined, doc)) + (doc.styles || doc.components || doc.tokens || doc.queries ? 'Screens\n' : '') + (outline(doc.screens, depth, doc) || '(empty: add a ScreenGui)') + (code ? `\nFrom code\n${code}` : '')
}
export { TOKEN_KINDS }
