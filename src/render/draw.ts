// Draws a laid-out screen on a canvas, to look as it does in the engine.

import type { Box } from '../core/layout.ts'
import { FONT } from '../core/layout.ts'
import { child, isImage, isText, prop, type ColorSeq, type FontFace, type Node, type NumberSeq, type UDim, type UDim2, type Vec2 } from '../core/model.ts'
import { rgb } from '../core/export.ts'
import { cssFont, face } from './fonts.ts'

type Ctx = CanvasRenderingContext2D
export type Images = Map<string, HTMLImageElement>
const GRAY = '#a3a2a5'

const layer = (ctx: Ctx, draw: (c: Ctx) => void): HTMLCanvasElement => {
  const el = document.createElement('canvas'); el.width = ctx.canvas.width; el.height = ctx.canvas.height
  const c = el.getContext('2d')!; c.setTransform(ctx.getTransform()); draw(c); return el
}
const stamp = (ctx: Ctx, el: HTMLCanvasElement, alpha = 1) => { ctx.save(); ctx.resetTransform(); ctx.globalAlpha = alpha; ctx.drawImage(el, 0, 0); ctx.restore() }

function shape(ctx: Ctx, b: Box, grow = 0, square = false) {
  const c = child(b.node, 'UICorner')
  let r = 0
  if (c) { const u = prop<UDim>(c, 'CornerRadius', [0, 8]); r = Math.min(u[0] * Math.min(b.w, b.h) + u[1] * b.k, Math.min(b.w, b.h) / 2) }
  ctx.beginPath()
  ctx.roundRect(b.x - grow, b.y - grow, b.w + 2 * grow, b.h + 2 * grow, r > 0 ? Math.max(0, r + grow) : square ? 0 : grow)
}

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

/** A UIGradient multiplies what it is on, colour and alpha. Drawn over a layer that holds only that. */
function applyGradient(c: Ctx, g: Node, b: Box) {
  const colors = prop<ColorSeq>(g, 'Color', [[0, '#ffffff'], [1, '#ffffff']]) as ColorSeq, alphas = prop<NumberSeq>(g, 'Transparency', [[0, 0], [1, 0]]) as NumberSeq
  const a = prop(g, 'Rotation', 0) * Math.PI / 180, off = prop<Vec2>(g, 'Offset', [0, 0])
  // It runs from the middle to where that direction meets the edge, so past there a corner is flat.
  const half = Math.min(b.w / 2 / Math.max(1e-9, Math.abs(Math.cos(a))), b.h / 2 / Math.max(1e-9, Math.abs(Math.sin(a))))
  const cx = b.x + b.w / 2 + off[0] * b.w, cy = b.y + b.h / 2 + off[1] * b.h, dx = Math.cos(a) * half, dy = Math.sin(a) * half
  const over = (mode: GlobalCompositeOperation, stops: [number, string][]) => {
    const f = c.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy)
    for (const [t, s] of stops) f.addColorStop(t, s)
    c.save(); c.globalCompositeOperation = mode; c.fillStyle = f; c.fillRect(b.x - 200, b.y - 200, b.w + 400, b.h + 400); c.restore()
  }
  const held = document.createElement('canvas'); held.width = c.canvas.width; held.height = c.canvas.height
  held.getContext('2d')!.drawImage(c.canvas, 0, 0)
  // Multiplying leaves a pale fringe where an edge is part see-through, so make those solid first; the mask puts the edge back.
  c.save(); c.resetTransform(); for (let i = 0; i < 4; i++) c.drawImage(c.canvas, 0, 0); c.restore()
  over('multiply', linear(colors))
  c.save(); c.resetTransform(); c.globalCompositeOperation = 'destination-in'; c.drawImage(held, 0, 0); c.restore()
  if (alphas.some(([, v]) => v > 0)) over('destination-in', alphas.map(([t, v]) => [t, `rgba(0,0,0,${1 - v})`]))
}

const part = (ctx: Ctx, b: Box, alpha: number, gradient: Node | undefined, draw: (c: Ctx) => void) => {
  if (alpha <= 0) return
  if (!gradient && alpha === 1) return draw(ctx)
  stamp(ctx, layer(ctx, c => { draw(c); if (gradient) applyGradient(c, gradient, b) }), alpha)
}

function words(c: Ctx, b: Box, how: 'fill' | 'stroke') {
  const t = b.text!, n = b.node, font = prop<any>(n, 'FontFace', FONT) as FontFace, lh = prop(n, 'LineHeight', 1)
  const p = child(n, 'UIPadding'), z: UDim = [0, 0], u = (k: string, of: number) => { const v = prop<UDim>(p, k, z); return v[0] * of + v[1] * b.k }
  const x = b.x + u('PaddingLeft', b.w), y = b.y + u('PaddingTop', b.h), w = b.w - u('PaddingLeft', b.w) - u('PaddingRight', b.w), h = b.h - u('PaddingTop', b.h) - u('PaddingBottom', b.h)
  c.font = cssFont(font, t.size); c.textRendering = 'geometricPrecision'; c.textBaseline = 'alphabetic'
  const ax = { Left: 0, Center: 0.5, Right: 1 }[prop(n, 'TextXAlignment', 'Center')]!, ay = { Top: 0, Center: 0.5, Bottom: 1 }[prop(n, 'TextYAlignment', 'Center')]!
  let top = y + ay * (h - t.height)
  for (const l of t.lines) {
    c[how === 'fill' ? 'fillText' : 'strokeText'](l.text, x + ax * (w - l.width), top + face(font).ascent * t.size)
    top += t.size * lh
  }
}

