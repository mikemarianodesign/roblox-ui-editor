// Where everything lands, worked out the way the engine does. Pure: text is measured by whoever calls.

import { child, get, isGui, isText, prop, type FontFace, type Node, type UDim, type UDim2, type Vec2 } from './model.ts'
import { faceOf, runs, type Look, type Run } from './rich.ts'

/** One look within a line. */
export interface Part { text: string; width: number; size: number; font: Face; look: Look }
export interface Line { text: string; width: number; /** How high: its biggest part. */ size: number; parts: Part[] }
export interface Measured { width: number; height: number; lines: Line[]; size: number; /** Whether TextTruncate took some away. */ cut?: boolean }
export type Face = FontFace & { small?: boolean }
/** How wide text on one line is at a TextSize. */
export interface Measure { (text: string, font: Face, size: number): number; /** The share of a line above its baseline. */ ascent?: (font: Face) => number }

export interface Box { node: Node; x: number; y: number; w: number; h: number; /** UIScale so far */ k: number; text?: Measured; children: Box[]
  /** What Position and Size are fractions of, and the scale their offsets have. */ area: Area; pk: number
  /** Of a ScrollingFrame: its whole canvas, how far it is scrolled, and the bars it shows. */ canvas?: { w: number; h: number; x: number; y: number; v: boolean; hz: boolean; bar: number }
  /** Where its background is drawn, if that is past the safe area. */ bleed?: Area }
export interface Area { x: number; y: number; w: number; h: number }

export const FONT: FontFace = { family: 'LegacyArial' }
/** The font a new label has in Studio is drawn this much bigger than its TextSize says. Measured with spike/legacy.ts. */
const LEGACY = 1.5
const udim = (u: UDim, of: number, k: number) => u[0] * of + u[1] * k
const kids = (n: Node) => (n.children ?? []).filter(c => isGui(c) && prop(c, 'Visible', true))

function pad(n: Node, w: number, h: number, k: number) {
  const p = child(n, 'UIPadding'), z: UDim = [0, 0]
  return { l: udim(prop(p, 'PaddingLeft', z), w, k), r: udim(prop(p, 'PaddingRight', z), w, k), t: udim(prop(p, 'PaddingTop', z), h, k), b: udim(prop(p, 'PaddingBottom', z), h, k) }
}

/** What a label says; an empty TextBox says its placeholder. */
export const words = (n: Node) => { const s = get<string>(n, 'Text'); return n.class === 'TextBox' && !s ? get<string>(n, 'PlaceholderText') : s }

