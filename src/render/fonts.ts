// Roblox fonts, by family and weight. TextSize is the height of a line, not the em, so each face needs its own ratio.

import type { FontFace } from '../core/model.ts'
import { wrapLines, type Measure } from '../core/layout.ts'

interface Family { name: string; faces: { name: string; weight: number; style: string; assetId: string }[] }
const probe = document.createElement('canvas').getContext('2d')!
interface Face { css: string; em: number; ascent: number }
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
  const ff = new FontFace_(css, `url("${base}/${face.assetId.replace('rbxasset://fonts/', '')}")`)
  document.fonts.add(await ff.load())
  probe.font = `1000px "${css}"`
  const m = probe.measureText('x')
  const line = (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 1000
  faces.set(key(f), { css, em: 1 / line, ascent: m.fontBoundingBoxAscent / 1000 / line })
}
const FontFace_ = window.FontFace

export const hasFont = (f: FontFace) => faces.has(key(f))
/** Until its own has come, text is set in the first one that was loaded. */
export const face = (f: FontFace): Face => { const x = faces.get(key(f)) ?? faces.values().next().value; if (!x) throw new Error('No font is loaded'); return x }
/** The engine sets glyphs half a pixel bigger than TextSize asks for, at every size, and leaves the line height alone.
 *  Measured in Studio with spike/probe.ts. */
export const cssFont = (f: FontFace, size: number) => `${(size + 0.5) * face(f).em}px "${face(f).css}"`
export const measure: Measure = (text, font, size, wrap) => {
  probe.font = cssFont(font, size)
  return wrapLines(text, s => probe.measureText(s).width, wrap)
}
