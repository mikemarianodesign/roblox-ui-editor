// Draws a laid-out screen on a canvas, to look as it does in the engine.

import type { Box } from '../core/layout.ts'
import { painted, type Line } from '../core/layout.ts'
import { child, CORNERS, get, isEmitter, isImage, isModifier, isText, prop, type ColorSeq, type Node, type NumberSeq, type UDim, type UDim2, type Vec2 } from '../core/model.ts'
import { rgb } from '../core/export.ts'
import { grid, particles, tone, type Emitting } from '../core/particles.ts'
import { fontsOf, type RunStroke } from '../core/rich.ts'
import { cssFont, face, growth, hasFont } from './fonts.ts'

type Ctx = CanvasRenderingContext2D
export type Images = Map<string, HTMLImageElement>
const GRAY = '#a3a2a5'

/** A layer the size of what is drawn on it, not of the whole canvas: a screen has dozens. */
interface Layer { el: HTMLCanvasElement; x: number; y: number; w: number; h: number; kept: boolean }
/** Canvases are used again: making dozens a frame stalls the browser when it clears them away. */
const spare: HTMLCanvasElement[] = []
function sheet(w: number, h: number): Ctx {
  const W = Math.ceil(w / 64) * 64, H = Math.ceil(h / 64) * 64, i = spare.findIndex(s => s.width === W && s.height === H), el = i >= 0 ? spare.splice(i, 1)[0]! : document.createElement('canvas')
  if (i < 0) { el.width = W; el.height = H }
  const c = el.getContext('2d')!; c.reset(); return c
}
const done = (el: HTMLCanvasElement) => { spare.push(el); if (spare.length > 60) spare.shift() }
/** Finished layers, by everything that went into them. Most of a screen is the same from one frame to the next. */
const kept = new Map<string, Layer & { used: number }>()
let frame = 0
function forget() { frame++; for (const [k, l] of kept) if (l.used < frame - 1) { kept.delete(k); done(l.el) } }
/** `is` names the layer when what it shows depends only on its own element; without it, it is drawn every time. */
function layer(ctx: Ctx, b: Box, draw: (c: Ctx) => void, is?: string): Layer | null {
  let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h
  if (b.text) { const w = Math.max(0, b.text.width - b.w), h = Math.max(0, b.text.height - b.h); x0 -= w; x1 += w; y0 -= h; y1 += h }
  const thick = reach(b)
  const m = ctx.getTransform(), p = [[x0 - thick, y0 - thick], [x1 + thick, y0 - thick], [x0 - thick, y1 + thick], [x1 + thick, y1 + thick]].map(([x, y]) => m.transformPoint({ x: x!, y: y! }))
  const l = Math.max(0, Math.floor(Math.min(...p.map(q => q.x)))), t = Math.max(0, Math.floor(Math.min(...p.map(q => q.y))))
  const w = Math.min(ctx.canvas.width, Math.ceil(Math.max(...p.map(q => q.x)))) - l, h = Math.min(ctx.canvas.height, Math.ceil(Math.max(...p.map(q => q.y)))) - t
  if (!(w > 0 && h > 0)) return null
  const n = b.node, k = is && [is, l === 0 || t === 0 || l + w === ctx.canvas.width || t + h === ctx.canvas.height ? `${l},${t}` : '', w, h, m.a, m.b, m.c, m.d, (m.a * b.x + m.c * b.y + m.e - l).toFixed(2), (m.b * b.x + m.d * b.y + m.f - t).toFixed(2), b.w.toFixed(2), b.h.toFixed(2), b.k, b.text?.size, b.text?.lines.map(x => x.text).join('\n'), b.text && fontsOf(n).map(hasFont), n.class, JSON.stringify(n.props), JSON.stringify(n.children?.filter(isModifier))].join('|')
  const have = k && kept.get(k)
  if (have) { have.used = frame; have.x = l; have.y = t; return have }
  const c = sheet(w, h); c.setTransform(new DOMMatrix([1, 0, 0, 1, -l, -t]).multiply(m)); draw(c)
  const made = { el: c.canvas, x: l, y: t, w, h, kept: !!k }
  if (k) kept.set(k, { ...made, used: frame })
  return made
}
const stamp = (ctx: Ctx, l: Layer | null, alpha = 1) => { if (!l) return; if (alpha > 0) { ctx.save(); ctx.resetTransform(); ctx.globalAlpha = alpha; ctx.drawImage(l.el, 0, 0, l.w, l.h, l.x, l.y, l.w, l.h); ctx.restore() } if (!l.kept) done(l.el) }

