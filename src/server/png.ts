// Just enough PNG to get an image ready for Roblox: trimmed, made small enough, and without dark edges.

import { crc32, deflateSync, inflateSync } from 'node:zlib'

export interface Raster { w: number; h: number; /** RGBA, not premultiplied. */ px: Uint8Array }
const MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
/** Large enough for anything real, small enough not to fill the memory. */
const MOST = 40e6

/** What a file is, from its own bytes and not its name. */
export function measure(b: Buffer): { ext: 'png' | 'jpg'; w: number; h: number } {
  if (b.length > 24 && b.subarray(0, 8).equals(MAGIC)) return sized('png', b.readUInt32BE(16), b.readUInt32BE(20))
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue }
      const m = b[i + 1]!; if (m === 0xff) { i++; continue }
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return sized('jpg', b.readUInt16BE(i + 7), b.readUInt16BE(i + 5))
      i += m === 0x01 || (m >= 0xd0 && m <= 0xd9) ? 2 : 2 + b.readUInt16BE(i + 2)
    }
  }
  throw new Error('Only PNG and JPEG images can go to Roblox')
}
function sized(ext: 'png' | 'jpg', w: number, h: number) { if (!w || !h || w * h > MOST) throw new Error(`An image of ${w} × ${h} is not one this can use`); return { ext, w, h } }

/** null for the kinds that are rare: interlaced, 16 bits, or fewer than 8. */
export function decode(b: Buffer): Raster | null {
  const { ext, w, h } = measure(b); if (ext !== 'png' || b[24] !== 8 || b[28] !== 0) return null
  const type = b[25]!, n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type]; if (!n) return null
  const data: Buffer[] = []; let plt: Buffer = Buffer.alloc(0), clear: Buffer = Buffer.alloc(0)
  for (let i = 8; i + 12 <= b.length;) { const len = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8), d = b.subarray(i + 8, i + 8 + len); if (t === 'IDAT') data.push(d); else if (t === 'PLTE') plt = d; else if (t === 'tRNS') clear = d; else if (t === 'IEND') break; i += 12 + len }
  if (clear.length && type !== 3) return null
  const row = w * n, raw = inflateSync(Buffer.concat(data), { maxOutputLength: (row + 1) * h }), out = new Uint8Array(w * h * 4), cur = new Uint8Array(row), up = new Uint8Array(row)
  if (raw.length < (row + 1) * h) throw new Error('The image is cut short')
  for (let y = 0; y < h; y++) {
    const at = y * (row + 1), f = raw[at]!
    for (let x = 0; x < row; x++) {
      const a = x >= n ? cur[x - n]! : 0, u = up[x]!, c = x >= n ? up[x - n]! : 0; let p = 0
      if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1
      else if (f === 4) { const q = a + u - c, da = Math.abs(q - a), du = Math.abs(q - u), dc = Math.abs(q - c); p = da <= du && da <= dc ? a : du <= dc ? u : c }
      cur[x] = raw[at + 1 + x]! + p
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, s = x * n, v = cur[s]!
      if (type === 3) { out[o] = plt[v * 3]!; out[o + 1] = plt[v * 3 + 1]!; out[o + 2] = plt[v * 3 + 2]!; out[o + 3] = clear[v] ?? 255 }
      else if (type < 3 && n === 1 || type === 4) { out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = n === 2 ? cur[s + 1]! : 255 }
      else { out[o] = v; out[o + 1] = cur[s + 1]!; out[o + 2] = cur[s + 2]!; out[o + 3] = n === 4 ? cur[s + 3]! : 255 }
    }
    up.set(cur)
  }
  return { w, h, px: out }
}

export function encode(r: Raster): Buffer {
  const row = r.w * 4, raw = Buffer.alloc((row + 1) * r.h)
  for (let y = 0; y < r.h; y++) {
    // Paeth for all: near the best for art like this, and simple.
    const at = y * (row + 1); raw[at] = 4
    for (let x = 0; x < row; x++) { const i = y * row + x, a = x >= 4 ? r.px[i - 4]! : 0, u = y ? r.px[i - row]! : 0, c = y && x >= 4 ? r.px[i - row - 4]! : 0, q = a + u - c, da = Math.abs(q - a), du = Math.abs(q - u), dc = Math.abs(q - c); raw[at + 1 + x] = r.px[i]! - (da <= du && da <= dc ? a : du <= dc ? u : c) }
  }
  const chunk = (t: string, d: Buffer) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b }
  const head = Buffer.alloc(13); head.writeUInt32BE(r.w, 0); head.writeUInt32BE(r.h, 4); head[8] = 8; head[9] = 6
  return Buffer.concat([MAGIC, chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 8 })), chunk('IEND', Buffer.alloc(0))])
}

