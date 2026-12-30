// Where everything lands, worked out the way the engine does. Pure: text is measured by whoever calls.

import { child, isGui, isText, prop, type FontFace, type Node, type UDim, type UDim2, type Vec2 } from './model.ts'

export interface Line { text: string; width: number }
export interface Measured { width: number; height: number; lines: Line[]; size: number }
/** Text at a TextSize; `wrap` is the width to break at, if any. */
export type Measure = (text: string, font: FontFace, size: number, wrap?: number) => Line[]

export interface Box { node: Node; x: number; y: number; w: number; h: number; /** UIScale so far */ k: number; text?: Measured; children: Box[] }
interface Area { x: number; y: number; w: number; h: number }

export const FONT: FontFace = { family: 'LegacyArial' }
const udim = (u: UDim, of: number, k: number) => u[0] * of + u[1] * k
const kids = (n: Node) => (n.children ?? []).filter(c => isGui(c) && prop(c, 'Visible', true))

function pad(n: Node, w: number, h: number, k: number) {
  const p = child(n, 'UIPadding'), z: UDim = [0, 0]
  return { l: udim(prop(p, 'PaddingLeft', z), w, k), r: udim(prop(p, 'PaddingRight', z), w, k), t: udim(prop(p, 'PaddingTop', z), h, k), b: udim(prop(p, 'PaddingBottom', z), h, k) }
}

function text(n: Node, w: number, h: number, k: number, measure: Measure): Measured {
  const s = prop(n, 'Text', 'Label'), font = prop<any>(n, 'FontFace', FONT) as FontFace, lh = prop(n, 'LineHeight', 1)
  const at = (size: number, wrap: boolean): Measured => {
    const lines = measure(s, font, size, wrap ? w : undefined)
    return { lines, size, width: Math.max(0, ...lines.map(l => l.width)), height: lines.length ? size * (1 + (lines.length - 1) * lh) : 0 }
  }
  if (!prop(n, 'TextScaled', false)) return at(prop(n, 'TextSize', 14) * k, prop(n, 'TextWrapped', false))
  const c = child(n, 'UITextSizeConstraint')
  let lo = Math.max(1, prop(c, 'MinTextSize', 1)), hi = Math.min(100, prop(c, 'MaxTextSize', 100))
  const fits = (z: number) => { const m = at(z, true); return m.height <= h && m.width <= w && !broken(m, s) }
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1 }
  return at(lo, true)
}
/** Whether a word had to be split to fit. */
const broken = (m: Measured, s: string) => m.lines.map(l => l.text.trim()).filter(Boolean).join(' ').length !== s.trim().replace(/\s+/g, ' ').length

interface Sized { w: number; h: number; k: number; text?: Measured }

function size(n: Node, area: { w: number; h: number }, pk: number, measure: Measure, fixed?: { w?: number; h?: number }): Sized {
  const own = prop(child(n, 'UIScale'), 'Scale', 1), k = pk * own
  const s = prop<UDim2>(n, 'Size', [0, 0, 0, 0]), sc = prop(n, 'SizeConstraint', 'RelativeXY')
  const rw = sc === 'RelativeYY' ? area.h : area.w, rh = sc === 'RelativeXX' ? area.w : area.h
  let w = fixed?.w ?? (s[0] * rw + s[1] * pk) * own, h = fixed?.h ?? (s[2] * rh + s[3] * pk) * own
  const limit = child(n, 'UISizeConstraint'), min = prop<Vec2>(limit, 'MinSize', [0, 0]), max = prop<Vec2>(limit, 'MaxSize', [Infinity, Infinity])
  const auto = prop(n, 'AutomaticSize', 'None'), ax = auto.includes('X') && fixed?.w === undefined, ay = auto.includes('Y') && fixed?.h === undefined
  if (ax || ay) {
    const p = pad(n, w, h, k)
    let cw = 0, ch = 0
    if (isText(n)) {
      const m = text(n, ax ? max[0] * k - p.l - p.r : w - p.l - p.r, h, k, measure)
      cw = Math.ceil(m.width); ch = Math.ceil(m.height)
    }
    const e = extent(n, { w: Math.max(0, w - p.l - p.r), h: Math.max(0, h - p.t - p.b) }, k, measure)
    if (ax) w = Math.max(w, Math.max(cw, e.w) + p.l + p.r)
    if (ay) h = Math.max(h, Math.max(ch, e.h) + p.t + p.b)
  }
  w = Math.max(min[0] * k, Math.min(max[0] * k, w)); h = Math.max(min[1] * k, Math.min(max[1] * k, h))
  const a = child(n, 'UIAspectRatioConstraint')
  if (a) {
    const r = prop(a, 'AspectRatio', 1), byHeight = prop(a, 'DominantAxis', 'Width') === 'Height'
    if (prop(a, 'AspectType', 'FitWithinMaxSize') === 'ScaleWithParentSize') {
      if (byHeight) { h = Math.min(h, area.h, area.w / r); w = h * r } else { w = Math.min(w, area.w, area.h * r); h = w / r }
    } else { w = Math.min(w, h * r); h = w / r }
  }
  return { w, h, k }
}