const mods = (n: Node, cls: string) => (n.children ?? []).filter(c => c.class === cls && prop(c, 'Enabled', true))
const gradientOf = (n: Node) => mods(n, 'UIGradient')[0]
const short = (b: Box) => Math.min(b.w, b.h)
const udim = (u: UDim, of: number, k: number) => u[0] * of + u[1] * k
/** How far what an element draws can come out of its box. */
function reach(b: Box): number {
  let out = 0
  for (const s of mods(b.node, 'UIStroke')) { const t = prop(s, 'Thickness', 1), o = prop<UDim>(s, 'BorderOffset', [0, 0]); out = Math.max(out, (prop(s, 'StrokeSizingMode', 'FixedSize') === 'ScaledSize' ? t * Math.max(short(b), b.text?.size ?? 0) : t * b.k) * 2 + Math.max(0, udim(o, short(b), b.k))) }
  for (const s of mods(b.node, 'UIShadow')) { const g = cast(s, b); out = Math.max(out, Math.max(Math.abs(g.dx), Math.abs(g.dy)) + Math.max(0, g.sx, g.sy) + g.blur * 1.5) }
  for (const l of b.text?.lines ?? []) for (const p of l.parts) if (p.look.stroke) out = Math.max(out, 2 * thickness(p.look.stroke, b))
  return out + 2 + (b.text ? Math.max(b.text.size, ...b.text.lines.map(l => l.size)) / 2 : 0)
}

/** Top left, top right, bottom right, bottom left. None is more than half the shorter side. */
function radii(b: Box): number[] {
  const c = child(b.node, 'UICorner'); if (!c) return [0, 0, 0, 0]
  return CORNERS.map(k => Math.max(0, Math.min(udim(get<UDim>(c, k), short(b), b.k), short(b) / 2)))
}
type Join = 'Round' | 'Bevel' | 'Miter'
/** The element's outline, moved outward by `grow`. A square corner is joined as asked, which rounds it by `joined`; a round one stays round. */
function outline(ctx: Ctx, b: Box, grow = 0, join: Join = 'Miter', joined = grow) {
  const w = b.w + 2 * grow, h = b.h + 2 * grow, x = b.x - grow, y = b.y - grow; if (w <= 0 || h <= 0) return
  const most = Math.min(w, h) / 2, from = radii(b), r = from.map(v => Math.min(most, v > 0 ? Math.max(0, v + grow) : join === 'Miter' ? 0 : Math.max(0, joined))) as [number, number, number, number]
  if (join !== 'Bevel' || joined <= 0 || from.every(v => v > 0)) return ctx.roundRect(x, y, w, h, r)
  const turn = (i: number, cx: number, cy: number, tx: number, ty: number) => from[i]! > 0 ? ctx.arcTo(cx, cy, tx, ty, r[i]!) : ctx.lineTo(tx, ty)
  ctx.moveTo(x + r[0], y); ctx.lineTo(x + w - r[1], y); turn(1, x + w, y, x + w, y + r[1]); ctx.lineTo(x + w, y + h - r[2]); turn(2, x + w, y + h, x + w - r[2], y + h)
  ctx.lineTo(x + r[3], y + h); turn(3, x, y + h, x, y + h - r[3]); ctx.lineTo(x, y + r[0]); turn(0, x, y, x + r[0], y); ctx.closePath()
}
function shape(ctx: Ctx, b: Box) { ctx.beginPath(); outline(ctx, b) }

/** Colours are mixed as light, not as sRGB numbers. A canvas does the second, so the way between is filled in. */
function linear(stops: ColorSeq): [number, string][] {
  const out: [number, string][] = [], to = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, from = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
  stops.forEach(([t, c], i) => {
    out.push([t, c])
    const next = stops[i + 1]; if (!next || next[1] === c) return
    const p = rgb(c).map(to), q = rgb(next[1]).map(to)
    for (let k = 1; k < 24; k++) { const f = (k / 24) ** 2, g = k < 12 ? 2 * f : 1 - 2 * (1 - k / 24) ** 2; out.push([t + (next[0] - t) * g, `rgb(${p.map((v, j) => 255 * from(v + (q[j]! - v) * g)).join(' ')})`]) }
  })
  return out
}

