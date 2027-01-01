// What the game's own code controls: properties, lists and events that have a name. A name is kept on the element, and
// everything else here is worked out from the design, so that the design's own text and pictures stay as the samples.

import type { Way } from './views.ts'
import { definition, everywhere, expand, inside, instances } from './components.ts'
import { flowOf, index, shown, type Doc, type Edit } from './edits.ts'
import { range, snapped } from './live.ts'
import { CLASSES, get, isGui, isToken, relinked, type Code, type Kind, type Layer, type Node, type Value } from './model.ts'

/** Something code gives. `part` is the one number of it that code gives, such as how full a bar is. */
export interface Given { name: string; kind: Kind | 'list' | 'key'; part?: number; /** One for each item, or one. */ samples: Value[]; /** Where it goes: in a list, the same spot in every item. */ places: { ids: string[]; k: string }[]; /** Differs between the items, so it is there without a name of its own. */ found?: boolean; /** Has a name of its own. */ marked?: boolean; fields?: Given[]; /** The button of each item, or the item. */ items?: string[]; /** Which item shows at the start. */ open?: number; /** The sliders or switches whose value it is, one for each item. */ value?: string[]; /** The windows that it opens and closes. */ opens?: string[] }
/** Something code is told, and what comes with it. */
export interface Told { name: string; gives: string[]; ids: string[]; /** Of a list whose items are tabs. */ list?: string; /** The value that this is the change of. */ sets?: string }
export interface View { id: string; name: string; given: Given[]; told: Told[]; trouble: string[] }

const WORDS = new Set('and break continue do else elseif end false for function if in local nil not or repeat return then true until while'.split(' '))
/** What React takes for itself. */
const TAKEN = new Set(['ref', 'children'])
/** Why this cannot be a name in code, if it cannot. */
export const misnamed = (s: unknown): string | null => typeof s !== 'string' || !/^[A-Za-z]\w{0,49}$/.test(s) ? `${JSON.stringify(s)} is not a name code can use: letters, digits and _, starting with a letter` : WORDS.has(s) ? `${s} is a word of Luau itself` : TAKEN.has(s) || s === 'key' ? `${s} is taken: React and lists use it` : null

/** Names that say nothing of what is in them. */
const PLAIN = /^(value|label|text|fill|track|bar|frame|image|face|row|column|content|container|inner|group|panel|knob|handle|button|textlabel|textbutton|imagelabel|imagebutton|textbox|input|scrollingframe|scroll|canvasgroup|ui[a-z]+|particleemitter2d)\d*$/i
/** "Buy button" as buyButton, and HPBar as hpBar. */
export function camel(s: string): string { const w = (s.match(/[A-Za-z0-9]+/g) ?? []).map((x, i) => i ? x[0]!.toUpperCase() + x.slice(1) : x.replace(/^[A-Z]+(?![a-z])|^[A-Z]/, y => y.toLowerCase())).join(''); return /^\d/.test(w) ? `n${w}` : w }
const big = (s: string) => s && s[0]!.toUpperCase() + s.slice(1)
const SHORT: Record<string, string> = { Text: '', Image: '', BackgroundColor3: 'Color', TextColor3: 'TextColor', ImageColor3: 'Color', PlaceholderText: 'Placeholder', TextureContent: 'Image' }
/** What to call a property, the best first. */
function calls(path: string[], k: string, part?: number): string[] {
  const at = path.findLastIndex(p => !PLAIN.test(p) && camel(p)), base = at < 0 ? '' : camel(path[at]!), tail = camel(path.at(-1) ?? ''), size = k === 'Size' && part !== undefined, plain = at < path.length - 1 ? tail : ''
  const end = size ? part === 0 && /^(fill|bar)/i.test(path.at(-1) ?? '') ? 'Bar' : part! < 2 ? 'Width' : 'Height' : k === 'Position' && part !== undefined ? part < 2 ? 'X' : 'Y' : SHORT[k] ?? k
  const join = (...w: string[]) => camel(w.filter(Boolean).map((x, i) => i ? big(x) : x).join('')), up = at > 0 ? camel(path[at - 1]!) : ''
  return [...new Set([join(base, end), join(base, plain, end), join(up, base, end), join(...path.map(camel), end), join(base, k)].filter(x => x && !misnamed(x))), camel(k)]
}
const free = (want: string[], taken: (s: string) => boolean) => { const w = want.find(x => !taken(x)); if (w) return w; for (let i = 2; ; i++) if (!taken(`${want[0]}${i}`)) return `${want[0]}${i}` }
const label = (n: Node) => n.name ?? n.class, same = (v: unknown[]) => v.every(x => JSON.stringify(x) === JSON.stringify(v[0]))
/** What someone can do with it that code could be told of, and what comes with that. */
export const tells = (n: Node): string | null => n.interaction?.does === 'Slider' || n.interaction?.does === 'Switch' ? 'value' : n.class === 'TextBox' ? 'text' : n.class === 'TextButton' || n.class === 'ImageButton' ? '' : null
/** Whether what is in it could come from a list. */
export const lists = (n: Node) => ['Frame', 'ScrollingFrame', 'CanvasGroup'].includes(n.class)

