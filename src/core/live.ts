// What a player does to a screen, and what it looks like while that goes on: the editor's Play does with this what the
// exported script does in Roblox (src/core/script.ts). Without anything done yet, it is how the file starts.

import { popups } from './input.ts'
import { waits, type Emitting } from './particles.ts'
import { get, going, isButton, isGui, type Interaction, type Motion, type Node, type Props, type Timing, type UDim2, type Value } from './model.ts'

/** What has been done so far. What is not in here is as the file has it. */
export interface Live { open: Map<string, boolean>; value: Map<string, boolean | number>; scroll: Map<string, [number, number]> }
export const still = (): Live => ({ open: new Map(), value: new Map(), scroll: new Map() })

export const shows = (n: Node) => get(n, n.class === 'ScreenGui' ? 'Enabled' : 'Visible') !== false
export function* all(roots: Node[], parent: Node | null = null): Generator<{ n: Node; parent: Node | null }> { for (const n of roots) { yield { n, parent }; yield* all(n.children ?? [], n) } }
const byId = (roots: Node[]) => { const m = new Map<string, { n: Node; parent: Node | null }>(); for (const x of all(roots)) m.set(x.n.id!, x); return m }

export const range = (a: Interaction) => { const min = a.min ?? 0, max = a.max ?? Math.max(100, min + 1); return { min, max, step: a.step ?? 1, value: typeof a.value === 'number' ? a.value : (min + max) / 2 } }
export function snapped(a: Interaction, v: number): number { const { min, max, step } = range(a); v = Math.max(min, Math.min(max, v)); if (step > 0) v = Math.min(max, min + Math.round((v - min) / step) * step); return Math.round(v * 1e4) / 1e4 }
/** What follows a slider's value, as properties of its fill, its handle and its label. */
export function slid(a: Interaction, said: number, of: (id: string) => Props | undefined): [string, Props][] {
  const { min, max } = range(a), v = snapped(a, said), f = Math.round((v - min) / (max - min) * 1e4) / 1e4, out: [string, Props][] = [], arr = (x: Value | undefined): UDim2 => Array.isArray(x) ? x as UDim2 : [0, 0, 0, 0]
  if (a.fill && of(a.fill)) { const z = arr(of(a.fill)!.Size); out.push([a.fill, { Size: [f, 0, z[2], z[3]] }]) }
  if (a.handle && of(a.handle)) { const p = arr(of(a.handle)!.Position); out.push([a.handle, { Position: [f, 0, p[2], p[3]] }]) }
  if (a.label && of(a.label)) out.push([a.label, { Text: `${v}${a.suffix ?? ''}` }])
  return out
}
export const valueOf = (n: Node, live?: Live) => live?.value.get(n.id!) ?? n.interaction!.value

/** Each row of tabs: those in the same parent. */
export function tabs(roots: Node[]): Node[][] { const m = new Map<Node | null, Node[]>(); for (const { n, parent } of all(roots)) if (n.interaction?.does === 'Tab' && n.interaction.target !== undefined) m.set(parent, [...(m.get(parent) ?? []), n]); return [...m.values()] }
/** The buttons that are selected: the tab whose page shows, a switch that is on, and what opened a window that is open. */
export function chosenIn(roots: Node[], live?: Live): Set<string> {
  const out = new Set<string>(), at = byId(roots), on = (id: string | undefined) => { const n = id === undefined ? undefined : at.get(id)?.n; return !!n && (live?.open.get(n.id!) ?? shows(n)) }
  for (const { n } of at.values()) { const a = n.interaction; if (a && isButton(n) && (a.does === 'Switch' ? valueOf(n, live) === true : a.does === 'OpenClose' && on(a.target))) out.add(n.id!) }
  for (const row of tabs(roots)) { const t = row.find(t => on(t.interaction!.target)); if (t) out.add(t.id!) }
  return out
}
/** Settled trees with what has been done put in, and the parts of sliders where their value has them. */
export function arranged(roots: Node[], live?: Live): Node[] {
  const at = byId(roots), put = new Map<string, Props>(), add = (id: string, p: Props) => put.set(id, { ...put.get(id), ...p })
  for (const { n } of at.values()) if (n.interaction?.does === 'Slider') { const v = valueOf(n, live); for (const [id, p] of slid(n.interaction, typeof v === 'number' ? v : range(n.interaction).value, id => at.get(id) && { Size: get(at.get(id)!.n, 'Size'), Position: get(at.get(id)!.n, 'Position') })) add(id, p) }
  for (const [id, on] of live?.open ?? []) { const n = at.get(id)?.n; if (n) add(id, { [n.class === 'ScreenGui' ? 'Enabled' : 'Visible']: on }) }
  for (const [id, p] of live?.scroll ?? []) if (at.has(id)) add(id, { CanvasPosition: p })
  return put.size ? changed(roots, put) : roots
}
/** The same trees with these properties changed. */
export function changed(roots: Node[], put: Map<string, Props>): Node[] { const walk = (n: Node): Node => { const kids = n.children?.map(walk), p = put.get(n.id!); return !p && !(kids?.some((k, i) => k !== n.children![i])) ? n : { ...n, ...(p ? { props: { ...n.props, ...p } } : {}), ...(kids ? { children: kids } : {}) } }; return roots.map(walk) }

