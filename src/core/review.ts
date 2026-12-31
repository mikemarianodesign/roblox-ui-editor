// What would go wrong with a screen on a device, from where everything landed.

import { painted, screenArea, TOPBAR, type Area, type Box } from './layout.ts'
import type { Device } from './devices.ts'
import type { Insets } from './layout.ts'
import { overControls, things, trouble, type Input } from './input.ts'
import { malformed } from './rich.ts'
import { waits } from './particles.ts'
import { get, isEmitter, isImage, isText, prop, type Node } from './model.ts'

const cross = (a: Area, b: Area): Area => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) } }
const inside = (a: Area, b: Area, by = 1) => a.x >= b.x - by && a.y >= b.y - by && a.x + a.w <= b.x + b.w + by && a.y + a.h <= b.y + b.h + by

/** `at` is how many covers there were when it was drawn: those after it lie over it. */
interface Drawn { b: Box; a: Area; at: number }
const has_ = (n: Node | undefined, x: Node): boolean => !!n && (n === x || !!n.children?.some(c => has_(c, x)))
/** Text smaller than this is hard to read there: a big screen is looked at from further away. */
const readable = (kind: Device['kind'], h: number) => kind === 'Console' ? 20 : kind === 'Computer' ? Math.max(11, Math.round(h * 0.014)) : 10