interface Spot { nodes: Node[]; path: string[]; k: string }
/** The same spot in each of these trees, or what is not the same about them. */
function beside(trees: Node[], skip: string[], spots: Spot[], all: { nodes: Node[]; path: string[] }[], trouble: string[], where: Map<string, string>) {
  const at_ = (n: Node) => relinked(n, id => where.get(id) ?? id), act = (n: Node) => { const a = at_(n).interaction; if (!a) return null; const { value, ...rest } = a; return n.code?.event ? rest : { ...rest, value } }
  const walk = (nodes: Node[], path: string[], skip: string[]) => {
    const a = nodes[0]!, at = (i: number) => [label(trees[i]!), ...path].join('/'), other = (f: (n: Node) => unknown) => nodes.findIndex(n => JSON.stringify(f(n)) !== JSON.stringify(f(a)))
    const cls = other(n => n.class); if (cls > 0) return void trouble.push(`${at(cls)} is a ${nodes[cls]!.class}, and ${at(0)} is a ${a.class}`)
    all.push({ nodes, path })
    if (a.code?.list && path.length || nodes.some(n => n.code?.list)) trouble.push(`${at(0)} is a list in a list, which is not possible yet`)
    for (const [what, f] of [['variants', (n: Node) => n.when ?? {}], ['styles', (n: Node) => n.styles ?? []], ['interactions', act], ['animations', (n: Node) => [n.motion, n.transition, at_(n).burst]], ['shortcuts', (n: Node) => n.shortcut]] as const) { const i = other(f); if (i > 0) trouble.push(`${at(i)} has other ${what} than ${at(0)}: items can only differ in their properties`) }
    for (const k of new Set(nodes.flatMap(n => [...Object.keys(n.props ?? {}), ...Object.keys(n.code?.props ?? {})]))) if (!skip.includes(k) && k in CLASSES[a.class]!) spots.push({ nodes, path, k })
    const kids = other(n => n.children?.length ?? 0); if (kids > 0) { const names = (n: Node) => (n.children ?? []).map(label), x = names(nodes[kids]!), y = names(a), more = x.find(v => !y.includes(v)), less = y.find(v => !x.includes(v)); return void trouble.push(more ? `${at(kids)} has ${more} in it, and ${at(0)} does not` : less ? `${at(0)} has ${less} in it, and ${at(kids)} does not` : `${at(kids)} does not have the same elements in it as ${at(0)}`) }
    a.children?.forEach((c, i) => walk(nodes.map(n => n.children![i]!), [...path, label(c)], []))
  }
  walk(trees, [], skip)
}
/** What a list comes to: its items, the pages they open, and what differs. */
function listed(n: Node, byId: Map<string, Node>, view: View, claimed: Set<string>, windows: Set<string>) {
  const { name, selected = 'selected', onSelect = 'onSelect' } = n.code!.list!, items = shown(n), trouble: string[] = [], spots: Spot[] = [], all: { nodes: Node[]; path: string[] }[] = [], out: Given = { name, kind: 'list', samples: [], places: [], marked: true, fields: [], items: items.map(i => i.id!) }; view.given.push(out)
  if (!items.length) { view.trouble.push(`${name}: ${label(n)} is empty. Put one or two items in it as samples`); return }
  if (!flowOf(n)) trouble.push(`${label(n)} has no layout, so new items would lie on top of each other: add a UIListLayout or a UIGridLayout`)
  const keys = items.map(label); if (new Set(keys).size < keys.length) trouble.push(`Two items in ${label(n)} have the same name, and code knows them by it`)
  const tab = items.map(i => [i, ...inside(i)].find(x => x.interaction?.does === 'Tab')), pages = tab.map(t => byId.get(t?.interaction?.target ?? '')), tabs = pages.every(p => p) && new Set(pages).size === pages.length
  const where = new Map<string, string>(), place = (n: Node, at: string) => { where.set(n.id!, at); n.children?.forEach((c, i) => place(c, `${at}/${i}`)) }; for (const i of items) place(i, 'item'); if (tabs) for (const p of pages) place(p!, 'page')
  beside(items, ['LayoutOrder', 'Position', 'AnchorPoint'], spots, all, trouble, where)
  if (tabs) { beside(pages as Node[], ['Visible', 'LayoutOrder'], spots, all, trouble, where); out.open = Math.max(0, pages.findIndex(p => get(p!, 'Visible') !== false)) } else if (tab.some(Boolean)) trouble.push(`Some items in ${label(n)} open a page of their own, and others do not`)
  for (const t of [...items, ...tabs ? pages as Node[] : []]) for (const x of [t, ...inside(t)]) claimed.add(x.id!)
  const fields: Given[] = [{ name: 'key', kind: 'key', samples: keys, places: [], found: true }], waiting: { s: Spot; g: Given }[] = []
  for (const s of spots) {
    const values = s.nodes.map(x => get(x, s.k)), own = s.nodes.map(x => x.code?.props?.[s.k]).find(Boolean), found = !same(values); if (!found && !own) continue
    let kind: Kind = CLASSES[s.nodes[0]!.class]![s.k]!, part: number | undefined, samples = values
    if (found && kind === 'UDim2' && values.every(Array.isArray)) { const v = values as number[][], i = [0, 1, 2, 3].filter(i => !same(v.map(x => x[i]))); if (i.length === 1) { part = i[0]!; kind = 'float'; samples = v.map(x => x[part!]!) } }
    const g: Given = { name: own ?? '', kind, samples, places: [{ ids: s.nodes.map(x => x.id!), k: s.k }], ...(part === undefined ? {} : { part }), ...(found ? { found } : {}), ...(own ? { marked: true } : {}) }
    // The same words or picture in two places, for every item, is one thing. So is the same name.
    const twin = fields.find(f => f.part === part && f.kind === kind && (own && f.name === own || found && f.found && (!own || !f.marked) && (kind === 'Content' || kind === 'string' && samples.every(x => typeof x === 'string' && /[^\d\s.,%+-]/.test(x))) && JSON.stringify(f.samples) === JSON.stringify(samples)))
    if (twin) { twin.places.push(...g.places); if (own) { twin.name = own; twin.marked = true } if (found) { twin.found = true; twin.samples = samples } continue }
    if (own && fields.some(f => f.name === own)) trouble.push(`${own} in ${name} is for two different things`)
    fields.push(g); if (!own) waiting.push({ s, g })
  }
  for (const { s, g } of waiting) if (!g.name) g.name = free(calls(s.path, s.k, g.part), x => fields.some(f => f.name === x))
  out.fields = fields
  if (tabs) { view.given.push({ name: selected, kind: 'string', samples: [keys[out.open!]!], places: [] }); view.told.push({ name: onSelect, gives: ['key'], ids: tab.map(t => t!.id!), list: n.id! }) }
  for (const { nodes } of all) { const e = nodes.map(x => x.code?.event).find(Boolean), t = tells(nodes[0]!); if (!e || t === null) continue; const v = t === 'value' ? valued(nodes, e, x => fields.some(f => f.name === x)) : undefined; if (v) fields.push(v); told(view, { name: e, gives: ['key', ...(t ? [t] : [])], ids: nodes.map(x => x.id!), ...(v ? { sets: v.name } : {}) }) }
  for (const f of fields) { const p = f.places.find(p => isOpen(p.k) && p.ids.every(id => windows.has(id))); if (p) { f.opens = p.ids; view.told.push({ name: `on${big(f.name)}Change`, gives: ['key', 'open'], ids: [], sets: f.name }) } }
  view.trouble.push(...trouble.map(t => `${name}: ${t}`))
}
const startOf = (n: Node): Value => n.interaction!.does === 'Switch' ? n.interaction!.value === true : snapped(n.interaction!, range(n.interaction!).value)
/** A slider or a switch that tells code its value can be given one too. */
function valued(nodes: Node[], event: string, taken: (s: string) => boolean): Given { const bare = event.replace(/^on(?=[A-Z])/, ''), name = camel(bare); return { name: free([...(misnamed(name) || name === event ? [] : [name]), `${event}Value`], taken), kind: nodes[0]!.interaction!.does === 'Switch' ? 'bool' : 'float', samples: nodes.map(startOf), places: [], marked: true, value: nodes.map(n => n.id!) } }
/** What buttons open and close, but for the pages of tabs. */
const opened = (all: Node[]) => { const out = new Set<string>(), pages = new Set<string>(); for (const { interaction: a } of all) if (a?.target !== undefined) (a.does === 'Tab' ? pages : out).add(a.target); for (const p of pages) out.delete(p); return out }
const isOpen = (k: string) => k === 'Visible' || k === 'Enabled'
function told(view: View, t: Told) { const had = view.told.find(x => x.name === t.name); if (!had) view.told.push(t); else if (JSON.stringify(had.gives) !== JSON.stringify(t.gives) || had.list) view.trouble.push(`${t.name} is the name of two different events`); else had.ids.push(...t.ids) }