/** Stops for a gradient that goes on past its end: over and over, or there and back. */
function tiled<T>(stops: [number, T][], from: number, to: number, mirror: boolean): [number, T][] {
  const out: [number, T][] = []
  for (let i = from; i < to; i++) for (const [t, v] of mirror && i % 2 ? [...stops].reverse().map(([t, v]) => [1 - t, v] as [number, T]) : stops) out.push([(i + t - from) / (to - from), v])
  return out
}
/** A UIGradient multiplies what it is on, colour and alpha. Drawn over a layer that holds only that. */
function applyGradient(c: Ctx, g: Node, b: Pick<Box, 'x' | 'y' | 'w' | 'h'>) {
  const colors = prop<ColorSeq>(g, 'Color', [[0, '#ffffff'], [1, '#ffffff']]) as ColorSeq, alphas = prop<NumberSeq>(g, 'Transparency', [[0, 0], [1, 0]]) as NumberSeq
  const a = prop(g, 'Rotation', 0) * Math.PI / 180, off = prop<Vec2>(g, 'Offset', [0, 0]), type = prop(g, 'Type', 'Linear'), tile = prop(g, 'TileMode', 'Clamp'), scale = Math.max(0.001, prop(g, 'Scale', 1))
  // A line runs from the middle to where that direction meets the edge, so past there a corner is flat.
  const half = scale * Math.min(b.w / 2 / Math.max(1e-9, Math.abs(Math.cos(a))), b.h / 2 / Math.max(1e-9, Math.abs(Math.sin(a))))
  const cx = b.x + b.w / 2 + off[0] * b.w, cy = b.y + b.h / 2 + off[1] * b.h, dx = Math.cos(a) * half, dy = Math.sin(a) * half
  // Tiles enough to cover the element wherever the middle is, up to where they are too fine to see.
  const times = tile === 'Clamp' ? 0 : Math.min(60, Math.ceil((1.5 + 2 * Math.hypot(...off)) / scale) + 1)
  const over = (mode: GlobalCompositeOperation, stops: [number, string][]) => {
    const n0 = type === 'Linear' ? -times : 0, n1 = Math.max(1, times + 1), all = times ? tiled(stops, n0, n1, tile === 'Mirror') : stops
    c.save(); c.globalCompositeOperation = mode
    let f: CanvasGradient, set = all
    if (type === 'Conical') {
      const turn = Math.min(1, scale); f = c.createConicGradient(a, cx, cy)
      set = tile === 'Clamp' ? stops.map(([t, s]) => [t * turn, s]) : tiled(stops, 0, Math.ceil(1 / turn), tile === 'Mirror').map(([t, s]) => [t * turn * Math.ceil(1 / turn), s])
      // What goes past a full turn is cut there.
      set = set.filter(([t]) => t <= 1)
    } else if (type === 'Linear') { const lx = 2 * dx, ly = 2 * dy; f = times ? c.createLinearGradient(cx - dx + n0 * lx, cy - dy + n0 * ly, cx - dx + n1 * lx, cy - dy + n1 * ly) : c.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy) }
    else {
      const round = (b.w + b.h) / 4, m = times ? n1 : 1
      c.translate(cx, cy); if (type === 'Elliptical') { c.rotate(a); c.scale(Math.max(1e-6, b.w / 2 * scale), Math.max(1e-6, b.h / 2 * scale)) } else c.scale(Math.max(1e-6, round * scale), Math.max(1e-6, round * scale))
      f = c.createRadialGradient(0, 0, 0, 0, 0, m)
    }
    for (const [t, s] of set) f.addColorStop(Math.max(0, Math.min(1, t)), s)
    c.fillStyle = f
    // The whole layer, whatever way it is turned.
    const m = c.getTransform().inverse(), W = c.canvas.width, H = c.canvas.height, p = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => m.transformPoint({ x: x!, y: y! }))
    c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath(); c.fill(); c.restore()
  }
  const held = sheet(c.canvas.width, c.canvas.height).canvas
  held.getContext('2d')!.drawImage(c.canvas, 0, 0)
  // Multiplying leaves a pale fringe where an edge is part see-through, so make those solid first; the mask puts the edge back.
  c.save(); c.resetTransform(); for (let i = 0; i < 4; i++) c.drawImage(c.canvas, 0, 0); c.restore()
  over('multiply', linear(colors))
  c.save(); c.resetTransform(); c.globalCompositeOperation = 'destination-in'; c.drawImage(held, 0, 0); c.restore(); done(held)
  if (alphas.some(([, v]) => v > 0)) over('destination-in', alphas.map(([t, v]) => [t, `rgba(0,0,0,${1 - v})`]))
}