function picture(c: Ctx, b: Box, img: HTMLImageElement) {
  const n = b.node, how = prop(n, 'ScaleType', 'Stretch'), iw = img.naturalWidth, ih = img.naturalHeight
  c.save(); shape(c, b, 0, true); c.clip()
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
      if (w > 0 && h > 0 && W > 0 && H > 0) c.drawImage(img, sx[i]!, sy[j]!, w, h, dx[i]!, dy[j]!, W, H)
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
      const el = layer(ctx, c => { c.save(); shape(c, b, 0, true); c.clip(); body(c, b, images, false); inside(c, b, images); c.restore(); const g = child(n, 'UIGradient'); if (g) applyGradient(c, g, b) })
      stamp(ctx, el, 1 - prop(n, 'GroupTransparency', 0))
      strokeRing(ctx, b)
      return ctx.restore()
    }
    body(ctx, b, images, true)
  }
  if (prop(n, 'ClipsDescendants', false) && !prop(n, 'Rotation', 0)) { ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); inside(ctx, b, images); ctx.restore() } else inside(ctx, b, images)
  if (n.class !== 'ScreenGui') ctx.restore()
}

const inside = (ctx: Ctx, b: Box, images: Images) => {
  const z = (c: Box) => prop(c.node, 'ZIndex', 1), at = new Map(b.node.children?.map((c, i) => [c, i]))
  for (const c of [...b.children].sort((p, q) => z(p) - z(q) || at.get(p.node)! - at.get(q.node)!)) one(ctx, c, images)
}

function body(ctx: Ctx, b: Box, images: Images, stroked: boolean) {
  const n = b.node, g = n.class === 'CanvasGroup' ? undefined : child(n, 'UIGradient')
  if (stroked) strokeRing(ctx, b)
  part(ctx, b, 1 - prop(n, 'BackgroundTransparency', 0), g, c => { c.fillStyle = prop(n, 'BackgroundColor3', GRAY); shape(c, b, 0, true); c.fill() })
  if (isImage(n)) {
    const img = images.get(prop(n, 'Image', '')), tint = prop(n, 'ImageColor3', '#ffffff')
    if (img) {
      if (tint === '#ffffff') part(ctx, b, 1 - prop(n, 'ImageTransparency', 0), g, c => picture(c, b, img))
      else stamp(ctx, layer(ctx, c => { picture(c, b, img); applyGradient(c, { class: 'UIGradient', props: { Color: [[0, tint], [1, tint]] } }, b); if (g) applyGradient(c, g, b) }), 1 - prop(n, 'ImageTransparency', 0))
    }
  }
  if (isText(n) && b.text) {
    for (const s of (n.children ?? []).filter(c => c.class === 'UIStroke' && prop(c, 'ApplyStrokeMode', 'Contextual') === 'Contextual'))
      part(ctx, b, 1 - prop(s, 'Transparency', 0), child(s, 'UIGradient') ?? g, c => { c.strokeStyle = prop(s, 'Color', '#000000'); c.lineWidth = 2 * prop(s, 'Thickness', 1) * b.k; c.lineJoin = 'round'; words(c, b, 'stroke') })
    part(ctx, b, 1 - prop(n, 'TextTransparency', 0), g, c => { c.fillStyle = prop(n, 'TextColor3', '#1b2a35'); words(c, b, 'fill') })
  }
}

/** A border sits just outside the shape and never shows through it. */
function strokeRing(ctx: Ctx, b: Box) {
  const n = b.node
  for (const s of (n.children ?? []).filter(c => c.class === 'UIStroke')) {
    if (isText(n) && prop(s, 'ApplyStrokeMode', 'Contextual') === 'Contextual') continue
    const t = prop(s, 'Thickness', 1) * b.k, join = prop(s, 'LineJoinMode', 'Round')
    stamp(ctx, layer(ctx, c => {
      c.fillStyle = prop(s, 'Color', '#000000'); shape(c, b, t, join === 'Miter'); c.fill()
      const g = child(s, 'UIGradient'); if (g) applyGradient(c, g, b)
      c.globalCompositeOperation = 'destination-out'; shape(c, b, 0, true); c.fill()
    }), 1 - prop(s, 'Transparency', 0))
  }
}

export const draw = (ctx: Ctx, root: Box, images: Images) => one(ctx, root, images)