const known = new WeakMap<Doc, Map<string, View>>()
/** What code controls in a screen, or in a component by itself. */
export function viewOf(doc: Doc, root: string): View {
  let had = known.get(doc); if (!had) known.set(doc, had = new Map()); const was = had.get(root); if (was) return was
  const n = [...doc.screens, ...doc.components ?? []].find(x => x.id === root), view: View = { id: root, name: viewName(n ? label(n) : ''), given: [], told: [], trouble: [] }; had.set(root, view)
  // Most files have nothing for code, and this is asked at every step of a drag.
  if (!n || !marks(doc)) return view
  const t = expand(doc, n), all = [t, ...inside(t)], byId = new Map(all.map(x => [x.id!, x])), claimed = new Set<string>(), windows = opened([...all, ...doc.screens.filter(s => s.id !== root).flatMap(s => { const t = expand(doc, s); return [t, ...inside(t)] })])
  for (const x of all) if (x.code?.list && lists(x) && !claimed.has(x.id!)) listed(x, byId, view, claimed, windows)
  const fields: Given[] = []
  for (const x of all) if (x.code && !claimed.has(x.id!)) {
    for (const [k, name] of Object.entries(x.code.props ?? {})) { const kind = CLASSES[x.class]![k]; if (!kind) continue; const had = fields.find(f => f.name === name); if (had && had.kind === kind) had.places.push({ ids: [x.id!], k }); else { if (had) view.trouble.push(`${name} is the name of a ${had.kind} and of a ${kind}`); fields.push({ name, kind, samples: [get(x, k)], places: [{ ids: [x.id!], k }], marked: true }) } }
    const e = x.code.event, t = tells(x); if (!e || t === null) continue
    const v = t === 'value' ? valued([x], e, n => [...fields, ...view.given].some(f => f.name === n)) : undefined; if (v) fields.push(v)
    told(view, { name: e, gives: t ? [t] : [], ids: [x.id!], ...(v ? { sets: v.name } : {}) })
  }
  for (const f of fields) { const ids = f.places.filter(p => isOpen(p.k) && windows.has(p.ids[0]!)).map(p => p.ids[0]!); if (ids.length) { f.opens = ids; view.told.push({ name: `on${big(f.name)}Change`, gives: ['open'], ids: [], sets: f.name }) } }
  view.given.unshift(...fields)
  const seen = new Set<string>(); for (const { name } of [...view.given, ...view.told]) { if (seen.has(name) && !view.trouble.some(t => t.startsWith(`${name} `))) view.trouble.push(`${name} is used for more than one thing`); seen.add(name) }
  return view
}
const marked = new WeakMap<Doc, boolean>()
export function marks(doc: Doc): boolean { let m = marked.get(doc); if (m === undefined) marked.set(doc, m = everywhere(doc).some(n => n.code || Object.values(n.over ?? {}).some(l => l.code))); return m }
export const viewName = (s: string) => { const w = big(camel(s.replace(/(Screen)?Gui$|Screen$/, '') || s)); return `${w || 'Screen'}View` }
/** The screen or component that this is in. */
export function rootOf(doc: Doc, id: string): string | undefined { const all = index(doc); let p = all.get(id.split('/')[0]!); while (p?.parent) p = all.get(p.parent.id!); return p && p.in !== 'styles' ? p.node.id : undefined }
const view = (doc: Doc, id: string) => { const r = rootOf(doc, id); return r === undefined ? undefined : viewOf(doc, r) }