/** Everything that some button opens or closes, with what moves when it does: the nearest one around each motion. */
export function windows(roots: Node[], also: string[] = []): Map<string, Node[]> {
  const out = new Map<string, Node[]>(also.map(id => [id, []])); for (const { n } of all(roots)) if (n.interaction?.target !== undefined) out.set(n.interaction.target, [])
  const walk = (n: Node, in_: string | null) => { if (out.has(n.id!)) in_ = n.id!; if (n.motion && in_ && isGui(n)) out.get(in_)!.push(n); n.children?.forEach(c => walk(c, in_)) }
  roots.forEach(r => walk(r, null)); return out
}

/** What moves, or has a burst when it opens, but no button opens or closes, so a script of the game does: the element, or the nearest thing around it that starts hidden. */
export function scripted(root: Node, has: Set<string>): string[] {
  const out = new Set<string>(), walk = (n: Node, up: Node[]) => { up = [n, ...up]; if ((n.motion && isGui(n) || n.burst?.on === 'Open') && !up.some(x => has.has(x.id!))) out.add((up.find(x => (isGui(x) || x.class === 'ScreenGui') && !shows(x)) ?? (isGui(n) ? n : up[1]!)).id!); n.children?.forEach(c => walk(c, up)) }
  walk(root, []); return [...out]
}

// MARK: movement

const base: Record<string, (t: number) => number> = {
  Linear: t => t, Sine: t => 1 - Math.cos(t * Math.PI / 2), Quad: t => t ** 2, Cubic: t => t ** 3, Quart: t => t ** 4, Quint: t => t ** 5,
  Back: t => t * t * (2.70158 * t - 1.70158), Exponential: t => t <= 0 ? 0 : 2 ** (10 * t - 10), Circular: t => 1 - Math.sqrt(1 - t * t),
  Bounce: t => { let x = 1 - t; const k = x < 1 / 2.75 ? 7.5625 * x * x : x < 2 / 2.75 ? 7.5625 * (x -= 1.5 / 2.75) * x + 0.75 : x < 2.5 / 2.75 ? 7.5625 * (x -= 2.25 / 2.75) * x + 0.9375 : 7.5625 * (x -= 2.625 / 2.75) * x + 0.984375; return 1 - k },
  Elastic: t => t <= 0 ? 0 : t >= 1 ? 1 : -(2 ** (10 * t - 10)) * Math.sin((t - 1 - 0.075) * 2 * Math.PI / 0.3),
}
export function ease(t: number, style = 'Quad', direction = 'Out'): number { const f = base[style] ?? base.Quad!; t = Math.max(0, Math.min(1, t)); return direction === 'In' ? f(t) : direction === 'InOut' ? t < 0.5 ? f(2 * t) / 2 : 1 - f(2 - 2 * t) / 2 : 1 - f(1 - t) }