/** How much room the children take, from the corner of the content area. */
function extent(n: Node, area: { w: number; h: number }, k: number, measure: Measure) {
  const placed = arrange(n, { x: 0, y: 0, ...area }, k, measure, true)
  return { w: Math.max(0, ...placed.map(p => p.x + p.w)), h: Math.max(0, ...placed.map(p => p.y + p.h)) }
}

interface Placed extends Area { node: Node; k: number }

function arrange(n: Node, area: Area, k: number, measure: Measure, natural = false): Placed[] {
  const nodes = kids(n), list = child(n, 'UIListLayout'), grid = child(n, 'UIGridLayout')
  if (!list && !grid) return nodes.map(c => {
    const s = size(c, area, k, measure), p = prop<UDim2>(c, 'Position', [0, 0, 0, 0]), a = prop<Vec2>(c, 'AnchorPoint', [0, 0])
    return { node: c, k: s.k, w: s.w, h: s.h, x: area.x + p[0] * area.w + p[1] * k - a[0] * s.w, y: area.y + p[2] * area.h + p[3] * k - a[1] * s.h }
  })
  const flow = (list ?? grid)!
  const by = prop(flow, 'SortOrder', 'LayoutOrder')
  const order = nodes.map((c, i) => ({ c, i })).sort((a, b) => (by === 'Name' ? (a.c.name ?? a.c.class) < (b.c.name ?? b.c.class) ? -1 : (a.c.name ?? a.c.class) > (b.c.name ?? b.c.class) ? 1 : 0 : prop(a.c, 'LayoutOrder', 0) - prop(b.c, 'LayoutOrder', 0)) || a.i - b.i).map(o => o.c)
  const hx = natural ? 0 : { Left: 0, Center: 0.5, Right: 1 }[prop(flow, 'HorizontalAlignment', 'Left')]!
  const vy = natural ? 0 : { Top: 0, Center: 0.5, Bottom: 1 }[prop(flow, 'VerticalAlignment', 'Top')]!

  if (grid) {
    const cs = prop<UDim2>(grid, 'CellSize', [0, 100, 0, 100]), cp = prop<UDim2>(grid, 'CellPadding', [0, 5, 0, 5])
    const w = cs[0] * area.w + cs[1] * k, h = cs[2] * area.h + cs[3] * k, gx = cp[0] * area.w + cp[1] * k, gy = cp[2] * area.h + cp[3] * k
    const across = prop(grid, 'FillDirection', 'Horizontal') === 'Horizontal', most = prop(grid, 'FillDirectionMaxCells', 0)
    let per = Math.max(1, across ? Math.floor((area.w + gx + 1e-4) / (w + gx)) : Math.floor((area.h + gy + 1e-4) / (h + gy)))
    if (most > 0) per = Math.min(per, most)
    const lines = Math.ceil(order.length / per), first = Math.min(per, order.length)
    const cols = across ? first : lines, rows = across ? lines : first, corner = prop(grid, 'StartCorner', 'TopLeft')
    const x0 = area.x + hx * (area.w - (cols * (w + gx) - gx)), y0 = area.y + vy * (area.h - (rows * (h + gy) - gy))
    return order.map((c, i) => {
      let col = across ? i % per : Math.floor(i / per), row = across ? Math.floor(i / per) : i % per
      if (corner.endsWith('Right')) col = cols - 1 - col
      if (corner.startsWith('Bottom')) row = rows - 1 - row
      const s = size(c, { w, h }, k, measure, { w, h })
      return { node: c, k: s.k, w: s.w, h: s.h, x: x0 + col * (w + gx), y: y0 + row * (h + gy) }
    })
  }

  const row = prop(list, 'FillDirection', 'Vertical') === 'Horizontal', M = row ? 'w' : 'h', C = row ? 'h' : 'w'
  const gap = udim(prop<UDim>(list, 'Padding', [0, 0]), area[M], k)
  const items = order.map(c => ({ node: c, ...size(c, area, k, measure) }))
  const lines: (typeof items)[] = [[]]
  let run = 0
  for (const it of items) {
    if (prop(list, 'Wraps', false) && lines.at(-1)!.length && run + it[M] > area[M] + 1e-3) { lines.push([]); run = 0 }
    lines.at(-1)!.push(it); run += it[M] + gap
  }
  const mainFlex = prop(list, row ? 'HorizontalFlex' : 'VerticalFlex', 'None'), crossFlex = prop(list, row ? 'VerticalFlex' : 'HorizontalFlex', 'None')
  const out: Placed[] = []
  const deep = lines.map(l => Math.max(0, ...l.map(i => i[C])))
  const total = deep.reduce((a, b) => a + b, 0) + gap * (lines.length - 1)
  let c0 = (row ? area.y : area.x) + (row ? vy : hx) * (area[C] - total)
  lines.forEach((line, li) => {
    const used = line.reduce((a, i) => a + i[M], 0) + gap * (line.length - 1), free = natural ? 0 : area[M] - used
    let between = gap, start = (row ? hx : vy) * (area[M] - used)
    const grow = line.map(i => { const m = prop(child(i.node, 'UIFlexItem'), 'FlexMode', 'None'); return m === 'Grow' || m === 'Fill' ? 1 : m === 'None' && !child(i.node, 'UIFlexItem') && mainFlex === 'Fill' ? 1 : 0 })
    const shares: number = grow.reduce<number>((a, b) => a + b, 0)
    if (free > 0 && shares) {
      line.forEach((it, i) => { if (grow[i]) Object.assign(it, size(it.node, area, k, measure, { [M]: it[M] + free / shares, [C]: it[C] })) })
      start = 0
    } else if (free > 0 && !natural) {
      // Spread out, the room is shared as if there were no Padding; Padding is only the least there can be.
      const n = line.length, room = area[M] - line.reduce((a, i) => a + i[M], 0)
      const spread = mainFlex === 'SpaceBetween' ? room / Math.max(1, n - 1) : mainFlex === 'SpaceAround' ? room / n : mainFlex === 'SpaceEvenly' ? room / (n + 1) : 0
      if (spread > gap && !(mainFlex === 'SpaceBetween' && n < 2)) { between = spread; start = (room - spread * (n - 1)) / 2 }
    }
    const fill = crossFlex === 'Fill' && !natural ? (lines.length === 1 ? area[C] : deep[li]!) : 0
    let m = (row ? area.x : area.y) + start
    for (const it of line) {
      if (fill) Object.assign(it, size(it.node, area, k, measure, { [M]: it[M], [C]: fill }))
      const c = fill && lines.length === 1 ? (row ? area.y : area.x) : c0 + (row ? vy : hx) * (deep[li]! - it[C])
      out.push({ node: it.node, k: it.k, w: it.w, h: it.h, x: row ? m : c, y: row ? c : m })
      m += it[M] + between
    }
    c0 += deep[li]! + gap
  })
  return out
}

