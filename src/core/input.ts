// What a player holds, as UserInputService.PreferredInput has it: the touch controls Roblox puts on a screen, and how a
// gamepad goes from one button to the next. Measured in Studio, in playtests.

import type { Device } from './devices.ts'
import { screenArea, type Area, type Box, type Insets } from './layout.ts'
import { all, chosenIn, shows } from './live.ts'
import { get, isButton, isImage, isText, type Node } from './model.ts'

export const INPUTS = ['KeyboardAndMouse', 'Gamepad', 'Touch'] as const
export type Input = typeof INPUTS[number]
/** What is used on a device, unless something else is chosen. */
export const inputOf = (kind: Device['kind']): Input => kind === 'Phone' || kind === 'Tablet' ? 'Touch' : kind === 'Console' ? 'Gamepad' : 'KeyboardAndMouse'

// MARK: touch

export interface Controls { /** Where a finger moves the character. */ area: Area; ring: Area; knob: Area; jump: Area; big: boolean }
const about = (x: number, y: number, d: number): Area => ({ x: x - d / 2, y: y - d / 2, w: d, h: d })
/** Roblox's own touch controls, in the device's pixels. They are twice as big on a tablet. */
export function touchControls(v: { w: number; h: number; insets: Insets }): Controls {
  const a = screenArea('CoreUISafeInsets', v.w, v.h, v.insets), big = Math.min(a.w, a.h) > 500, k = big ? 2 : 1, jump = big ? 120 : 70, up = a.h > a.w, x = a.x + 66 * k, y = a.y + a.h - 56 * k
  return {
    big, ring: about(x, y, 74 * k), knob: about(x, y, 36 * k), jump: { x: a.x + a.w - jump * 1.5 + 10, y: a.y + a.h - (big ? jump * 1.75 : jump + 20), w: jump, h: jump },
    area: up ? { x: 0, y: a.y + a.h * 0.6, w: a.x + a.w, h: a.h * 0.4 } : { x: 0, y: a.y + a.h / 3, w: a.x + a.w * 0.4, h: a.h * 2 / 3 },
  }
}
/** These are in a ScreenGui with DisplayOrder 0, so what has more goes over them. */
export const overControls = (screen: Node) => get<number>(screen, 'DisplayOrder') > 0

// MARK: gamepad

export type Way = 'Up' | 'Down' | 'Left' | 'Right'
/** Something that can be selected: where it is, what shows of it, and what it is in. */
export interface Stop extends Area { id: string; seen: Area; list: string | null; window: string | null }
const cross = (a: Area, b: Area): Area => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) } }
const showing = (s: Stop) => s.seen.w > 0.5 && s.seen.h > 0.5

