// What would go wrong with a screen on a device, from where everything landed.

import { painted, TOPBAR, type Area, type Box } from './layout.ts'
import type { Device } from './devices.ts'
import type { Insets } from './layout.ts'
import { malformed } from './rich.ts'
import { get, isImage, isText, prop } from './model.ts'

const cross = (a: Area, b: Area): Area => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) } }
const inside = (a: Area, b: Area, by = 1) => a.x >= b.x - by && a.y >= b.y - by && a.x + a.w <= b.x + b.w + by && a.y + a.h <= b.y + b.h + by

export function review(roots: Box[], d: Pick<Device, 'kind'> & { w: number; h: number; insets: Insets }, size: (image: string) => { w: number; h: number } | undefined): string[] {
  const has = (v: string) => !!size(v), words_: { b: Box; a: Area }[] = [], images: { b: Box; a: Area }[] = []
  const out: string[] = [], i = d.insets, touch = d.kind === 'Phone' || d.kind === 'Tablet'
  const safe = { x: i.left, y: i.top, w: d.w - i.left - i.right, h: d.h - i.top - i.bottom }, roblox = { x: i.left, y: i.top, w: TOPBAR.buttons, h: TOPBAR.height }
  const say = (b: Box, s: string) => { out.push(`${b.node.name ?? b.node.class} #${b.node.id}: ${s}`) }
  const walk = (b: Box, clip: Area, scrolled: boolean, turned: boolean) => {
    const n = b.node, r = Math.round, press = ['TextButton', 'ImageButton', 'TextBox'].includes(n.class), seen = cross(b, clip)
    turned ||= !!get<number>(n, 'Rotation')
    if (n.class !== 'ScreenGui') {
      const words = isText(n) && !!b.text?.lines.length && prop(n, 'TextTransparency', 0) < 1, matters = press || words || isImage(n) && !!get(n, 'Image')
      if (b.w < 1 || b.h < 1) { if (matters) say(b, 'it has no size, so nothing shows'); }
      else if (matters && !turned) {
        // In a scrolling frame, being out of sight is the point.
        if (!scrolled && (seen.w < 1 || seen.h < 1)) say(b, 'it is wholly out of sight')
        else if (!scrolled && !inside(b, clip) && (press || words)) say(b, `it is cut off: ${sides(b, clip)}`)
        else if (!scrolled && (press || words) && !inside(b, safe) && !(words && !press && inside(area(b), safe))) say(b, 'it reaches under the notch or home bar')
        const over = cross(press ? b : area(b), roblox); if (!scrolled && (press || words) && over.w > 2 && over.h > 2) say(b, "it is under Roblox's own buttons at the top left")
        if (touch && press && Math.min(b.w, b.h) < 32) say(b, `${r(b.w)} × ${r(b.h)} is small to tap; 44 is comfortable`)
      }
      if (words && malformed(n)) say(b, 'its RichText is not well formed, so its tags show as text')
      if (words && b.text) {
        const t = b.text, pad = area(b), fit = get(n, 'AutomaticSize') !== 'None'
        if (!fit && (t.width > pad.w + 1 || t.height > pad.h + 1) && get(n, 'TextTruncate') === 'None') say(b, `its text is ${r(t.width)} × ${r(t.height)} and has ${r(pad.w)} × ${r(pad.h)}`)
        if (t.size < 9) say(b, `its text is only ${r(t.size)} px high`)
      }
      // Text on an image is fine, as a count on an icon is. Half on it, under it, or on other text is not.
      if (!turned && !scrolled) {
        const over = (w: Area, o: Area) => { const c = cross(w, o); return c.w > 3 && c.h > 3 }
        if (isImage(n) && get(n, 'Image') && prop(n, 'ImageTransparency', 0) < 0.9) { const a = cross(fitted(b, size(get(n, 'Image'))), clip); for (const w of words_) if (over(w.a, a)) say(b, `it covers the text of ${w.b.node.name ?? w.b.node.class} #${w.b.node.id}`); images.push({ b, a }) }
        if (words && b.text) {
          const a = cross(area(b), clip), id = (o: Box) => `${o.node.name ?? o.node.class} #${o.node.id}`
          for (const w of words_) if (over(a, w.a)) say(b, `its text runs over the text of ${id(w.b)}`)
          for (const o of images) if (over(a, o.a) && !inside(a, o.a, 3)) say(b, `its text runs half over the image ${id(o.b)}`)
          words_.push({ b, a })
        }
      }
      if (isImage(n)) { const v = get<string>(n, 'Image'); if (!v) say(b, 'it has no image'); else if (!has(v)) say(b, `there is no image for ${v}`) }
    }
    const next = n.class === 'ScreenGui' ? clip : (get(n, 'ClipsDescendants') || n.class === 'CanvasGroup') && !turned ? cross(b, clip) : clip
    for (const c of painted(b)) walk(c, next, scrolled || n.class === 'ScrollingFrame', turned)
  }
  for (const r of roots) walk(r, { x: 0, y: 0, w: d.w, h: d.h }, false, false)
  return out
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