function build(p: Placed, measure: Measure): Box {
  const i = pad(p.node, p.w, p.h, p.k)
  const area = { x: p.x + i.l, y: p.y + i.t, w: Math.max(0, p.w - i.l - i.r), h: Math.max(0, p.h - i.t - i.b) }
  const box: Box = { node: p.node, x: p.x, y: p.y, w: p.w, h: p.h, k: p.k, children: arrange(p.node, area, p.k, measure).map(c => build(c, measure)) }
  if (isText(p.node)) box.text = text(p.node, area.w, area.h, p.k, measure)
  return box
}

/** A ScreenGui in a viewport that has no insets. */
export function layout(screen: Node, w: number, h: number, measure: Measure): Box {
  return build({ node: screen, x: 0, y: 0, w, h, k: prop(child(screen, 'UIScale'), 'Scale', 1) }, measure)
}

/** Break text at spaces, or inside a word that is wider than a line on its own. `width` measures a run. */
export function wrapLines(s: string, width: (s: string) => number, wrap?: number): Line[] {
  const out: Line[] = []
  const push = (t: string) => out.push({ text: t, width: width(t) })
  for (const para of s.split('\n')) {
    if (wrap === undefined || width(para) <= wrap) { push(para); continue }
    let line = ''
    for (let word of para.split(/(?<=\s)/)) {
      if (width((line + word).trimEnd()) <= wrap) { line += word; continue }
      if (line) push(line.trimEnd())
      while (width(word.trimEnd()) > wrap && word.length > 1) {
        let n = 1
        while (n < word.length && width(word.slice(0, n + 1)) <= wrap) n++
        push(word.slice(0, n)); word = word.slice(n)
      }
      line = word
    }
    push(line.trimEnd())
  }
  return out
}
