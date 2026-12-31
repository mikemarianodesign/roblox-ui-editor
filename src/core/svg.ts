// Roblox has no SVG, so one becomes a PNG on its way in. How big it is, and how big to draw it.

/** The most Roblox shows of an image, and the least that stays sharp when a small icon is made bigger. */
const MOST = 1024, LEAST = 256
const UNITS: Record<string, number> = { '': 1, px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 }
const length = (v: string | null) => { const m = /^\s*(\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z%]*)\s*$/i.exec(v ?? ''), n = m && UNITS[m[2]!.toLowerCase()] ? +m[1]! * UNITS[m[2]!.toLowerCase()]! : 0; return n > 0 && Number.isFinite(n) ? n : null }

/** From what the svg element says: its own size, the view box to give it, and the bitmap to draw. */
export function svgSize(width: string | null, height: string | null, viewBox: string | null) {
  const b = (viewBox ?? '').trim().split(/[\s,]+/).map(Number), box = b.length === 4 && b.every(Number.isFinite) && b[2]! > 0 && b[3]! > 0 ? b : null
  let w = length(width), h = length(height)
  if (box) { if (w && !h) h = w * box[3]! / box[2]!; else if (h && !w) w = h * box[2]! / box[3]!; else if (!w) [w, h] = [box[2]!, box[3]!] }
  w ??= 300; h ??= 150
  const long = Math.max(w, h), k = Math.min(MOST, Math.max(LEAST, long * 4)) / long
  return { w, h, viewBox: (box ?? [0, 0, w, h]).join(' '), bitmap: [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))] as [number, number] }
}
/** Text that is an SVG, such as what a design tool puts on the clipboard. */
export const isSvg = (t: string) => /^\uFEFF?\s*(?:<\?xml[^>]*>\s*|<!DOCTYPE[^>]*>\s*|<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(t.slice(0, 20_000))