const part = (ctx: Ctx, b: Box, alpha: number, gradient: Node | undefined, draw: (c: Ctx) => void, is: string, over: Pick<Box, 'x' | 'y' | 'w' | 'h'> = b) => {
  if (alpha <= 0) return
  if (!gradient && alpha === 1) { ctx.save(); draw(ctx); return ctx.restore() }
  stamp(ctx, layer(ctx, b, c => { draw(c); if (gradient) applyGradient(c, gradient, over) }, is), alpha)
}

/** Scaled, a stroke goes by the label's TextSize, not by the run's own. */
const thickness = (s: Pick<RunStroke, 'thickness' | 'scaled'>, b: Box) => s.thickness * (s.scaled ? b.text!.size : b.k)
/** Set a run, grown if its bold has to be made; or outline it, this wide. */
function set(c: Ctx, p: Line['parts'][number], x: number, y: number, outline?: number) {
  const more = growth(p.font, p.size); x += more / 2; y -= more / 2
  if (outline !== undefined) { c.lineWidth = outline + more; return c.strokeText(p.text, x, y) }
  c.fillText(p.text, x, y); if (more) { c.save(); c.strokeStyle = c.fillStyle; c.lineWidth = more; c.lineJoin = 'miter'; c.miterLimit = 2; c.strokeText(p.text, x, y); c.restore() }
}
/** Goes through the runs of a label where they are set, with the baseline they share. */
function letters(c: Ctx, b: Box, each: (p: Line['parts'][number], x: number, y: number, top: number) => void) {
  const t = b.text!, n = b.node, lh = prop(n, 'LineHeight', 1)
  const p = child(n, 'UIPadding'), z: UDim = [0, 0], u = (k: string, of: number) => udim(prop<UDim>(p, k, z) as UDim, of, b.k)
  const x = b.x + u('PaddingLeft', b.w), y = b.y + u('PaddingTop', b.h), w = b.w - u('PaddingLeft', b.w) - u('PaddingRight', b.w), h = b.h - u('PaddingTop', b.h) - u('PaddingBottom', b.h)
  const ax = { Left: 0, Center: 0.5, Right: 1 }[prop(n, 'TextXAlignment', 'Center')]!, ay = { Top: 0, Center: 0.5, Bottom: 1 }[prop(n, 'TextYAlignment', 'Center')]!
  c.textRendering = 'geometricPrecision'; c.textBaseline = 'alphabetic'
  let top = y + ay * (h - t.height)
  for (const l of t.lines) {
    const base = top + Math.max(0, ...l.parts.map(p => face(p.font).ascent * p.size)); let at = x + ax * (w - l.width)
    for (const p of l.parts) { c.font = cssFont(p.font, p.size); each(p, at, base, base - face(p.font).ascent * p.size); at += p.width }
    top += l.size * lh
  }
}
/** All of a label's text. */
function lettering(ctx: Ctx, b: Box) {
  const n = b.node, g = gradientOf(n), parts = b.text!.lines.flatMap(l => l.parts), dim = prop(n, 'TextTransparency', 0), ink = n.class === 'TextBox' && !get(n, 'Text') ? get<string>(n, 'PlaceholderColor3') : get<string>(n, 'TextColor3')
  const alike = (f: (l: Line['parts'][number]['look']) => unknown) => parts.every(p => f(p.look) === undefined)
  if (parts.some(p => p.look.mark)) part(ctx, b, 1, g, c => letters(c, b, (p, x, _, top) => { const m = p.look.mark; if (m) { c.globalAlpha = 1 - m.transparency; c.fillStyle = m.color; c.fillRect(x, top, p.width, p.size) } }), 'marks')
  // Only the first stroke counts for text, whatever its ZIndex.
  const s = mods(n, 'UIStroke').find(c => prop(c, 'ApplyStrokeMode', 'Contextual') === 'Contextual')
  if (s) part(ctx, b, 1 - prop(s, 'Transparency', 0), gradientOf(s) ?? g, c => {
    c.strokeStyle = prop(s, 'Color', '#000000'); c.lineJoin = prop(s, 'LineJoinMode', 'Round').toLowerCase() as CanvasLineJoin
    const scaled = prop(s, 'StrokeSizingMode', 'FixedSize') === 'ScaledSize'
    letters(c, b, (p, x, y) => { if (p.look.stroke) return; const w = 2 * thickness({ thickness: prop(s, 'Thickness', 1), scaled }, b); if (w > 0) set(c, p, x, y, w) })
  }, 'letters')
  if (parts.some(p => p.look.stroke)) for (const [i, one] of [...new Set(parts.map(p => p.look.stroke).filter(x => !!x))].entries()) if (one.thickness > 0)
    part(ctx, b, 1 - one.transparency, g, c => { c.strokeStyle = one.color; c.lineJoin = one.join; letters(c, b, (p, x, y) => { if (p.look.stroke === one) set(c, p, x, y, 2 * thickness(one, b)) }) }, `run ${i}`)
  const own = !alike(l => l.transparency)
  part(ctx, b, own ? 1 : 1 - dim, g, c => letters(c, b, (p, x, y, top) => {
    if (own) c.globalAlpha = 1 - (p.look.transparency ?? dim)
    c.fillStyle = p.look.color ?? ink; set(c, p, x, y)
    const line = Math.ceil(p.size * 0.05 - 1e-6)
    if (p.look.under) c.fillRect(x, top + p.size - line, p.width, line)
    if (p.look.struck) c.fillRect(x, top + p.size * 0.535 - line / 2, p.width, line)
  }), 'words')
}