/** The name that a property has in code, and the list it is in. */
export function givenAt(doc: Doc, id: string, k: string): { given: Given; list?: Given } | undefined {
  for (const g of view(doc, id)?.given ?? []) { const on = (x: Given) => x.places.some(p => p.k === k && p.ids.includes(id)); if (on(g)) return { given: g }; const f = g.fields?.find(on); if (f) return { given: f, list: g } }
}
export const toldAt = (doc: Doc, id: string) => view(doc, id)?.told.find(t => !t.list && t.ids.includes(id))
/** The list that this is in an item of, or in the page of one. */
export function listAt(doc: Doc, id: string): { list: Given; ids: string[] } | undefined {
  const v = view(doc, id), r = rootOf(doc, id); if (!v || !r || !v.given.some(g => g.kind === 'list')) return
  const n = [...doc.screens, ...doc.components ?? []].find(x => x.id === r)!, t = expand(doc, n), byId = new Map([t, ...inside(t)].map(x => [x.id!, x]))
  for (const list of v.given) if (list.items) {
    const items = list.items.map(i => byId.get(i)!), pages = items.map(i => byId.get([i, ...inside(i)].find(x => x.interaction?.does === 'Tab')?.interaction?.target ?? ''))
    for (const trees of [items, pages]) for (const top of trees) { const way = top && wayTo(top, id); if (way) return { list, ids: trees.flatMap(x => { let at: Node | undefined = x; for (const i of way) at = at?.children?.[i]; return at ? [at.id!] : [] }) } }
  }
}
function wayTo(n: Node, id: string): number[] | null { if (n.id === id) return []; for (const [i, c] of (n.children ?? []).entries()) { const w = wayTo(c, id); if (w) return [i, ...w] } return null }

