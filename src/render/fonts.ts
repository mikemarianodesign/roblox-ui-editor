// Roblox fonts, by family and weight. TextSize is the height of a line, not the em, so each face needs its own ratio.

import { fontAsset, fontName } from '../core/fonts.ts'
import type { FontFace } from '../core/model.ts'
import type { Face as Set, Measure } from '../core/layout.ts'

interface Family { name: string; faces: { name: string; weight: number; style: string; assetId: string }[] }
const probe = document.createElement('canvas').getContext('2d')!
interface Face { css: string; em: number; ascent: number; /** Whether it has small capitals; without them the engine leaves letters as they are. */ caps: boolean; /** Whether it is italic itself; if not, one is made by leaning it. */ italic: boolean; /** Whether the engine has to make it bold. */ thin: boolean }
const faces = new Map<string, Face>()
const key = (f: FontFace) => `${f.family}/${f.weight ?? 400}/${!!f.italic}`

const SMCP = [0x73, 0x6d, 0x63, 0x70]
const says = (b: Uint8Array, word: number[]) => { for (let i = b.indexOf(word[0]!); i >= 0; i = b.indexOf(word[0]!, i + 1)) if (word.every((c, j) => b[i + j] === c)) return true; return false }
const FontFace_ = window.FontFace
/** The line gap of a font, in ems. The engine counts it in the height of a line; the browser leaves it out of its measures. */
function gapOf(data: ArrayBuffer): number {
  const v = new DataView(data), at = (tag: string) => { for (let i = 0, n = v.getUint16(4); i < n; i++) { const o = 12 + i * 16; if (String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)) === tag) return v.getUint32(o + 8) } }
  try { const head = at('head'), hhea = at('hhea'); return head === undefined || hhea === undefined ? 0 : Math.max(0, v.getInt16(hhea + 8)) / v.getUint16(head + 18) } catch { return 0 }
}
/** Load what Studio would use for this: the weight itself or, without it, 700 from 600 up and 400 below, not the nearest one. `base` serves Studio's content/fonts folder; what is an asset comes
 *  from Roblox through the server here. Answers with a word to the person if another weight had to do. */
export async function loadFont(f: FontFace, base = '/rbxfonts'): Promise<string | void> {
  if (faces.has(key(f))) return
  const asset = fontAsset(f.family), got = await fetch(asset ? `/api/font?id=${asset}` : `${base}/families/${encodeURIComponent(f.family)}.json`)
  if (!got.ok) throw new Error(asset ? `The font ${fontName(f.family)} could not be downloaded` : `${f.family} is not one of Studio's fonts`)
  const family: Family = await got.json(), want = f.weight ?? 400, style = f.italic ? 'italic' : 'normal'
  const best = (of: Family['faces']) => { const pool = of.some(x => x.style === style) ? of.filter(x => x.style === style) : of; const near = (w: number) => pool.reduce((a, b) => Math.abs(b.weight - w) < Math.abs(a.weight - w) ? b : a); return !pool.length ? undefined : pool.find(x => x.weight === want) ?? near(want >= 600 ? 700 : 400) }
  const read = async (x: Family['faces'][number]) => { const id = fontAsset(x.assetId), r = await fetch(id ? `/api/font?id=${id}` : `${base}/${x.assetId.replace('rbxasset://fonts/', '')}`); if (!r.ok) throw new Error(`${fontName(f.family)} ${x.weight} could not be ${id ? 'downloaded' : 'read'}`); return r.arrayBuffer() }
  let face = best(family.faces), note: string | undefined; if (!face) throw new Error(`${fontName(f.family)} has no fonts in it`)
  // Offline, a weight that is on disk is better than none.
  const data = await read(face).catch(e => { const other = best(family.faces.filter(x => x.assetId.startsWith('rbxasset://'))); if (!other || other === face) throw e; note = `${(e as Error).message}: ${other.weight} is shown instead`; face = other; return read(other) })
  const css = `rbx-${key(f).replace(/[^a-z0-9]/gi, '-')}`, ff = new FontFace_(css, data)
  document.fonts.add(await ff.load())
  probe.font = `1000px "${css}"`
  const m = probe.measureText('x')
  const line = (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 1000 + gapOf(data)
  faces.set(key(f), { css, em: 1 / line, ascent: m.fontBoundingBoxAscent / 1000 / line, caps: says(new Uint8Array(data), SMCP), italic: face.style === 'italic', thin: want >= 600 && face.weight < 600 })
  return note
}

export const hasFont = (f: FontFace) => faces.has(key(f))
/** Until its own has come, text is set in the first one that was loaded. */
export const face = (f: FontFace): Face => { const x = faces.get(key(f)) ?? faces.values().next().value; if (!x) throw new Error('No font is loaded'); return x }
/** The engine sets glyphs half a pixel bigger than TextSize asks for, at every size, and leaves the line height alone.
 *  Measured in Studio with spike/probe.ts. */
export const cssFont = (f: Set, size: number) => `${f.italic && !face(f).italic ? 'italic ' : ''}${f.small && face(f).caps ? 'small-caps ' : ''}${(size + 0.5) * face(f).em}px "${face(f).css}"`
/** A family without a bold gets one made, from 600 up: every letter grows by this much, to the right and up. The width stays. */
export const growth = (f: Set, size: number) => face(f).thin ? (size + 0.5) * face(f).em / 24 : 0
export const measure: Measure = (text, font, size) => { probe.font = cssFont(font, size); return probe.measureText(text).width }
measure.ascent = f => face(f).ascent