const CLEAR = ['BackgroundTransparency', 'TextTransparency', 'ImageTransparency'] as const
/** How much of it has come in, by where from: 0 is gone, 1 is at rest. */
export type Shares = Partial<Record<Motion['from'], number>>
/** Where something is then. It can come from one side and go to another. */
export function moved(n: Node, at: Shares): { props?: Props; scale?: number } {
  let out: { props?: Props; scale?: number } = {}; for (const [from, p] of Object.entries(at)) { const m = shifted({ ...n, props: { ...n.props, ...out.props } }, from as Motion['from'], p); out = { ...out, ...m, ...(m.scale !== undefined ? { scale: m.scale * (out.scale ?? 1) } : {}), ...(m.props ? { props: { ...out.props, ...m.props } } : {}) } } return out
}
function shifted(n: Node, from: Motion['from'], p: number): { props?: Props; scale?: number } {
  if (from === 'Scale') return { scale: 0.8 + 0.2 * p }
  if (from === 'Pop') return { scale: 0.001 + 0.999 * p }
  if (from === 'Fade') return { props: Object.fromEntries((n.class === 'CanvasGroup' ? ['GroupTransparency'] : CLEAR.filter(k => get(n, k) !== undefined)).map(k => { const r = get<number>(n, k); return [k, Math.max(0, Math.min(1, 1 + (r - 1) * p))] })) }
  const [xs, xo, ys, yo] = get<UDim2>(n, 'Position'), d = 1 - p; return { props: { Position: from === 'Left' ? [xs - d, xo, ys, yo] : from === 'Right' ? [xs + d, xo, ys, yo] : from === 'Top' ? [xs, xo, ys - d, yo] : [xs, xo, ys + d, yo] } }
}
const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
/** Part of the way from one value to another; null if there is nothing between them. */
export function between(a: Value | undefined, b: Value | undefined, t: number): Value | null {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t
  if (hex(a) && hex(b)) { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (y[i]! - v) * t))).toString(16).padStart(2, '0')).join('')}` }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && [...a, ...b].every(v => typeof v === 'number')) return (a as number[]).map((v, i) => v + ((b as number[])[i]! - v) * t)
  return null
}

/** `was` is where its parts were, when it turned round before it was done. */
interface Run { open: boolean; at: number; time: number; was?: Map<string, Shares> }
interface Glide { from: Value; to: Value; at: number; t: Timing }
const lasting = (t: Timing) => t.time + (t.delay ?? 0)
const share = (t: Timing, s: number) => { s -= t.delay ?? 0; return s < 0 ? 0 : t.time <= 0 || s >= t.time ? 1 : ease(s / t.time, t.style, t.direction) }
/** A screen being played. `resolve` gives the settled trees for what has been done; times are in seconds. */
export class Player {
  live = still()
  private runs = new Map<string, Run>()
  private glides = new Map<string, Map<string, Glide>>()
  private last = new Map<string, Props>()
  /** When each emitter was told to emit, and how many. */
  private emitted = new Map<string, { at: number; count: number }[]>()
  private resolve: (live: Live) => Node[]
  /** The popups that were opened, the last one on top, and how each window was before. */
  private stack: string[] = []
  private rest = new Map<string, boolean>()
  constructor(resolve: (live: Live) => Node[]) { this.resolve = resolve }
  private isOpen(id: string, at: Map<string, { n: Node }>) { const n = at.get(id)?.n; return this.live.open.get(id) ?? (n ? shows(n) : false) }
  open(id: string, on: boolean, now: number) {
    const trees = this.resolve(this.live), at = byId(trees); if (!at.has(id) || this.isOpen(id, at) === on && !this.runs.has(id)) return
    const parts = windows(trees).get(id) ?? [], time = Math.max(0, ...parts.map(n => lasting(going(n.motion!, on)))), run = this.runs.get(id), was = run && new Map(parts.map(n => [n.id!, this.part(run, now, n)]))
    if (!this.live.open.has(id)) this.rest.set(id, shows(at.get(id)!.n))
    this.live.open.set(id, on); this.stack = this.stack.filter(x => x !== id); if (on && on !== this.rest.get(id) && popups(trees).has(id)) this.stack.push(id)
    if (time) this.runs.set(id, { open: on, at: now, time, ...(was ? { was } : {}) }); else this.runs.delete(id)
    if (on) this.burst(trees, id, now)
    // One page at a time.
    if (on) for (const row of tabs(trees)) if (row.some(t => t.interaction!.target === id)) for (const t of row) if (t.interaction!.target !== id && this.isOpen(t.interaction!.target!, at)) this.open(t.interaction!.target!, false, now)
  }
  /** The emitters that wait for this go off. */
  private burst(trees: Node[], id: string, now: number) { for (const w of waits(trees, new Set(windows(trees).keys()))) if (w.button === id || w.window === id) this.emitted.set(w.n.id!, [...(this.emitted.get(w.n.id!) ?? []).slice(-9), { at: now + (w.n.burst!.delay ?? 0), count: w.n.burst!.count }]) }
  bursts(id: string): Emitting['bursts'] { return this.emitted.get(id) ?? [] }
  /** For a picture: the moment at which everything that this press set off shows, a little after the last of it went off. Null if it set off nothing. */
  height(press: number): number | null { const all = [...this.emitted.values()].flat().map(b => b.at).filter(at => at >= press); return all.length ? Math.max(...all) + 0.35 : null }
  /** A button is used. */
  press(id: string, now: number) {
    const trees = this.resolve(this.live), at = byId(trees), n = at.get(id)?.n, a = n?.interaction; if (!n || get(n, 'Interactable') === false) return
    this.burst(trees, id, now)
    // A menu that closes by itself has done its work, unless this only changes what is in it.
    if (a?.does !== 'Switch' && a?.does !== 'Tab') for (const m of this.menus()) for (let p = at.get(id)?.parent; p; p = at.get(p.id!)?.parent) if (p.id === m.target && id !== m.button) { this.open(m.target, false, now); break }
    if (!a) return
    if (a.does === 'Switch') this.live.value.set(id, valueOf(n, this.live) !== true)
    else if (a.target !== undefined) this.open(a.target, a.does === 'Open' || a.does === 'Tab' || a.does === 'OpenClose' && !this.isOpen(a.target, at), now)
  }
  /** The screen has another size, or another input: what is open or closed by itself there is so again, as in the script. */
  settle() { if (!this.live.open.size) return; const at = byId(this.resolve({ ...this.live, open: new Map() })); for (const [id, was] of this.rest) { const n = at.get(id)?.n; if (n && shows(n) === was) continue; this.rest.delete(id); this.live.open.delete(id); this.runs.delete(id); this.stack = this.stack.filter(x => x !== id) } }
  /** The popup in front, if a player opened one. */
  top(): string | null { return this.stack.at(-1) ?? null }
  /** The button that a gamepad's button uses now: one that shows, and with a popup open only what is in that, or what opened it. */
  shortcut(key: string): string | null {
    const top = this.top(); let out: string | null = null
    const walk = (n: Node, in_: boolean) => { if (!shows(n)) return; in_ ||= n.id === top; if (n.shortcut === key && isButton(n) && get(n, 'Interactable') !== false && (top === null || in_ || n.interaction?.does === 'OpenClose' && n.interaction.target === top)) out ??= n.id!; n.children?.forEach(c => walk(c, in_)) }
    this.resolve(this.live).forEach(r => walk(r, false)); return out
  }
  /** The menus that are open and close by themselves, each with the button for it. */
  menus(): { button: string; target: string }[] {
    const trees = this.resolve(this.live), at = byId(trees), out: { button: string; target: string }[] = [], walk = (n: Node) => { if (!shows(n)) return; const a = n.interaction; if (a?.does === 'OpenClose' && a.autoClose && a.target !== undefined && this.isOpen(a.target, at)) out.push({ button: n.id!, target: a.target }); n.children?.forEach(walk) }
    trees.forEach(walk); return out
  }
  /** A slider is held at this share of its width. */
  slide(id: string, f: number) { const n = byId(this.resolve(this.live)).get(id)?.n, a = n?.interaction; if (a?.does !== 'Slider') return; const { min, max } = range(a); this.live.value.set(id, snapped(a, min + f * (max - min))) }
  private part(r: Run, now: number, n: Node): Shares {
    const in_ = going(n.motion!, true).from, away = going(n.motion!, false).from, k = share(going(n.motion!, r.open), now - r.at), out: Shares = {}
    for (const f of new Set([in_, away])) { const a = r.was?.get(n.id!)?.[f] ?? (r.open && f === in_ ? 0 : 1), b = !r.open && f === away ? 0 : 1; out[f] = a + (b - a) * k }
    return out
  }
  /** How it is at this moment, and whether it still moves. */
  frame(now: number): { trees: Node[]; moving: boolean } {
    for (const [id, r] of this.runs) if (now - r.at >= r.time) this.runs.delete(id)
    // What is closing is still there until it has gone.
    const closing = new Map([...this.runs].filter(([, r]) => !r.open).map(([id]) => [id, true])), live = closing.size ? { ...this.live, open: new Map([...this.live.open, ...closing]) } : this.live
    let trees = this.resolve(this.live), seen = trees
    if (closing.size) { trees = this.resolve(live); const put = new Map<string, Props>(); const at = byId(trees); const chosen = byId(seen); for (const [id, { n }] of chosen) if (isButton(n) || inButton(chosen, id)) put.set(id, n.props ?? {}); for (const id of put.keys()) if (!at.has(id)) put.delete(id); trees = changed(trees, put) }
    trees = this.glide(trees, now)
    if (this.runs.size) {
      const put = new Map<string, Props>(), scales = new Map<string, number>()
      for (const [id, parts] of windows(trees)) { const r = this.runs.get(id); if (r) for (const n of parts) { const m = moved(n, this.part(r, now, n)); if (m.props) put.set(n.id!, m.props); if (m.scale !== undefined) scales.set(n.id!, m.scale) } }
      trees = scaled(changed(trees, put), scales)
    }
    return { trees, moving: this.runs.size > 0 || this.glides.size > 0 }
  }
  /** What a style changes takes the time its transition says. */
  private glide(trees: Node[], now: number): Node[] {
    const put = new Map<string, Props>(), had = this.last; this.last = new Map()
    for (const { n } of all(trees)) {
      const id = n.id!, want = n.props ?? {}, was = had.get(id); this.last.set(id, want); let g = this.glides.get(id)
      if (n.glides && was) for (const k of new Set([...Object.keys(want), ...Object.keys(was)])) {
        const bare = get({ class: n.class }, k), a = was[k] ?? bare, b = want[k] ?? bare; if (JSON.stringify(a) === JSON.stringify(b)) continue
        const t = n.glides[k] ?? n.glides['*']; if (!t || !lasting(t)) { g?.delete(k); continue }
        const run = g?.get(k), from = run ? at(run, now) : a; if (between(from, b, 0.5) === null) { g?.delete(k); continue }
        if (!g) this.glides.set(id, g = new Map()); g.set(k, { from, to: b, at: now, t })
      }
      if (g) { const p: Props = {}; for (const [k, x] of g) if (now - x.at >= lasting(x.t)) g.delete(k); else p[k] = at(x, now); if (g.size) put.set(id, p); else this.glides.delete(id) }
    }
    for (const id of this.glides.keys()) if (!this.last.has(id)) this.glides.delete(id)
    return put.size ? changed(trees, put) : trees
  }
}
const at = (g: Glide, now: number): Value => between(g.from, g.to, share(g.t, now - g.at)) ?? g.to
const inButton = (m: Map<string, { n: Node; parent: Node | null }>, id: string) => { for (let p = m.get(id)?.parent; p; p = m.get(p.id!)?.parent) if (isButton(p)) return true; return false }
function scaled(roots: Node[], by: Map<string, number>): Node[] {
  if (!by.size) return roots
  const walk = (n: Node): Node => { const kids = (n.children ?? []).map(walk), k = by.get(n.id!); if (k === undefined) return n.children ? { ...n, children: kids } : n; const i = kids.findIndex(c => c.class === 'UIScale'); if (i >= 0) kids[i] = { ...kids[i]!, props: { ...kids[i]!.props, Scale: get<number>(kids[i]!, 'Scale') * k } }; else kids.unshift({ class: 'UIScale', id: `${n.id}~open`, props: { Scale: k } }); return { ...n, children: kids } }
  return roots.map(walk)
}

// MARK: looking at what starts closed, while editing

const flag = (n: Node) => n.class === 'ScreenGui' ? 'Enabled' : 'Visible', isOff = (n: Node) => (n.class === 'ScreenGui' || isGui(n)) && !shows(n)
/** What keeps an element from showing, from the outside in: itself, or what it is in. */
function covers(at: ReturnType<typeof byId>, id: string): Node[] { const out: Node[] = []; for (let p = at.get(id); p; p = p.parent ? at.get(p.parent.id!) : undefined) if (isOff(p.n)) out.unshift(p.n); return out }
/** Settled trees as if these showed. Another tab's page makes way for theirs. */
export function peeked(roots: Node[], ids: Iterable<string>): Node[] {
  const at = byId(roots), put = new Map<string, Props>()
  for (const id of ids) for (const n of covers(at, id)) put.set(n.id!, { [flag(n)]: true })
  if (!put.size) return roots
  for (const row of tabs(roots)) { const pages = row.map(t => t.interaction!.target!); if (pages.some(p => put.has(p))) for (const p of pages) if (!put.has(p) && at.has(p)) put.set(p, { [flag(at.get(p)!.n)]: false }) }
  return changed(roots, put)
}
/** The closed window that most of a change is in, or the part of it that is closed too if all of the change is there. */
export function workedOn(before: Node[], after: Node[], roots: Node[]): string | undefined {
  const flat = (l: Node[]) => { const m = new Map<string, string>(), walk = (n: Node) => { const { children, ...own } = n; m.set(n.id!, JSON.stringify(own)); children?.forEach(walk) }; l.forEach(walk); return m }
  const was = flat(before), at = byId(roots), groups = new Map<string, string[][]>()
  for (const [id, n] of flat(after)) if (was.get(id) !== n && at.has(id)) { const c = covers(at, id).map(x => x.id!); if (c.length) groups.set(c[0]!, [...(groups.get(c[0]!) ?? []), c]) }
  const most = [...groups.values()].sort((a, b) => b.length - a.length)[0]; if (!most) return
  let k = 0; while (most.every(c => c[k] !== undefined && c[k] === most[0]![k])) k++
  return most[0]![k - 1]
}