/** What a button opens that is not a page of tabs: the selection goes in there and stays until it closes. */
export function popups(roots: Node[]): Set<string> {
  const out = new Set<string>(), pages = new Set<string>(); for (const { n } of all(roots)) { const a = n.interaction; if (a?.target !== undefined) (a.does === 'Tab' ? pages : out).add(a.target) }
  for (const p of pages) out.delete(p); return out
}
/** The same as it is now. A menu that has no button on this screen, because there is room for all of it, is part of the screen. */
export function modals(roots: Node[]): Set<string> {
  const out = popups(roots), by = new Map<string, boolean>(), walk = (n: Node, on: boolean) => { on &&= shows(n); const a = n.interaction; if (a?.target !== undefined && (a.does === 'Open' || a.does === 'OpenClose')) by.set(a.target, !!by.get(a.target) || on || !a.autoClose); n.children?.forEach(c => walk(c, on)) }
  roots.forEach(r => walk(r, true)); for (const [id, can] of by) if (!can) out.delete(id); return out
}
/** Everything a gamepad can get to. A button that lies over another one hides it; anything else, such as a Frame that dims the screen, does not. */
export function stops(roots: Box[]): Stop[] {
  const windows = modals(roots.map(r => r.node)), found: { s: Stop; at: number; up: string[] }[] = [], covers: { a: Area; at: number; id: string; up: string[] }[] = []; let at = 0
  const walk = (b: Box, clip: Area, list: string | null, window: string | null, dead: boolean, up: string[]) => {
    const n = b.node, id = n.id!, seen = cross(b, clip); if (windows.has(id)) window = id
    if (n.class !== 'ScreenGui') {
      dead ||= get(n, 'Interactable') === false; at++
      if (get(n, 'Selectable') === true && !dead && b.w >= 1 && b.h >= 1) found.push({ s: { id, x: b.x, y: b.y, w: b.w, h: b.h, seen, list, window }, at, up })
      if (isButton(n)) covers.push({ a: seen, at, id, up })
      if (get(n, 'ClipsDescendants') || n.class === 'CanvasGroup') clip = seen
    }
    const inner = n.class === 'ScrollingFrame' ? id : list; for (const c of ordered(b)) walk(c, clip, inner, window, dead, [...up, id])
  }
  const everything = { x: -1e6, y: -1e6, w: 2e6, h: 2e6 }; for (const r of roots) walk(r, everything, null, null, false, [])
  return found.filter(f => { const x = f.s.x + f.s.w / 2, y = f.s.y + f.s.h / 2, a = f.s.seen; if (x < a.x || y < a.y || x > a.x + a.w || y > a.y + a.h) return true; return !covers.some(c => c.at > f.at && !c.up.includes(f.s.id) && x >= c.a.x && y >= c.a.y && x <= c.a.x + c.a.w && y <= c.a.y + c.a.h) }).map(f => f.s)
}
const ordered = (b: Box) => b.children.map((c, i) => ({ c, i })).sort((x, y) => get<number>(x.c.node, 'ZIndex') - get<number>(y.c.node, 'ZIndex') || x.i - y.i).map(x => x.c)
/** Where GuiService:Select() starts: the highest one, and the leftmost of those. */
export function first(from: Stop[], window: string | null = null): string | null {
  let best: Stop | null = null; for (const s of from) if (showing(s) && (window === null || s.window === window) && (!best || s.y < best.y - 0.5 || Math.abs(s.y - best.y) <= 0.5 && s.x < best.x)) best = s; return best?.id ?? null
}
/** Where the selection goes in a window that opens: its open tab, or else the first button that does not close it. */
export function entry(from: Stop[], window: string, roots: Node[]): string | null {
  const nodes = new Map([...all(roots)].map(({ n }) => [n.id!, n])), does = (s: Stop) => nodes.get(s.id)?.interaction, on = chosenIn(roots), mine = from.filter(s => s.window === window && showing(s))
  return first(mine.filter(s => on.has(s.id) && does(s)?.does === 'Tab')) ?? first(mine.filter(s => { const a = does(s); return !(a?.target === window && a.does !== 'Open') })) ?? first(mine)
}
/** The next one that way: straight ahead the nearest, and else the one least to the side. It stays if there is none. */
export function next(from: Stop[], id: string, way: Way): string {
  const s = from.find(x => x.id === id); if (!s) return id
  const across = way === 'Left' || way === 'Right', back = way === 'Left' || way === 'Up'
  const line = (a: Area): [number, number, number, number] => { const [p, z, q, y] = across ? [a.x, a.w, a.y, a.h] : [a.y, a.h, a.x, a.w]; return back ? [-p - z, -p, q, q + y] : [p, p + z, q, q + y] }
  const outer = new Set<string | null>([null]); for (let l = s.list; l !== null && !outer.has(l); l = from.find(x => x.id === l)?.list ?? null) outer.add(l)
  // What is in a list is reached by way of the list, and from there also what is scrolled out of sight.
  const all_ = from.filter(o => o !== s && o.window === s.window && (showing(o) || o.list !== null && o.list === s.list)), others = all_.filter(o => outer.has(o.list) || !from.some(x => x.id === o.list)), within = all_.filter(o => o.list === s.id && showing(o)); if (within.length) return first(within)!
  const [a0, a1, a2, a3] = line(s); let best: { id: string; v: [number, number, number] } | null = null
  for (const o of others) { const [b0, , b2, b3] = line(o); if (b0 <= (a0 + a1) / 2) continue; const ahead = b3 > a2 && a3 > b2, v: [number, number, number] = ahead ? [0, b0 - a1, 0] : [1, Math.abs(b2 + b3 - a2 - a3) / 2, b0 - a1]; if (!best || v[0] - best.v[0] < 0 || v[0] === best.v[0] && (v[1] < best.v[1] - 1e-6 || Math.abs(v[1] - best.v[1]) <= 1e-6 && v[2] < best.v[2])) best = { id: o.id, v } }
  return best?.id ?? id
}
/** What is selected while it plays, and where that goes when a window opens or closes, as the exported script does it. */
export class Selection {
  at: string | null = null
  private open = new Set<string>()
  private from = new Map<string, string>()
  /** Look at what shows now. `live` says whether a window is still open, also while it goes. */
  settle(from: Stop[], live: (id: string) => boolean, windows: Set<string>, roots: Node[]) {
    for (const w of windows) {
      const on = live(w); if (on === this.open.has(w)) continue
      if (on) { const f = this.at && entry(from, w, roots); if (this.at && !f) continue; this.open.add(w); if (f) { this.from.set(w, this.at!); this.at = f } }
      else { this.open.delete(w); const back = this.from.get(w); this.from.delete(w); if (back !== undefined && (this.at === null || !from.some(s => s.id === this.at) || from.find(s => s.id === this.at)!.window === w)) this.at = back }
    }
  }
  /** A direction. Without a selection yet, it starts one. */
  go(from: Stop[], way: Way) { this.at = this.at !== null && from.some(s => s.id === this.at) ? next(from, this.at, way) : first(from) }
}
/** How far a list has to scroll to show what is selected in it, in the device's pixels. */
export function reveal(list: Box, s: Area): [number, number] {
  const by = (a: number, z: number, b: number, y: number) => b < a ? b - a : b + y > a + z ? Math.min(b + y - a - z, b - a) : 0; return [by(list.x, list.w, s.x, s.w), by(list.y, list.h, s.y, s.h)]
}
/** What a player sees as things: a panel, a bar, an icon, some words. Not what is in one, nor the empty frames around them. `words` is where a text's letters are. */
export function things(root: Box, clip: Area, words: (b: Box) => Area = b => b): { b: Box; a: Area }[] {
  const out: { b: Box; a: Area }[] = [], walk = (b: Box, clip: Area) => {
    const n = b.node, solid = n.class !== 'ScreenGui' && (get<number>(n, 'BackgroundTransparency') < 0.95 || isButton(n) || isImage(n) && !!get(n, 'Image')), said = isText(n) && !!b.text?.lines.some(l => l.text.trim())
    const a = cross(solid ? b : said ? words(b) : b, clip); if ((solid || said) && a.w >= 1 && a.h >= 1) return void out.push({ b, a })
    const c = n.class !== 'ScreenGui' && get(n, 'ClipsDescendants') ? cross(b, clip) : clip; b.children.forEach(x => walk(x, c))
  }
  walk(root, clip); return out
}
/** For the check: what a finger or a gamepad gets wrong with this screen. */
export function trouble(roots: Box[], v: { w: number; h: number; insets: Insets }, input: Input, words?: (b: Box) => Area): string[] {
  const out: string[] = [], name = (b: Box) => `${b.node.name ?? b.node.class} #${b.node.id}`
  const buttons: { b: Box; a: Area }[] = [], walk = (b: Box, clip: Area, list: boolean) => { const a = cross(b, clip); if (isButton(b.node) && !list && get(b.node, 'Interactable') !== false && a.w >= 1 && a.h >= 1) buttons.push({ b, a }); const c = b.node.class !== 'ScreenGui' && get(b.node, 'ClipsDescendants') ? a : clip; b.children.forEach(x => walk(x, c, list || b.node.class === 'ScrollingFrame')) }
  if (input === 'Touch') {
    const c = touchControls(v), top = roots.filter(r => overControls(r.node))
    // With a window over them, or one that fills the screen, no one is moving about.
    const covered = (a: Area) => { const hides = (b: Box): boolean => b.node.class !== 'ScreenGui' && get<number>(b.node, 'BackgroundTransparency') < 0.95 && cross(b, a).w >= a.w - 1 && cross(b, a).h >= a.h - 1 || b.children.some(hides); return top.some(hides) }
    for (const r of roots) walk(r, { x: 0, y: 0, w: v.w, h: v.h }, false)
    // What is only looked at is no better there, unless a window brings it over them.
    for (const r of roots) if (!overControls(r.node)) for (const t of things(r, { x: 0, y: 0, w: v.w, h: v.h }, words)) if (!buttons.some(x => x.b === t.b)) buttons.push(t)
    for (const { b, a } of buttons) {
      if (a.w > v.w * 0.7 && a.h > v.h * 0.7) continue
      const j = cross(a, c.jump), s = cross(a, c.ring); if (j.w > 4 && j.h > 4 && !covered(c.jump)) out.push(`${name(b)}: it is where the jump button is on a touch screen`)
      if (s.w > 4 && s.h > 4 && !covered(c.ring)) out.push(`${name(b)}: it is where the thumbstick is on a touch screen`)
    }
  } else if (input === 'Gamepad') {
    const all_ = stops(roots), wide = (s: Area) => s.w >= v.w * 0.9 && s.h >= v.h * 0.9, groups = new Map<string | null, Stop[]>(); for (const s of all_) groups.set(s.window, [...groups.get(s.window) ?? [], s])
    const names = new Map<string, Box>(), index = (b: Box) => { names.set(b.node.id!, b); b.children.forEach(index) }; roots.forEach(index)
    for (const s of all_) if (wide(s) && isButton(names.get(s.id)!.node)) out.push(`${name(names.get(s.id)!)}: a gamepad selects it, though it fills the screen; set its Selectable to false`)
    for (const [w, some] of groups) {
      // Behind an open popup, nothing should be reached.
      if (w === null && groups.size > 1) continue
      const keys = new Map<string, Box>(); for (const s of some) { const b = names.get(s.id)!, k = b.node.shortcut, had = k && keys.get(k); if (had) out.push(`${name(b)}: its shortcut ${k} is also that of ${name(had)}, and only one of them gets it`); else if (k) keys.set(k, b) }
      const start = first(some); if (!start) continue
      const got = new Set([start]); for (const id of got) for (const way of ['Up', 'Down', 'Left', 'Right'] as const) got.add(next(all_, id, way))
      for (const s of some) if (!got.has(s.id) && !wide(s) && !names.get(s.id)!.node.shortcut && isButton(names.get(s.id)!.node)) out.push(`${name(names.get(s.id)!)}: a gamepad does not get to it from the other buttons`)
    }
  }
  return out
}