function picture(c: Ctx, b: Box, img: HTMLImageElement) {
  const n = b.node, how = prop(n, 'ScaleType', 'Stretch'), iw = img.naturalWidth, ih = img.naturalHeight
  c.save(); shape(c, b); c.clip()
  if (how === 'Fit' || how === 'Crop') {
    const s = Math[how === 'Fit' ? 'min' : 'max'](b.w / iw, b.h / ih)
    c.drawImage(img, b.x + (b.w - iw * s) / 2, b.y + (b.h - ih * s) / 2, iw * s, ih * s)
  } else if (how === 'Tile') {
    const t = prop<UDim2>(n, 'TileSize', [1, 0, 1, 0]), tw = t[0] * b.w + t[1] * b.k, th = t[2] * b.h + t[3] * b.k
    for (let y = 0; y < b.h; y += th) for (let x = 0; x < b.w; x += tw) c.drawImage(img, b.x + x, b.y + y, tw, th)
  } else if (how === 'Slice') {
    const [l, t, r, d] = prop<number[]>(n, 'SliceCenter', [0, 0, 0, 0]) as [number, number, number, number]
    let s = prop(n, 'SliceScale', 1) * b.k
    const sx = [0, l, r, iw], sy = [0, t, d, ih]
    s = Math.min(s, b.w / Math.max(1e-6, l + iw - r), b.h / Math.max(1e-6, t + ih - d))
    const dx = [b.x, b.x + l * s, b.x + b.w - (iw - r) * s, b.x + b.w], dy = [b.y, b.y + t * s, b.y + b.h - (ih - d) * s, b.y + b.h]
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const w = sx[i + 1]! - sx[i]!, h = sy[j + 1]! - sy[j]!, W = dx[i + 1]! - dx[i]!, H = dy[j + 1]! - dy[j]!
      // The middle is stretched, but never squeezed: where there is less room than it has pixels, Roblox cuts it off.
      const sw = i === 1 ? Math.min(w, W) : w, sh = j === 1 ? Math.min(h, H) : h
      if (w > 0 && h > 0 && W > 0 && H > 0) c.drawImage(img, sx[i]!, sy[j]!, sw, sh, dx[i]!, dy[j]!, W, H)
    }
  } else c.drawImage(img, b.x, b.y, b.w, b.h)
  c.restore()
}