/** Runs share a baseline, so fonts that sit differently on it take more room together than either does. */
const tall = (ps: Part[], up: (f: Face) => number) => ps.length ? Math.max(...ps.map(p => up(p.font) * p.size)) + Math.max(...ps.map(p => (1 - up(p.font)) * p.size)) : 0
function text(n: Node, w: number, h: number, k: number, measure: Measure, cut = false): Measured {
  const said = words(n), placeholder = n.class === 'TextBox' && !get(n, 'Text'), rs: Run[] = placeholder ? [{ text: said, look: {} }] : runs(n, said), s = rs.map(r => r.text).join('')
  const font = prop<any>(n, 'FontFace', FONT) as FontFace, lh = prop(n, 'LineHeight', 1), scaled = prop(n, 'TextScaled', false), asked = get<number>(n, 'TextSize'), truncate = cut ? prop(n, 'TextTruncate', 'None') : 'None'
  const at = (size: number, wrap: boolean): Measured => {
    // A size of its own grows with the label's.
    const sized = (px: number, f: FontFace) => px * (!scaled && f.family.startsWith('Legacy') ? LEGACY : 1), base = sized(size, font)
    const looks = rs.map(r => { const f: Face = faceOf(font, r.look); return { font: r.look.small ? { ...f, small: true } : f, size: sized(r.look.size === undefined ? size : r.look.size * size / Math.max(1, asked), f), look: r.look } })
    const line = (a: number, b: number, tail = ''): Line => {
      const parts: Part[] = []; let i = 0
      rs.forEach((r, j) => { const t = s.slice(Math.max(a, i), Math.min(b, i + r.text.length)); i += r.text.length; if (t) parts.push({ ...looks[j]!, text: t, width: 0 }) })
      if (tail) { if (parts.length) parts.at(-1)!.text += tail; else parts.push({ font, size: base, look: {}, text: tail, width: 0 }) }
      for (const p of parts) p.width = measure(p.text, p.font, p.size)
      return { text: s.slice(a, b) + tail, parts, width: parts.reduce((t, p) => t + p.width, 0), size: tall(parts, measure.ascent ?? (() => 0.8)) || base }
    }
    let spans = breaks(s, rs.length === 1 ? (a, b) => measure(s.slice(a, b), looks[0]!.font, looks[0]!.size) : (a, b) => line(a, b).width, wrap ? w : undefined)
    const high = (ls: Line[]) => ls.reduce((t, l, i) => t + l.size * (i < ls.length - 1 ? lh : 1), 0)
    let lines = spans.map(([a, b]) => line(a, b)), short = false
    if (truncate !== 'None') {
      while (lines.length > 1 && high(lines) > h + 0.5) { lines.pop(); short = true }
      const from = spans[lines.length - 1]?.[0] ?? 0, last = lines.at(-1)
      if (last && (short || last.width > w + 0.5)) {
        short = true; let end = from + last.text.length
        const whole = (e: number) => truncate === 'SplitWord' || e === from || /\s/.test(s[e] ?? ' ') && !/\s/.test(s[e - 1]!)
        let fit = -1; for (let e = end; e > from; e--) if (whole(e) && line(from, e, '...').width <= w) { fit = e; break }
        if (fit < 0) for (let e = end; e >= from; e--) if (e === from || line(from, e, '...').width <= w) { fit = e; break }
        lines[lines.length - 1] = line(from, fit, '...')
      }
    }
    return { lines, size: base, width: Math.max(0, ...lines.map(l => l.width)), height: high(lines), ...(short ? { cut: true } : {}) }
  }
  if (!scaled) return at(asked * k, prop(n, 'TextWrapped', false))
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

interface Placed extends Area { node: Node; k: number; area?: Area; pk?: number }

function arrange(n: Node, area: Area, k: number, measure: Measure, natural = false): Placed[] {
  const nodes = kids(n), list = child(n, 'UIListLayout'), grid = child(n, 'UIGridLayout')
  if (!list && !grid) return nodes.map(c => {
    const s = size(c, area, k, measure), p = prop<UDim2>(c, 'Position', [0, 0, 0, 0]), a = prop<Vec2>(c, 'AnchorPoint', [0, 0])
    return { node: c, k: s.k, w: s.w, h: s.h, x: area.x + p[0] * area.w + p[1] * k - a[0] * s.w, y: area.y + p[2] * area.h + p[3] * k - a[1] * s.h }
  })
  const flow = (list ?? grid)!
  const by = get<string>(flow, 'SortOrder')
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

/** A ScrollingFrame's canvas. Its CanvasSize is a fraction of the frame's parent, not of the frame. */
function canvas(p: Placed, measure: Measure): NonNullable<Box['canvas']> {
  const n = p.node, cs = get<UDim2>(n, 'CanvasSize'), auto = get<string>(n, 'AutomaticCanvasSize'), dir = get<boolean>(n, 'ScrollingEnabled') ? get<string>(n, 'ScrollingDirection') : '', bar = get<number>(n, 'ScrollBarThickness') * p.k
  const area = p.area ?? p, given = [cs[0] * area.w + cs[1] * p.k, cs[2] * area.h + cs[3] * p.k] as const
  let w = Math.max(p.w, given[0]), h = Math.max(p.h, given[1]), v = false, hz = false, ww = p.w, wh = p.h
  // A bar can take room, and with less room another bar can be needed.
  for (let i = 0; i < 3; i++) {
    const vi = get<string>(n, 'VerticalScrollBarInset'), hi = get<string>(n, 'HorizontalScrollBarInset')
    ww = Math.max(0, p.w - (vi === 'Always' || (vi === 'ScrollBar' && v) ? bar : 0)); wh = Math.max(0, p.h - (hi === 'Always' || (hi === 'ScrollBar' && hz) ? bar : 0))
    w = Math.max(ww, given[0]); h = Math.max(wh, given[1])
    if (auto !== 'None') {
      const q = pad(n, w, h, p.k), e = extent(n, { w: Math.max(0, w - q.l - q.r), h: Math.max(0, h - q.t - q.b) }, p.k, measure)
      if (auto.includes('X')) w = Math.max(w, e.w + q.l + q.r)
      if (auto.includes('Y')) h = Math.max(h, e.h + q.t + q.b)
    }
    v = dir.includes('Y') && h > wh + 0.5; hz = dir.includes('X') && w > ww + 0.5
  }
  const at = get<Vec2>(n, 'CanvasPosition')
  return { w, h, v, hz, bar, x: Math.max(0, Math.min(w - ww, at[0] * p.k)), y: Math.max(0, Math.min(h - wh, at[1] * p.k)) }
}

function build(p: Placed, measure: Measure): Box {
  const c = p.node.class === 'ScrollingFrame' ? canvas(p, measure) : undefined, w = c?.w ?? p.w, h = c?.h ?? p.h
  const i = pad(p.node, w, h, p.k)
  const area = { x: p.x - (c?.x ?? 0) + i.l, y: p.y - (c?.y ?? 0) + i.t, w: Math.max(0, w - i.l - i.r), h: Math.max(0, h - i.t - i.b) }
  const box: Box = { node: p.node, x: p.x, y: p.y, w: p.w, h: p.h, k: p.k, area: p.area ?? p, pk: p.pk ?? p.k, children: arrange(p.node, area, p.k, measure).map(c => build({ ...c, area, pk: p.k }, measure)) }
  if (c) box.canvas = c
  if (isText(p.node)) box.text = text(p.node, area.w, area.h, p.k, measure, true)
  return box
}

/** A ScreenGui in a viewport that has no insets. */
export const layout = (screen: Node, w: number, h: number, measure: Measure): Box => place(screen, { x: 0, y: 0, w, h }, measure)
const place = (screen: Node, a: Area, measure: Measure) => build({ node: screen, ...a, k: prop(child(screen, 'UIScale'), 'Scale', 1) }, measure)

/** What the device keeps for itself at each edge. */
export interface Insets { left: number; top: number; right: number; bottom: number }
/** The strip Roblox keeps for its own buttons, and how far along it those reach. Measured in a playtest, Dec 2026. */
export const TOPBAR = { height: 58, buttons: 164, middle: 34 }

/** Where a ScreenGui lies on a device, by its ScreenInsets. */
export function screenArea(how: string, w: number, h: number, i: Insets): Area {
  if (how === 'None') return { x: 0, y: 0, w, h }
  const a = { x: i.left, y: i.top, w: w - i.left - i.right, h: h - i.top - i.bottom }
  if (how === 'CoreUISafeInsets') return { ...a, y: a.y + TOPBAR.height, h: a.h - TOPBAR.height }
  if (how === 'TopbarSafeInsets') return { ...a, x: a.x + TOPBAR.buttons, w: a.w - TOPBAR.buttons, h: TOPBAR.height }
  return a
}
export function layoutScreen(screen: Node, w: number, h: number, insets: Insets, measure: Measure): Box {
  const how = get<string>(screen, 'ScreenInsets'), box = place(screen, screenArea(how, w, h, insets), measure)
  // Not with CoreUISafeInsets, though Studio's edit view, which has no top bar, makes it look so.
  if (how === 'DeviceSafeInsets' && get(screen, 'SafeAreaCompatibility') !== 'None')
    for (const c of box.children) if (!prop(c.node, 'Rotation', 0) && c.x <= box.x + 0.5 && c.y <= box.y + 0.5 && c.x + c.w >= box.x + box.w - 0.5 && c.y + c.h >= box.y + box.h - 0.5) c.bleed = { x: 0, y: 0, w, h }
  return box
}

/** Children from the back to the front. */
export function painted(b: Box): Box[] {
  const z = (c: Box) => prop(c.node, 'ZIndex', 1), at = new Map(b.node.children?.map((c, i) => [c, i]))
  return [...b.children].sort((p, q) => z(p) - z(q) || at.get(p.node)! - at.get(q.node)!)
}

/** Where lines start and end: broken at spaces, or inside a word that is wider than a line on its own. `width` measures from one place to another. */
export function breaks(s: string, width: (from: number, to: number) => number, wrap?: number): [number, number][] {
  const out: [number, number][] = [], end = (a: number, b: number) => { while (b > a && /\s/.test(s[b - 1]!)) b--; return b }
  let at = 0
  for (const para of s.split('\n')) {
    const a = at, b = a + para.length; at = b + 1
    if (wrap === undefined || width(a, b) <= wrap) { out.push([a, b]); continue }
    let line = a, i = a
    for (const word of para.split(/(?<=\s)/)) {
      let from = i; const to = i += word.length
      if (width(line, end(line, to)) <= wrap) continue
      if (from > line) out.push([line, end(line, from)])
      while (width(from, end(from, to)) > wrap && to - from > 1) {
        let n = 1
        while (n < to - from && width(from, from + n + 1) <= wrap) n++
        out.push([from, from + n]); from += n
      }
      line = from
    }
    out.push([line, end(line, b)])
  }
  return out
}