export function review(roots: Box[], d: Pick<Device, 'kind'> & { w: number; h: number; insets: Insets; input?: Input }, size: (image: string) => { w: number; h: number } | undefined): string[] {
  const has = (v: string) => !!size(v), words_: Drawn[] = [], images: Drawn[] = [], covers: Area[] = []
  const out: string[] = [], i = d.insets, touch = d.kind === 'Phone' || d.kind === 'Tablet'
  const safe = { x: i.left, y: i.top, w: d.w - i.left - i.right, h: d.h - i.top - i.bottom }, open = { ...safe, y: safe.y + TOPBAR.height, h: safe.h - TOPBAR.height }, roblox = { x: i.left, y: i.top, w: TOPBAR.buttons, h: TOPBAR.height }
  const say = (b: Box, s: string) => { out.push(`${b.node.name ?? b.node.class} #${b.node.id}: ${s}`) }
  const walk = (b: Box, clip: Area, scrolled: boolean, turned: boolean) => {
    const n = b.node, r = Math.round, press = ['TextButton', 'ImageButton', 'TextBox'].includes(n.class), seen = cross(b, clip)
    turned ||= !!get<number>(n, 'Rotation')
    if (n.class !== 'ScreenGui') {
      const words = isText(n) && !!b.text?.lines.some(l => l.text.trim()) && prop(n, 'TextTransparency', 0) < 1, image_ = isImage(n) && !!get(n, 'Image'), backdrop = press && !words && !image_ && inside(open, b), matters = press && !backdrop || words || image_
      if (b.w < 1 || b.h < 1) { if (matters) say(b, 'it has no size, so nothing shows'); }
      else if (matters && !turned) {
        // In a scrolling frame, being out of sight is the point.
        if (!scrolled && (seen.w < 1 || seen.h < 1)) say(b, 'it is wholly out of sight')
        else if (!scrolled && !inside(b, clip) && (press || words)) say(b, `it is cut off: ${sides(b, clip)}`)
        else if (!scrolled && (press || words) && !inside(b, safe) && !(words && !press && inside(area(b), safe))) say(b, 'it reaches under the notch or home bar')
        const over = cross(press ? b : area(b), roblox); if (!scrolled && matters && (press || words) && over.w > 2 && over.h > 2) say(b, "it is under Roblox's own buttons at the top left")
        if (touch && press && Math.min(b.w, b.h) < 32) say(b, `${r(b.w)} × ${r(b.h)} is small to tap; 44 is comfortable`)
      }
      // Measured in Studio: its tap area shrinks too, and a finger near the edge is outside it when it lifts.
      if (press && n.class !== 'TextBox' && n.children?.some(c => c.shrinks)) say(b, 'its own UIScale shrinks it on :Press, so taps near its edge are lost; put the UIScale in a Face inside it')
      if (words && malformed(n)) say(b, 'its RichText is not well formed, so its tags show as text')
      if (words && b.text) {
        const t = b.text, pad = area(b), fit = get(n, 'AutomaticSize') !== 'None'
        if (!fit && (t.width > pad.w + 1 || t.height > pad.h + 1) && get(n, 'TextTruncate') === 'None') say(b, `its text is ${r(t.width)} × ${r(t.height)} and has ${r(pad.w)} × ${r(pad.h)}`)
        const min = readable(d.kind, d.h); if (r(t.size) < min) say(b, `its text is ${r(t.size)} px, small to read here; ${min} or more is better`)
      }
      // Text on an image is fine, as a count on an icon is. Half on it, under it, or on other text is not.
      if (!turned && !scrolled) {
        // What lies under a panel or a dimmed screen is meant to be there, and is not seen through it.
        const over = (w: Drawn, o: Area) => { const c = cross(w.a, o); return c.w > 3 && c.h > 3 && !covers.slice(w.at).some(v => inside(c, v)) }
        if (isImage(n) && get(n, 'Image') && prop(n, 'ImageTransparency', 0) < 0.9) { const a = cross(fitted(b, size(get(n, 'Image'))), clip); for (const w of words_) if (over(w, a)) say(b, `it covers the text of ${w.b.node.name ?? w.b.node.class} #${w.b.node.id}`) }
        if (words && b.text) {
          const a = cross(area(b), clip), id = (o: Box) => `${o.node.name ?? o.node.class} #${o.node.id}`
          for (const w of words_) if (over(w, a)) say(b, `its text runs over the text of ${id(w.b)}`)
          for (const o of images) if (over(o, a) && !inside(a, o.a, 3)) say(b, `its text runs half over the image ${id(o.b)}`)
        }
        // After that, as its own background is under it and over the rest.
        const clear = get<number>(n, 'BackgroundTransparency'); if (clear < 0.1 || clear < 0.95 && inside(open, b)) covers.push(cross(b, clip))
        if (isImage(n) && get(n, 'Image') && prop(n, 'ImageTransparency', 0) < 0.9) images.push({ b, a: cross(fitted(b, size(get(n, 'Image'))), clip), at: covers.length })
        if (words && b.text) words_.push({ b, a: cross(area(b), clip), at: covers.length })
      }
      for (const e of (n.children ?? []).filter(isEmitter)) { const v = get<string>(e, 'TextureContent'), at = `${e.name ?? e.class} #${e.id} in it`; if (!v) say(b, `${at} has no TextureContent, so its particles do not show`); else if (!has(v)) say(b, `${at}: there is no image for ${v}`) }
      if (isImage(n)) { const v = get<string>(n, 'Image'); if (!v) say(b, 'it has no image'); else if (!has(v)) say(b, `there is no image for ${v}`) }
    }
    const next = n.class === 'ScreenGui' ? clip : (get(n, 'ClipsDescendants') || n.class === 'CanvasGroup') && !turned ? cross(b, clip) : clip
    for (const c of painted(b)) walk(c, next, scrolled || n.class === 'ScrollingFrame', turned)
  }
  for (const r of roots) walk(r, { x: 0, y: 0, w: d.w, h: d.h }, false, false)
  // A ScreenGui for the top bar is only as high as that, and nothing stops what is in it from sticking out.
  for (const r of roots) if (get(r.node, 'ScreenInsets') === 'TopbarSafeInsets') for (const { b, a } of things(r, { x: 0, y: 0, w: d.w, h: d.h }, area)) if (!inside(a, r)) say(b, `it sticks out of the top bar, which has ${Math.round(r.w)} × ${Math.round(r.h)} here: ${sides(a, r)}`)
  // Roblox's own buttons are not in the middle of the strip, and next to them a few pixels show.
  for (const r of roots) if (get(r.node, 'ScreenInsets') === 'TopbarSafeInsets') { const off = things(r, { x: 0, y: 0, w: d.w, h: d.h }, area).filter(({ a }) => a.h >= 30 && a.h <= 46).map(({ b, a }) => ({ b, by: Math.round(a.y + a.h / 2 - r.y - TOPBAR.middle) })).find(o => Math.abs(o.by) > 2); if (off) say(off.b, `it is ${Math.abs(off.by)} px ${off.by < 0 ? 'higher' : 'lower'} than Roblox's buttons beside it, whose middle is ${TOPBAR.middle} px from the top`) }
  if (d.input) {
    out.push(...trouble(roots, d, d.input, area))
    const nodes = roots.map(r => r.node), up = new Map<string, Node>(), walk = (n: Node) => { up.set(n.id!, n); n.children?.forEach(walk) }; nodes.forEach(walk)
    for (const w of waits(nodes, new Set())) if (w.n.burst!.on === 'Press') {
      const say = (s: string) => out.push(`${w.n.name ?? w.n.class} #${w.n.id}: ${s}`), b = up.get(w.button ?? ""), a = b?.interaction
      if (!w.button) say('its burst waits for a button, and it is in none: give burst a button')
      // Particles go when what they are in does.
      else if (a?.target && (a.does === 'Close' || a.does === 'OpenClose') && has_(up.get(a.target), w.n)) say(`${b!.name ?? b!.class} closes the window it is in, which takes the particles with it: put it in something that stays`)
    }
  }
  return out
}
/** Not wrong, but easy to miss: what a list has further down. */
export function scrolls(roots: Box[]): string[] {
  const walk = (b: Box): string[] => { const c = b.canvas, more = c ? ([[c.h - b.h - c.y, 'below'], [c.w - b.w - c.x, 'to the right']] as const).filter(([n]) => n > 1).map(([n, at]) => `${Math.round(n)} px ${at}`) : []; return [...(more.length ? [`${b.node.name ?? b.node.class} #${b.node.id}: ${more.join(' and ')}`] : []), ...b.children.flatMap(walk)] }
  return roots.flatMap(walk)
}
/** Small things right under a top bar with nothing in it, on a phone held sideways, where height is short. */
export function topbar(roots: Box[], d: Pick<Device, 'kind'> & { w: number; h: number; insets: Insets }): string | null {
  if (d.kind !== 'Phone' || d.h > d.w || roots.some(r => overControls(r.node)) || roots.some(r => get(r.node, 'ScreenInsets') === 'TopbarSafeInsets' && r.children.length)) return null
  const free = screenArea('TopbarSafeInsets', d.w, d.h, d.insets), small = roots.flatMap(r => things(r, { x: 0, y: 0, w: d.w, h: d.h }, area)).filter(({ a }) => a.h <= 48 && a.w <= free.w * 0.4 && a.y >= free.y + free.h - 1 && a.y < free.y + free.h + 24)
  return small.length ? `The top bar is free here, ${Math.round(free.w)} × ${free.h} beside Roblox's buttons. ${small.slice(0, 5).map(({ b }) => `${b.node.name ?? b.node.class} #${b.node.id}`).join(', ')} could go in it, in a ScreenGui with ScreenInsets TopbarSafeInsets (see guide, layout).` : null
}
/** The same thing said of many, said once. */
export function grouped(problems: string[]): string[] {
  const by = new Map<string, string[]>(); for (const p of problems) { const m = /^(.*? #[\w/~-]+): ([\s\S]*)$/.exec(p); if (!m) by.set(p, []); else by.set(m[2]!, [...by.get(m[2]!) ?? [], m[1]!]) }
  return [...by].map(([what, who]) => !who.length ? what : who.length === 1 ? `${who[0]}: ${what}` : `${who.length} elements (${who.slice(0, 6).join(', ')}${who.length > 6 ? ', …' : ''}): ${what}`)
}
/** Where the words are: their own size, placed as they are aligned. */
function area(b: Box): Area {
  if (!b.text) return b
  const p = b.node.children?.find(c => c.class === 'UIPadding'), z = [0, 0], u = (k: string, of: number) => { const v = prop(p, k, z) as number[]; return v[0]! * of + v[1]! * b.k }
  const l = u('PaddingLeft', b.w), t = u('PaddingTop', b.h), w = b.w - l - u('PaddingRight', b.w), h = b.h - t - u('PaddingBottom', b.h)
  if (b.text.width > w || b.text.height > h) return { x: b.x + l, y: b.y + t, w, h }
  const fx = { Left: 0, Center: 0.5, Right: 1 }[get<string>(b.node, 'TextXAlignment')] ?? 0.5, fy = { Top: 0, Center: 0.5, Bottom: 1 }[get<string>(b.node, 'TextYAlignment')] ?? 0.5
  return { x: b.x + l + (w - b.text.width) * fx, y: b.y + t + (h - b.text.height) * fy, w: b.text.width, h: b.text.height }
}

/** Where the image itself is: with Fit it leaves room at its sides. */
function fitted(b: Box, s: { w: number; h: number } | undefined): Area {
  if (!s || get(b.node, 'ScaleType') !== 'Fit') return b
  const k = Math.min(b.w / s.w, b.h / s.h), w = s.w * k, h = s.h * k; return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }
}
/** Where one thing sticks out of another, and by how much. */
function sides(b: { x: number; y: number; w: number; h: number }, c: { x: number; y: number; w: number; h: number }): string {
  const by: [string, number][] = [['top', c.y - b.y], ['bottom', b.y + b.h - c.y - c.h], ['left', c.x - b.x], ['right', b.x + b.w - c.x - c.w]]
  return by.filter(([, n]) => n >= 0.5).map(([side, n]) => `${Math.round(n)} px past the ${side}`).join(', ')
}