function one(ctx: Ctx, b: Box, images: Images) {
  const n = b.node
  if (n.class !== 'ScreenGui') {
    ctx.save()
    const turn = prop(n, 'Rotation', 0)
    if (turn) { ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate(turn * Math.PI / 180); ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2) }
    if (n.class === 'CanvasGroup') {
      shadows(ctx, b, 'under'); rings(ctx, b, false)
      const el = layer(ctx, b, c => { c.save(); shape(c, b); c.clip(); body(c, b, images, false); inside(c, b, images); c.restore(); const g = gradientOf(n); if (g) applyGradient(c, g, b) })
      stamp(ctx, el, 1 - prop(n, 'GroupTransparency', 0))
      rings(ctx, b, true)
      return ctx.restore()
    }
    body(ctx, b, images, true)
  }
  if (get(n, 'ClipsDescendants') && !prop(n, 'Rotation', 0)) { ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w - (b.canvas?.v ? b.canvas.bar : 0), b.h - (b.canvas?.hz ? b.canvas.bar : 0)); ctx.clip(); inside(ctx, b, images); ctx.restore() } else inside(ctx, b, images)
  if (b.canvas) bars(ctx, b)
  if (n.class !== 'ScreenGui') ctx.restore()
}

const inside = (ctx: Ctx, b: Box, images: Images) => { for (const c of painted(b)) one(ctx, c, images) }

function bars(ctx: Ctx, b: Box) {
  const s = b.canvas!, n = b.node
  if ((!s.v && !s.hz) || !s.bar) return
  ctx.save(); ctx.globalAlpha *= 0.6 * (1 - get<number>(n, 'ScrollBarImageTransparency')); ctx.fillStyle = get<string>(n, 'ScrollBarImageColor3')
  const h = b.h - (s.hz ? s.bar : 0), w = b.w - (s.v ? s.bar : 0)
  ctx.beginPath()
  if (s.v) ctx.roundRect(b.x + b.w - s.bar, b.y + s.y / s.h * h, s.bar, Math.max(s.bar, h * h / s.h), s.bar / 2)
  if (s.hz) ctx.roundRect(b.x + s.x / s.w * w, b.y + b.h - s.bar, Math.max(s.bar, w * w / s.w), s.bar, s.bar / 2)
  ctx.fill(); ctx.restore()
}

// MARK: particles

/** A texture's frame in the color of a moment: a particle has one of a few steps, so each is only made once. */
const inks = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>()
function inked(img: HTMLImageElement, g: ReturnType<typeof grid>, cell: number, color: [number, number, number], bright: number): HTMLCanvasElement {
  const steps = color.map(v => Math.round(v / 8) * 8), k = `${g.cols} ${g.rows} ${cell} ${steps} ${bright}`; let had = inks.get(img); if (!had) inks.set(img, had = new Map())
  const have = had.get(k); if (have) return have
  if (had.size > 600) had.clear()
  const w = img.naturalWidth / g.cols, h = img.naturalHeight / g.rows, z = Math.min(1, 256 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * z)); c.height = Math.max(1, Math.round(h * z))
  const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(img, (cell % g.cols) * w, Math.floor(cell / g.cols) * h, w, h, 0, 0, c.width, c.height)
  if (bright !== 1 || steps.some(v => v < 255)) { const d = x.getImageData(0, 0, c.width, c.height), m = steps.map(v => Math.min(255, v) / 255 * bright); for (let i = 0; i < d.data.length; i += 4) for (let j = 0; j < 3; j++) d.data[i + j] = Math.min(255, d.data[i + j]! * m[j]!); x.putImageData(d, 0, 0) }
  had.set(k, c); return c
}
/** Only the particles of one element. */
export function fly(ctx: Ctx, b: Box, images: Images, emitting: (n: Node) => Emitting) { const was = playing; playing = emitting; sparks(ctx, b, images); playing = was }
/** What its emitters have in the air, the lowest ZIndex first. */
function sparks(ctx: Ctx, b: Box, images: Images) {
  if (!playing) return
  for (const n of (b.node.children ?? []).filter(isEmitter).sort((p, q) => get<number>(p, 'ZIndex') - get<number>(q, 'ZIndex'))) {
    const img = images.get(get<string>(n, 'TextureContent')); if (!img) continue
    const g = grid(n), color = get<ColorSeq>(n, 'Color'), bright = Math.max(0, get<number>(n, 'Brightness')), add = Math.max(0, Math.min(1, get<number>(n, 'Blend')))
    ctx.save(); const all = ctx.globalAlpha
    const put = (p: ReturnType<typeof particles>[number], cell: number, a: number) => {
      if (!(a > 0.002)) return; const i = inked(img, g, cell, tone(color, p.life), bright)
      // Part over what is behind it, and part added to it.
      for (const [mode, share] of [['source-over', 1 - add], ['lighter', add]] as const) if (share > 0) { ctx.globalCompositeOperation = mode; ctx.globalAlpha = all * a * share; ctx.drawImage(i, -p.w, -p.h, 2 * p.w, 2 * p.h) }
    }
    for (const p of particles(n, b, b.k, playing(n))) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.turn * Math.PI / 180); put(p, p.cell, (1 - p.clear) * (1 - p.blend)); if (p.blend) put(p, p.next, (1 - p.clear) * p.blend); ctx.restore() }
    ctx.restore()
  }
}