/** How much of it can be seen through, 0 to 1. */
export function clearness(r: Raster): number { let n = 0; for (let i = 3; i < r.px.length; i += 4) if (r.px[i]! < 16) n++; return n / (r.w * r.h) }

/** Without the empty space around it. Faint specks do not count as something. */
export function trim(r: Raster, pad = 2): Raster {
  let l = r.w, t = r.h, x1 = -1, y1 = -1
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.px[(y * r.w + x) * 4 + 3]! > 12) { if (x < l) l = x; if (x > x1) x1 = x; if (y < t) t = y; y1 = y }
  if (x1 < 0) throw new Error('The image is empty')
  l = Math.max(0, l - pad); t = Math.max(0, t - pad); x1 = Math.min(r.w - 1, x1 + pad); y1 = Math.min(r.h - 1, y1 + pad)
  const w = x1 - l + 1, h = y1 - t + 1, px = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) px.set(r.px.subarray(((y + t) * r.w + l) * 4, ((y + t) * r.w + l + w) * 4), y * w * 4)
  return { w, h, px }
}

/** Its longer side no more than this. Each new pixel is the mean of what it covers, weighted by how solid that is. */
export function shrink(r: Raster, most: number): Raster {
  const k = most / Math.max(r.w, r.h); if (k >= 1) return r
  const w = Math.max(1, Math.round(r.w * k)), h = Math.max(1, Math.round(r.h * k)), px = new Uint8Array(w * h * 4), sx = r.w / w, sy = r.h / h
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let R = 0, G = 0, B = 0, A = 0, W = 0; const x0 = x * sx, x1 = x0 + sx, y0 = y * sy, y1 = y0 + sy
    for (let j = Math.floor(y0); j < Math.min(r.h, Math.ceil(y1)); j++) { const hy = Math.min(y1, j + 1) - Math.max(y0, j); for (let i = Math.floor(x0); i < Math.min(r.w, Math.ceil(x1)); i++) { const c = hy * (Math.min(x1, i + 1) - Math.max(x0, i)), o = (j * r.w + i) * 4, a = r.px[o + 3]! * c; R += r.px[o]! * a; G += r.px[o + 1]! * a; B += r.px[o + 2]! * a; A += a; W += c } }
    const o = (y * w + x) * 4; if (A > 0) { px[o] = Math.round(R / A); px[o + 1] = Math.round(G / A); px[o + 2] = Math.round(B / A) } px[o + 3] = Math.round(A / W)
  }
  return { w, h, px }
}

/** Takes a plain backdrop away, coming in from the outside only, so what is inside a frame stays whole whatever its
 *  color. null if there is no such backdrop. One that is clear already is left as it is, unless pure magenta or green is still there within a clear edge. */
export function cutout(r: Raster): Raster | null {
  const n = r.w * r.h, rim: number[] = []; for (let x = 0; x < r.w; x++) rim.push(x, n - 1 - x); for (let y = 0; y < r.h; y++) rim.push(y * r.w, y * r.w + r.w - 1)
  const none = (i: number) => r.px[i * 4 + 3]! < 16, middle = (of: number[]) => [0, 1, 2].map(c => of.map(i => r.px[i * 4 + c]!).sort((p, q) => p - q)[of.length >> 1]!)
  let back = middle(rim), near_ = 60
  if (rim.filter(none).length > rim.length * 0.5) {
    // The first thing in from each side, past the soft pixels at its very edge.
    const first: number[] = [], look = (from: number, step: number, long: number) => { let k = 0; while (k < long && r.px[(from + k * step) * 4 + 3]! < 250) k++; if (k + 2 < long) first.push(from + (k + 2) * step) }
    for (let x = 0; x < r.w; x++) { look(x, r.w, r.h); look(n - 1 - x, -r.w, r.h) } for (let y = 0; y < r.h; y++) { look(y * r.w, 1, r.w); look(y * r.w + r.w - 1, -1, r.w) }
    if (!first.length) return r
    back = middle(first); const [R, G, B] = back as [number, number, number]; if (!(R > 200 && G < 70 && B > 200 || G > 200 && R < 70 && B < 70)) return r
    near_ = 90
  }
  const far = (i: number) => none(i) ? 0 : Math.hypot(r.px[i * 4]! - back[0]!, r.px[i * 4 + 1]! - back[1]!, r.px[i * 4 + 2]! - back[2]!)
  if (rim.filter(i => far(i) < near_).length < rim.length * 0.6) return null
  const px = r.px.slice(), depth = new Uint8Array(n); let line: number[] = []
  const around = (i: number) => { const x = i % r.w; return [x ? i - 1 : -1, x < r.w - 1 ? i + 1 : -1, i - r.w, i + r.w < n ? i + r.w : -1].filter(j => j >= 0) }
  for (const i of rim) if (!depth[i] && far(i) < near_) { depth[i] = 1; line.push(i) }
  for (let i = line.pop(); i !== undefined; i = line.pop()) { px.fill(0, i * 4, i * 4 + 4); for (const j of around(i)) if (!depth[j] && far(j) < near_) { depth[j] = 1; line.push(j) } }
  // The edge is part backdrop: each pixel there takes the color of what is just inside it, and is as solid as it is unlike the backdrop.
  line = []; for (let i = 0; i < n; i++) if (depth[i] === 1) line.push(i)
  for (let d = 2; d <= 4; d++) { const on: number[] = []; for (const i of line) for (const j of around(i)) if (!depth[j]) { depth[j] = d; on.push(j) } line = on }
  for (let i = 0; i < n; i++) if (depth[i]! > 1) {
    const x = i % r.w, y = (i - x) / r.w; let best = -1, near = 1e9
    for (let v = Math.max(0, y - 4); v <= Math.min(r.h - 1, y + 4); v++) for (let u = Math.max(0, x - 4); u <= Math.min(r.w - 1, x + 4); u++) { const j = v * r.w + u, q = (u - x) ** 2 + (v - y) ** 2; if (!depth[j] && q < near) { near = q; best = j } }
    if (best < 0) continue
    const solid = Math.min(1, far(i) / Math.max(1, far(best))); if (solid > 0.92) continue
    for (let c = 0; c < 3; c++) px[i * 4 + c] = r.px[best * 4 + c]!; px[i * 4 + 3] = Math.round(solid * 255)
  }
  return { ...r, px }
}

