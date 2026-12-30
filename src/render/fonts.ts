// Roblox fonts, by family and weight. TextSize is the height of a line, not the em, so each face needs its own ratio.

import type { FontFace } from '../core/model.ts'
import type { Face as Set, Measure } from '../core/layout.ts'

interface Family { name: string; faces: { name: string; weight: number; style: string; assetId: string }[] }
const probe = document.createElement('canvas').getContext('2d')!
interface Face { css: string; em: number; ascent: number; /** Whether it has small capitals; without them the engine leaves letters as they are. */ caps: boolean; /** Whether it is italic itself; if not, one is made by leaning it. */ italic: boolean }
const faces = new Map<string, Face>()
const key = (f: FontFace) => `${f.family}/${f.weight ?? 400}/${!!f.italic}`

/** Load what Studio would use for this: the nearest weight the family has. `base` serves Studio's content/fonts folder. */
export async function loadFont(f: FontFace, base = '/rbxfonts') {
  if (faces.has(key(f))) return
  const got = await fetch(`${base}/families/${f.family}.json`)
  if (!got.ok) throw new Error(`${f.family} is not one of Studio's fonts`)
  const family: Family = await got.json()
  const want = f.weight ?? 400, style = f.italic ? 'italic' : 'normal'
  family.faces = family.faces.filter(x => x.assetId.startsWith('rbxasset://')) // the rest are downloads
  if (!family.faces.length) throw new Error(`${f.family} is a download in Studio, so it can't be shown here`)
  const pool = family.faces.some(x => x.style === style) ? family.faces.filter(x => x.style === style) : family.faces
  const face = pool.reduce((a, b) => Math.abs(b.weight - want) < Math.abs(a.weight - want) ? b : a)
  const css = `rbx-${key(f).replace(/[^a-z0-9]/gi, '-')}`
  const file = await fetch(`${base}/${face.assetId.replace('rbxasset://fonts/', '')}`); if (!file.ok) throw new Error(`${f.family} could not be read`)
  const data = await file.arrayBuffer(), ff = new FontFace_(css, data), bytes = new Uint8Array(data), smcp = [0x73, 0x6d, 0x63, 0x70]
  document.fonts.add(await ff.load())
  probe.font = `1000px "${css}"`
  const m = probe.measureText('x')
  const line = (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 1000
  faces.set(key(f), { css, em: 1 / line, ascent: m.fontBoundingBoxAscent / 1000 / line, caps: bytes.some((_, i) => smcp.every((c, j) => bytes[i + j] === c)), italic: face.style === 'italic' })
}
const FontFace_ = window.FontFace

export const hasFont = (f: FontFace) => faces.has(key(f))
/** Until its own has come, text is set in the first one that was loaded. */
export const face = (f: FontFace): Face => { const x = faces.get(key(f)) ?? faces.values().next().value; if (!x) throw new Error('No font is loaded'); return x }
/** The engine sets glyphs half a pixel bigger than TextSize asks for, at every size, and leaves the line height alone.
 *  Measured in Studio with spike/probe.ts. */
export const cssFont = (f: Set, size: number) => `${f.italic && !face(f).italic ? 'italic ' : ''}${f.small && face(f).caps ? 'small-caps ' : ''}${(size + 0.5) * face(f).em}px "${face(f).css}"`
export const measure: Measure = (text, font, size) => { probe.font = cssFont(font, size); return probe.measureText(text).width }
measure.ascent = f => face(f).ascent