function body(ctx: Ctx, b: Box, images: Images, stroked: boolean) {
  const n = b.node, g = n.class === 'CanvasGroup' ? undefined : gradientOf(n)
  if (stroked) { shadows(ctx, b, 'under'); rings(ctx, b, false) }
  const at = b
  if (b.bleed) b = { ...b, ...b.bleed }
  const edge = get<number>(n, 'BorderSizePixel') * b.k
  if (edge > 0 && !child(n, 'UICorner') && !mods(n, 'UIStroke').length) { ctx.save(); ctx.globalAlpha *= 1 - prop(n, 'BackgroundTransparency', 0); ctx.lineWidth = edge; ctx.strokeStyle = '#1b2a35'; ctx.strokeRect(b.x - edge / 2, b.y - edge / 2, b.w + edge, b.h + edge); ctx.restore() }
  part(ctx, b, 1 - prop(n, 'BackgroundTransparency', 0), g, c => { c.fillStyle = prop(n, 'BackgroundColor3', GRAY); shape(c, b); c.fill() }, 'back')
  if (isImage(n)) {
    const img = images.get(prop(n, 'Image', '')), tint = prop(n, 'ImageColor3', '#ffffff')
    if (img) {
      if (tint === '#ffffff') part(ctx, b, 1 - prop(n, 'ImageTransparency', 0), g, c => picture(c, b, img), 'image')
      else stamp(ctx, layer(ctx, b, c => { picture(c, b, img); applyGradient(c, { class: 'UIGradient', props: { Color: [[0, tint], [1, tint]] } }, b); if (g) applyGradient(c, g, b) }, 'tinted'), 1 - prop(n, 'ImageTransparency', 0))
    }
  }
  b = at
  shadows(ctx, b, 'inset')
  if (stroked) rings(ctx, b, true)
  if (isText(n) && b.text) { shadows(ctx, b, 'text'); lettering(ctx, b) }
  if (get(n, 'ClipsDescendants') && !prop(n, 'Rotation', 0)) { ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); sparks(ctx, b, images); ctx.restore() } else sparks(ctx, b, images)
}

/** The borders: those under the element, just outside its shape, or those over it, which lie on the edge, within it, or were moved inward. */
function rings(ctx: Ctx, b: Box, above: boolean) {
  const n = b.node, all = mods(n, 'UIStroke').filter(s => !isText(n) || prop(s, 'ApplyStrokeMode', 'Contextual') === 'Border')
  for (const s of [...all].sort((p, q) => prop(p, 'ZIndex', 1) - prop(q, 'ZIndex', 1))) {
    const t = prop(s, 'Thickness', 1) * (prop(s, 'StrokeSizingMode', 'FixedSize') === 'ScaledSize' ? short(b) : b.k), off = udim(prop<UDim>(s, 'BorderOffset', [0, 0]) as UDim, short(b), b.k)
    const out = off + { Outer: t, Center: t / 2, Inner: 0 }[prop(s, 'BorderStrokePosition', 'Outer')]!, join = prop(s, 'LineJoinMode', 'Round') as Join
    if (!(t > 0) || above !== out - t < -1e-6) continue
    stamp(ctx, layer(ctx, b, c => {
      c.fillStyle = prop(s, 'Color', '#000000'); c.beginPath(); outline(c, b, out, join, out - off); c.fill()
      const g = gradientOf(s); if (g) applyGradient(c, g, b)
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); outline(c, b, out - t, join, out - t - off); c.fill()
    }, `ring ${n.children!.indexOf(s)}`), 1 - prop(s, 'Transparency', 0))
  }
}