/** Where a frame can be stretched, as SliceCenter has it: left, top, right and bottom of the middle part. From the middle
 *  outward, for as long as each column, and each row, is like the middle one. null if that is too little to stretch. */
export function slices(r: Raster): [number, number, number, number] | null {
  const at = (x: number, y: number, c: number) => { const o = (y * r.w + x) * 4; return c === 3 ? r.px[o + 3]! : r.px[o + c]! * r.px[o + 3]! / 255 }
  // A pixel or two may differ: edges are drawn soft, and never quite straight.
  const run = (n: number, across: number, px: (i: number, j: number, c: number) => number): [number, number] | null => {
    const mid = n >> 1, spare = Math.max(1, Math.round(across * 0.004)), like = (i: number) => { let off = 0; for (let j = 0; j < across; j++) for (let c = 0; c < 4; c++) if (Math.abs(px(i, j, c) - px(mid, j, c)) > 60) { if (++off > spare) return false; break } return true }
    let a = mid, b = mid; while (a > 0 && like(a - 1)) a--; while (b < n - 1 && like(b + 1)) b++
    // A little inside, so that nothing of a corner is blended into the part that stretches.
    const inset = Math.max(1, Math.round(n * 0.008)); a = Math.max(1, a + inset); b = Math.min(n - 1, b + 1 - inset)
    return b - a >= Math.max(4, n * 0.12) ? [a, b] : null
  }
  const x = run(r.w, r.h, (i, j, c) => at(i, j, c)), y = run(r.h, r.w, (i, j, c) => at(j, i, c)); return x && y && [x[0], y[0], x[1], y[1]]
}

/** Roblox blends a pixel with its neighbors' color even where they are clear, so black hidden there shows as a dark
 *  edge. This carries the nearest color outward, under what is clear. */
export function bleed(r: Raster, steps = 8): Raster {
  const px = r.px.slice(), n = r.w * r.h, has = new Uint8Array(n); let edge: number[] = []
  for (let i = 0; i < n; i++) if (px[i * 4 + 3]!) { has[i] = 1; edge.push(i) } else px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 0
  let R = 0, G = 0, B = 0
  for (const i of edge) { R += px[i * 4]!; G += px[i * 4 + 1]!; B += px[i * 4 + 2]! }
  for (let s = 0; s < steps && edge.length; s++) {
    const on: number[] = []
    for (const i of edge) { const x = i % r.w; for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < r.w - 1], [i - r.w, i >= r.w], [i + r.w, i < n - r.w]] as const) if (ok && !has[j]) { has[j] = 1; px[j * 4] = px[i * 4]!; px[j * 4 + 1] = px[i * 4 + 1]!; px[j * 4 + 2] = px[i * 4 + 2]!; on.push(j) } }
    edge = on
  }
  // Farther out one color does for all, which also keeps the file small.
  const c = has.reduce((a, b) => a + b, 0) || 1; let k = 0; for (let i = 0; i < n; i++) if (px[i * 4 + 3]) k++
  k ||= c; for (let i = 0; i < n; i++) if (!has[i]) { px[i * 4] = R / k; px[i * 4 + 1] = G / k; px[i * 4 + 2] = B / k }
  return { ...r, px }
}