/** What is said of this at its own level. */
const said = (doc: Doc, id: string): Layer | undefined => { const [a, ...rest] = id.split('/'), n = index(doc).get(a!)?.node; return rest.length ? n?.over?.[rest.join('/')] : n }
/** Where a name for all of these goes: once in the component, if they are all there are of it. */
function homes(doc: Doc, ids: string[]): string[] {
  const at = ids.map(id => id.split('/')), tail = at[0]![1]; if (ids.length < 2 || at.some(a => a.length !== 2 || a[1] !== tail)) return ids
  const all = index(doc), c = all.get(at[0]![0]!)?.node.component; return c && definition(doc, c) && at.every(a => all.get(a[0]!)?.node.component === c) && instances(doc, c).length === ids.length ? [tail!] : ids
}
/** Give these a name, or with null take it away. */
function put(doc: Doc, ids: string[], code: (to: boolean) => Code | Record<string, unknown>, has: (c: Code) => boolean, clear: boolean): Edit[] {
  const to = clear ? [] : homes(doc, ids), away = [...new Set([...ids, ...ids.map(id => id.split('/').at(-1)!)])].filter(id => !to.includes(id) && has(said(doc, id)?.code ?? {}))
  return [...away.map((id): Edit => ({ op: 'set', id, code: code(false) })), ...to.map((id): Edit => ({ op: 'set', id, code: code(true) }))]
}
/** Why this name is not free where it would go. */
export function clash(doc: Doc, id: string, name: string, mine: { given?: Given | undefined; told?: Told | undefined; list?: Given | undefined }, kind?: Kind): string | null {
  const v = view(doc, id); if (!v) return null
  if (mine.list) return mine.list.fields!.some(f => f !== mine.given && f.name === name) ? `${name} is already in use in ${mine.list.name}` : null
  const g = v.given.find(x => x !== mine.given && x.name === name), t = v.told.find(x => x !== mine.told && x.name === name)
  return g && !(kind && g.kind === kind && g.places.length) || t ? `${name} is already in use on this screen` : null
}
/** Name a property for code. In a list it is named in every item, and wherever else the same thing shows. */
export function nameProp(doc: Doc, id: string, k: string, name: string | null): Edit[] {
  const at = givenAt(doc, id, k), list = at?.list ?? listAt(doc, id)?.list, kind = CLASSES[index(doc).get(id)?.node.class ?? '']?.[k]
  if (name !== null) { const bad = misnamed(name) ?? clash(doc, id, name, { given: at?.given, list }, at?.given.kind as Kind | undefined ?? kind); if (bad) throw new Error(bad) }
  const places = at ? at.given.places : [{ ids: listAt(doc, id)?.ids ?? [id], k }]
  return places.flatMap(p => put(doc, p.ids, to => ({ props: { [p.k]: to ? name : null } }), c => c.props?.[p.k] !== undefined, name === null))
}
export function nameEvent(doc: Doc, id: string, name: string | null): Edit[] {
  const at = toldAt(doc, id), in_ = listAt(doc, id)
  if (name !== null) { const bad = misnamed(name) ?? clash(doc, id, name, { told: at }); if (bad) throw new Error(bad) }
  return put(doc, at ? at.ids : in_?.ids ?? [id], to => ({ event: to ? name : null }), c => c.event !== undefined, name === null)
}
/** What to call something that has no name yet. */
export function propName(doc: Doc, id: string, k: string): string {
  const v = view(doc, id), list = listAt(doc, id)?.list, path = pathTo(doc, id, list); return free(calls(path, k), x => list ? list.fields!.some(f => f.name === x) : !!v && [...v.given, ...v.told].some(f => f.name === x))
}
export function eventName(doc: Doc, id: string): string { const v = view(doc, id), list = listAt(doc, id)?.list, path = pathTo(doc, id, list), at = path.findLast(p => !PLAIN.test(p) && camel(p)); return free([`on${big(camel(at ?? 'Press'))}`, 'onPress'], x => !!v && [...v.given, ...v.told].some(f => f.name === x)) }
function pathTo(doc: Doc, id: string, list?: Given): string[] { const r = rootOf(doc, id), n = [...doc.screens, ...doc.components ?? []].find(x => x.id === r), out: string[] = []; if (!n) return out; let at: Node = expand(doc, n); for (const i of wayTo(at, id) ?? []) { at = at.children![i]!; out.push(label(at)) } return list ? out.slice(-3) : out }
export function repeat(doc: Doc, id: string): Edit[] {
  const v = view(doc, id), taken = (x: string) => !!v && [...v.given, ...v.told].some(f => f.name === x), n = index(doc).get(id)?.node, name = free(['items', ...(n ? [camel(label(n))].filter(x => x && !misnamed(x)) : [])], taken), selected = free(['selected', `${name}Selected`], taken), onSelect = free(['onSelect', `on${big(name)}Select`], taken)
  return [{ op: 'set', id, code: { list: { name, ...(selected === 'selected' ? {} : { selected }), ...(onSelect === 'onSelect' ? {} : { onSelect }) } } }]
}

