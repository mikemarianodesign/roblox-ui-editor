// The tags of RichText, read as the engine reads them (checked in Studio, Dec 2026): it is strict XML, and text with one
// mistake in it is shown whole, tags and all. A tag that is well formed but unknown goes, and what is in it stays.

import { get, isText, type FontFace, type Node } from './model.ts'
import faces from './faces.json' with { type: 'json' }

export interface RunStroke { color: string; thickness: number; transparency: number; join: 'round' | 'bevel' | 'miter'; scaled: boolean }
/** What a run says for itself; the rest is the label's. */
export interface Look { color?: string; transparency?: number; size?: number; font?: Partial<FontFace>; under?: boolean; struck?: boolean; small?: boolean; upper?: boolean; mark?: { color: string; transparency: number }; stroke?: RunStroke }
export interface Run { text: string; look: Look }

const NAMED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }
const plain = (s: string) => s.replace(/&(?:(\w+)|#(\d+)|#x([\da-f]+));/gi, (all, name, dec, hex) => { if (name !== undefined) return Object.hasOwn(NAMED, name) ? NAMED[name]! : all; const n = dec ? Number(dec) : parseInt(hex, 16); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all })
const WEIGHTS: Record<string, number> = { thin: 100, extralight: 200, light: 300, regular: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, heavy: 900 }

class Wrong extends Error {}
const no = (): never => { throw new Wrong() }
const number = (s: string) => /^\s*[+-]?(\d+\.?\d*|\.\d+)\s*$/.test(s) ? Number(s) : no()
function color(s: string): string {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s)?.[1]; if (h) return '#' + (h.length === 3 ? [...h].map(c => c + c).join('') : h).toLowerCase()
  const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(s) ?? no(); return '#' + [m[1], m[2], m[3]].map(v => Math.min(255, Number(v)).toString(16).padStart(2, '0')).join('')
}
const weight = (s: string) => WEIGHTS[s.toLowerCase()] ?? (/^[1-9]00$/.test(s) ? Number(s) : no())
const unit = (s: string) => Math.max(0, Math.min(1, number(s)))

function look(tag: string, a: Map<string, string>, on: Look): Look {
  const has = <T>(k: string, read: (s: string) => T): T | undefined => { const v = a.get(k); return v === undefined ? undefined : read(v) }
  const out: Look = { ...on }
  if (tag === 'b') out.font = { ...on.font, weight: 700 }
  else if (tag === 'i') out.font = { ...on.font, italic: true }
  else if (tag === 'u') out.under = true
  else if (tag === 's') out.struck = true
  else if (tag === 'uc' || tag === 'uppercase') out.upper = true
  else if (tag === 'sc' || tag === 'smallcaps') out.small = true
  else if (tag === 'mark') out.mark = { color: has('color', color) ?? '#ffff00', transparency: has('transparency', unit) ?? 0 }
  else if (tag === 'stroke') {
    const join = (has('joins', s => /^(round|bevel|miter)$/i.test(s) ? s.toLowerCase() : no()) ?? 'round') as RunStroke['join']
    out.stroke = { color: has('color', color) ?? '#000000', thickness: has('thickness', number) ?? 1, transparency: has('transparency', unit) ?? 0, join, scaled: (has('sizing', s => /^(fixed|scaled)$/i.test(s) ? s.toLowerCase() : no()) ?? 'fixed') === 'scaled' }
  } else if (tag === 'font') {
    const face = has('face', s => (Object.hasOwn(faces, s) ? faces[s as keyof typeof faces] : no()) as FontFace), family = has('family', s => s.replace(/^rbxasset:\/\/fonts\/families\/(.+)\.json$/, '$1')), w = has('weight', weight)
    if (face || family !== undefined || w !== undefined) out.font = { ...on.font, ...face, ...(family !== undefined ? { family } : {}), ...(w !== undefined ? { weight: w } : {}) }
    out.color = has('color', color) ?? on.color; out.transparency = has('transparency', unit) ?? on.transparency
    out.size = has('size', s => { const n = number(s); return Number.isInteger(n) ? Math.max(1, n) : no() }) ?? on.size
  }
  return out
}

/** The runs of a text, or null if it is not well formed. */
export function parse(s: string): Run[] | null {
  const out: Run[] = [], open: { tag: string; look: Look }[] = [], now = () => open.at(-1)?.look ?? {}
  const say = (text: string) => { if (!text) return; const l = now(); out.push({ text: l.upper ? [...text].map(c => { const u = c.toUpperCase(); return u.length === c.length ? u : c }).join('') : text, look: l }) }
  try {
    for (let i = 0; i < s.length;) {
      const at = s.indexOf('<', i); if (at < 0) { say(plain(s.slice(i))); break }
      say(plain(s.slice(i, at)))
      const skip = ([['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>']] as const).find(([a]) => s.startsWith(a, at))
      if (skip) { const end = s.indexOf(skip[1], at + skip[0].length); if (end < 0) no(); i = end + skip[1].length; continue }
      const m = /^<(?:\/([A-Za-z_][\w.:-]*)\s*|([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?))>/.exec(s.slice(at)) ?? no(); i = at + m[0].length
      if (m[1]) { if (open.pop()?.tag !== m[1]) no(); continue }
      const a = new Map<string, string>(); for (const [, k, d, q] of m[3]!.matchAll(/([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) if (!a.has(k!)) a.set(k!, plain(d ?? q ?? ''))
      const l = look(m[2]!, a, now()); if (m[2] === 'br') say('\n'); if (!m[4]) open.push({ tag: m[2]!, look: l })
    }
    return open.length ? null : out
  } catch (e) { if (e instanceof Wrong) return null; throw e }
}

const parsed = new Map<string, Run[] | null>()
/** What a label's text comes to: its runs, or one of the text as it is. */
export function runs(n: Node, text: string): Run[] {
  if (!/[<&]/.test(text) || !get(n, 'RichText')) return [{ text, look: {} }]
  let r = parsed.get(text); if (r === undefined) { if (parsed.size > 500) parsed.clear(); parsed.set(text, r = parse(text)) }
  return r ?? [{ text, look: {} }]
}
/** Whether a RichText label shows its tags as text, for want of a well-formed one. */
export const malformed = (n: Node) => isText(n) && !!get(n, 'RichText') && parse(get<string>(n, 'Text')) === null
export const faceOf = (base: FontFace, l: Look): FontFace => l.font ? { ...base, ...l.font } : base
/** Every font a label needs. */
export const fontsOf = (n: Node): FontFace[] => { const base = get<any>(n, 'FontFace') as FontFace, more = get(n, 'RichText') ? runs(n, get<string>(n, 'Text')).filter(r => r.look.font).map(r => faceOf(base, r.look)) : []; return [base, ...more] }