/** Where a UIShadow falls. In Text mode the engine moves it by half of its Offset, at every size and scale (Dec 2026). */
function cast(s: Node, b: Box) {
  const o = prop<UDim2>(s, 'Offset', [0, 0, 0, 0]), g = prop<UDim2>(s, 'Spread', [0, 0, 0, 0]), text = isText(b.node) && prop(s, 'Mode', 'Shape') === 'Text', f = text ? 0.5 : 1
  return { text, dx: (o[0] * b.w + o[1] * b.k) * f, dy: (o[2] * b.h + o[3] * b.k) * f, sx: text ? 0 : (g[0] * b.w + g[1] * b.k) / 2, sy: text ? 0 : (g[2] * b.h + g[3] * b.k) / 2, blur: Math.max(0, udim(prop<UDim>(s, 'BlurRadius', [0, 0]) as UDim, short(b), b.k)) }
}
/** Draws softened: what is drawn itself lies far off the canvas, and only its shadow comes back. */
function soft(c: Ctx, blur: number, color: string, draw: (c: Ctx) => void) {
  c.save(); c.fillStyle = color
  if (blur > 0) { const m = c.getTransform(), far = 20000; c.shadowColor = color; c.shadowBlur = blur * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)); c.shadowOffsetX = far; c.setTransform(m.a, m.b, m.c, m.d, m.e - far, m.f) }
  draw(c); c.restore()
}
/** Shadows are under the element, with Inset on its background and under what is in it, and in Text mode right under the text. */
function shadows(ctx: Ctx, b: Box, which: 'under' | 'inset' | 'text') {
  const n = b.node
  for (const s of mods(n, 'UIShadow').sort((p, q) => prop(p, 'ZIndex', -1) - prop(q, 'ZIndex', -1))) {
    const { text, dx, dy, sx, sy, blur } = cast(s, b), inset = !text && prop(s, 'Inset', false); if (which !== (text ? 'text' : inset ? 'inset' : 'under') || text && !b.text) continue
    // Just as big as what covers it, it would only show as a hairline.
    if (!inset && !dx && !dy && !blur && sx <= 0 && sy <= 0 && prop(n, 'BackgroundTransparency', 0) === 0) continue
    const color = prop(s, 'Color', '#000000'), g = gradientOf(s), sign = inset ? -1 : 1, rect = { ...b, x: b.x + dx - sx * sign, y: b.y + dy - sy * sign, w: b.w + 2 * sx * sign, h: b.h + 2 * sy * sign }
    // A round corner grows with the spread; a square one stays square.
    const own = radii(b), grown = own.map(r => r > 0 ? Math.max(0, r + Math.min(sx, sy) * sign) : 0), dropped = (c: Ctx) => { if (rect.w > 0 && rect.h > 0) c.roundRect(rect.x, rect.y, rect.w, rect.h, grown) }
    part(ctx, b, 1 - prop(s, 'Transparency', 0), g, c => {
      c.save()
      if (inset) {
        shape(c, b); c.clip(); const m = reach(b) + 10
        soft(c, blur, color, c => { c.beginPath(); c.rect(b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m); dropped(c); c.fill('evenodd') })
      } else {
        if (!text && !prop(s, 'ShowBehindParent', true)) { const m = reach(b) + 10; c.beginPath(); c.rect(b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m); outline(c, b); c.clip('evenodd') }
        if (text) { c.translate(dx, dy); soft(c, blur, color, c => letters(c, b, (p, x, y) => set(c, p, x, y))) }
        else soft(c, blur, color, c => { c.beginPath(); dropped(c); c.fill() })
      }
      c.restore()
    }, `shadow ${n.children!.indexOf(s)}`, { x: rect.x - blur, y: rect.y - blur, w: rect.w + 2 * blur, h: rect.h + 2 * blur })
  }
}

/** Everything of one frame, from the back to the front. */
export const draw = (ctx: Ctx, roots: Box[], images: Images, emitting: (n: Node) => Emitting = STILL) => { forget(); playing = emitting; for (const r of roots) one(ctx, r, images); playing = null }
/** As if everything had been going on for a while, and nothing had gone off. */
export const STILL = (): Emitting => ({ now: 1000, since: -Infinity, bursts: [] })
let playing: ((n: Node) => Emitting) | null = null