// MARK: in words

/** A sample, short enough for a row. */
export function brief(g: Given, i = 0): string {
  if (g.kind === 'list') return `${g.items!.length} ${g.items!.length === 1 ? 'sample' : 'samples'}`
  const v = g.samples[Math.min(i, g.samples.length - 1)]; if (v === undefined) return ''
  return isToken(v) ? v.token : g.kind === 'Content' ? v ? 'image' : 'none' : g.kind === 'Font' ? (v as { family: string }).family : Array.isArray(v) ? v.flat().join(', ') : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : String(v)
}
const TYPES: Partial<Record<Given['kind'], string>> = { string: 'string', Content: 'string', key: 'string', bool: 'boolean', int: 'number', float: 'number' }
export const typeOf = (g: Given) => TYPES[g.kind] ?? g.kind
/** How the engineer's own file uses it, as lines of words and what each is. */
export function usage(v: View, way: Way): [text: string, what: '' | 'name' | 'text' | 'note'][][] {
  const str = (s: string) => `"${s.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n')}"`, used = new Set(v.given.flatMap(g => g.kind === 'list' ? [] : v.told.flatMap(t => t.list ? [g.name] : [])))
  const value = (g: Given): [string, '' | 'text'] => g.kind === 'list' ? [g.name, ''] : (used.has(g.name) || g.value || g.opens) ? [g.name, ''] : g.kind === 'string' ? [str(String(g.samples[0] ?? '')), 'text'] : [g.name, '']
  const setter = (g: Given) => way === 'React' ? `set${big(g.name)}` : g.name, chosen = v.given.filter(g => !g.places.length && !g.value && g.kind !== 'list'), own = (t: Told) => t.gives[0] === 'key' ? undefined : v.given.find(g => g.name === t.sets)
  let tab = 0
  return [[['-- the engineer\'s own file', 'note']], [[{ React: `e(${v.name}, {`, Vide: `${v.name} {`, Fusion: `${v.name}(scope, {`, Facet: `${v.name}(runtime, {` }[way], '']],
    ...v.given.map(g => [['  ', ''], [g.name, 'name'], [' = ', ''], value(g), [',', '']] as [string, '' | 'name' | 'text'][]),
    ...v.told.flatMap(t => t.list || own(t) ? [[['  ', ''], [t.name, 'name'], [` = ${setter(t.list ? chosen[tab++]! : own(t)!)},`, '']] as [string, '' | 'name'][]] : [[['  ', ''], [t.name, 'name'], [` = function(${t.gives.join(', ')})`, '']] as [string, '' | 'name'][], [['  end,', '']] as [string, ''][]]),
    [[way === 'Vide' ? '}' : '})', '']]]
}
/** For an agent: everything there is, by screen. */
export function spoken(doc: Doc): string {
  return doc.screens.map(s => viewOf(doc, s.id!)).filter(v => v.given.length || v.told.length || v.trouble.length).map(v => [`  ${v.name}`, ...v.given.map(g => `    ${g.name}: ${g.kind === 'list' ? `{ ${g.fields!.map(f => `${f.name}: ${typeOf(f)}`).join(', ')} }, ${brief(g)}` : `${typeOf(g)} = ${brief(g)}`}`), ...v.told.map(t => `    ${t.name}(${t.gives.join(', ')})`), ...v.trouble.map(t => `    To fix: ${t}`)].join('\n')).join('\n')
}
