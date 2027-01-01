// A view, read back: the same tree of what is set on each element that Studio gives, so that what someone changed in the
// code is found the same way (src/core/studio.ts). Only the forms that the views are written in are understood, with room
// for other spacing, quotes and orders. All else is code, which is named and left where it is.

import { CLASSES, type Timing } from './model.ts'
import { MARK } from './views.ts'
import type { Dump } from './studio.ts'

// MARK: words

interface Token { t: 'name' | 'num' | 'str' | 'op'; /** Strings as they read, numbers as they count. */ s: string; at: number; end: number }
const OPS = /^(\.\.\.|\.\.=|\/\/=|\.\.|==|~=|<=|>=|->|::|\/\/|[+\-*/%^]=|[^\s\w])/, ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v' }
/** What a quoted text says: \034 and the like are bytes of UTF-8. */
function unquoted(s: string): string {
  const out: number[] = [], put = (x: string) => out.push(...new TextEncoder().encode(x))
  for (let i = 0; i < s.length;) {
    if (s[i] !== '\\') { const c = String.fromCodePoint(s.codePointAt(i)!); put(c); i += c.length; continue }
    const r = s.slice(i + 1), m = /^(\d{1,3})|^x([0-9a-fA-F]{2})|^u\{([0-9a-fA-F]+)\}|^(z)\s*|^(\r\n|[\s\S])/.exec(r); if (!m) break; i += 1 + m[0].length
    if (m[1]) out.push(Number(m[1]) & 255); else if (m[2]) out.push(parseInt(m[2], 16)); else if (m[3]) put(String.fromCodePoint(Math.min(parseInt(m[3], 16), 0x10ffff))); else if (m[5]) put(ESC[m[5]] ?? m[5])
  }
  return new TextDecoder().decode(new Uint8Array(out))
}
function words(src: string): { tokens: Token[]; comments: string[] } {
  const tokens: Token[] = [], comments: string[] = []; let i = 0; const long = (from: number) => { const m = /^\[(=*)\[/.exec(src.slice(from, from + 40)); if (!m) return; const close = src.indexOf(`]${m[1]}]`, from); if (close < 0) throw new Error('A text in it has no end'); return { body: src.slice(from + m[0].length, close).replace(/^\r?\n/, ''), end: close + m[1]!.length + 2 } }
  while (i < src.length) {
    const c = src[i]!; if (/\s/.test(c)) { i++; continue }
    if (src.startsWith('--', i)) { const l = long(i + 2), end = l?.end ?? (src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i)); comments.push(src.slice(i, end).trim()); i = end; continue }
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < src.length && src[j] !== c) { if (src[j] === '\n' && c !== '`') throw new Error('A text in it has no end'); j += src[j] === '\\' ? 2 : 1 } if (j >= src.length) throw new Error('A text in it has no end'); const body = src.slice(i + 1, j); tokens.push(c === '`' && /(^|[^\\])\{/.test(body) ? { t: 'op', s: src.slice(i, j + 1), at: i, end: j + 1 } : { t: 'str', s: unquoted(body), at: i, end: j + 1 }); i = j + 1; continue }
    const l = c === '[' ? long(i) : undefined; if (l) { tokens.push({ t: 'str', s: l.body, at: i, end: l.end }); i = l.end; continue }
    const rest = src.slice(i, i + 200), n = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?)/.exec(rest), w = /^[A-Za-z_]\w*/.exec(rest), m = w ?? (/^\.?\d/.test(rest) ? n : null) ?? OPS.exec(rest)!
    tokens.push({ t: w ? 'name' : /^\.?\d/.test(rest) ? 'num' : 'op', s: m === n ? String(Number(m[0].replaceAll('_', ''))) : m[0], at: i, end: i + m[0].length }); i += m[0].length
  }
  return { tokens, comments }
}

// MARK: values

/** A value, as Studio's are read: what `typeof` says of it, and what it is. */
type Lit = { type: string; v: unknown; end: number }
const WEIGHTS: Record<string, number> = { Thin: 100, ExtraLight: 200, Light: 300, Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800, Heavy: 900 }
const hex = (r: number, g: number, b: number) => `#${[r, g, b].map(x => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`, tidyNum = (n: number) => Number(n.toPrecision(12))

/** Goes along the words of a file. */
class Reader {
  readonly all: Token[]; readonly src: string
  constructor(all: Token[], src: string) { this.all = all; this.src = src }
  is(i: number, ...s: string[]) { return s.every((x, n) => { const t = this.all[i + n]; return !!t && t.t !== 'str' && t.s === x }) }
  name(i: number) { const t = this.all[i]; return t?.t === 'name' ? t.s : undefined }
  text(i: number) { const t = this.all[i]; return t?.t === 'str' ? t.s : undefined }

  /** Past one expression: to the comma or the bracket that ends it. Commas in a function's own lines are not the end. */
  skip(i: number): number { return this.walk(i, false) }
  /** Past the function that starts here. */
  closes(i: number): number { return this.walk(i, true) }
  private walk(i: number, block: boolean): number {
    // An `if` in a value has no end of its own: it is over after its else.
    const open: string[] = [], drop = () => { while (open.at(-1) === 'value') open.pop() }; let then = 'value'
    for (; i < this.all.length; i++) {
      const t = this.all[i]!, p = this.all[i - 1]; if (t.t === 'str' || t.t === 'num') continue
      if (!open.length && /^[,;)}\]]$/.test(t.s)) return i
      if (/^[({[]$/.test(t.s) || t.s === 'function' || t.s === 'do' || t.s === 'repeat') open.push(t.s)
      else if (/^[)}\]]$/.test(t.s)) { drop(); if (!open.length) return i; open.pop() }
      else if (t.s === 'if') open.push(p && (p.s === 'then' || p.s === 'else') && p.t === 'name' ? then : !p || (p.t === 'op' ? !/^[)\]};]$/.test(p.s) : p.t === 'name' && /^(return|and|or|not|in|until)$/.test(p.s)) ? 'value' : 'if')
      else if (t.s === 'then') then = open.at(-1) ?? 'value'
      else if (t.s === 'else') { then = open.at(-1) ?? 'value'; if (then === 'value') open.pop() }
      else if (t.s === 'end' || t.s === 'until') { drop(); open.pop(); if (block && !open.length) return i + 1 }
    }
    return i
  }
  /** The parts between brackets: where each starts and ends, and where the bracket is closed. */
  list(i: number): { parts: [number, number][]; end: number } | null { const parts: [number, number][] = []; if (!this.is(i, '(') && !this.is(i, '{')) return null; const close = this.is(i, '(') ? ')' : '}'; i++; while (i < this.all.length && !this.is(i, close)) { const to = this.skip(i); if (to === i) { if (this.is(i, ',') || this.is(i, ';')) { i++; continue } return null } parts.push([i, to]); i = this.is(to, ',') || this.is(to, ';') ? to + 1 : to } return i < this.all.length ? { parts, end: i + 1 } : null }
  /** What a table says: with its key, or by place. A key that is worked out is given as it is written. */
  table(i: number): { rows: { k?: string; own?: boolean; from: number; to: number }[]; end: number } | null {
    if (!this.is(i, '{')) return null; const l = this.list(i); if (!l) return null
    return { end: l.end, rows: l.parts.map(([from, to]) => { if (this.name(from) && this.is(from + 1, '=')) return { k: this.name(from)!, from: from + 2, to }; if (this.is(from, '[')) { const shut = this.skip(from + 1), said = this.text(from + 1); if (this.is(shut, ']', '=')) return said !== undefined && shut === from + 2 ? { k: said, from: shut + 2, to } : { k: this.said(from + 1, shut), own: true, from: shut + 2, to } } return { from, to } }) }
  }
  /** As words with one space between them, so that how it is laid out makes no difference. */
  said(from: number, to: number, but: [number, number, string][] = []): string { const out: string[] = []; for (let i = from; i < to; i++) { const b = but.find(b => b[0] === i && b[1] > i); if (b) { out.push(b[2]); i = b[1] - 1; continue } const t = this.all[i]!; if (t.t === 'op' && (t.s === ',' || t.s === ';') && (this.is(i + 1, '}') || this.is(i + 1, ')'))) continue; out.push(t.t === 'str' ? JSON.stringify(t.s) : t.s) } return out.join(' ') }

  private sum(i: number): { v: number; end: number } | null {
    const one = (i: number): { v: number; end: number } | null => { if (this.is(i, '-')) { const x = one(i + 1); return x && { v: -x.v, end: x.end } } if (this.is(i, '(')) { const x = this.sum(i + 1); return x && this.is(x.end, ')') ? { v: x.v, end: x.end + 1 } : null } if (this.is(i, 'math', '.', 'huge')) return { v: Infinity, end: i + 3 }; const t = this.all[i]; return t?.t === 'num' ? { v: Number(t.s), end: i + 1 } : null }
    const by = (i: number) => { let x = one(i); while (x && (this.is(x.end, '*') || this.is(x.end, '/'))) { const y = one(x.end + 1); if (!y) return null; x = { v: this.is(x.end, '*') ? x.v * y.v : x.v / y.v, end: y.end } } return x }
    let x = by(i); while (x && (this.is(x.end, '+') || this.is(x.end, '-'))) { const y = by(x.end + 1); if (!y) return null; x = { v: this.is(x.end, '+') ? x.v + y.v : x.v - y.v, end: y.end } } return x
  }
  /** A value that is written out, or nothing if it is worked out some other way. */
  literal(i: number): Lit | null {
    const t = this.all[i]; if (!t) return null
    if (t.t === 'str') return { type: 'string', v: t.s, end: i + 1 }
    if (t.s === 'true' || t.s === 'false') return { type: 'boolean', v: t.s === 'true', end: i + 1 }; if (t.s === 'nil') return { type: 'nil', v: undefined, end: i + 1 }
    if (t.t === 'num' || t.s === '-' || t.s === '(' || t.s === 'math') { const x = this.sum(i); return x && Number.isFinite(x.v) ? { type: 'number', v: tidyNum(x.v), end: x.end } : null }
    if (t.t !== 'name') return null
    if (t.s === 'Enum') { if (!this.is(i + 1, '.') || !this.name(i + 2)) return null; if (this.is(i + 2, 'FontWeight', ':', 'FromValue', '(')) { const a = this.args(i + 5); return a?.[0].length === 1 && a[0][0]!.type === 'number' ? { type: 'weight', v: a[0][0]!.v, end: a[1] } : null } return this.is(i + 3, '.') && this.name(i + 4) ? this.name(i + 2) === 'FontWeight' ? { type: 'weight', v: WEIGHTS[this.name(i + 4)!], end: i + 5 } : { type: 'EnumItem', v: this.name(i + 4), end: i + 5 } : null }
    if (!this.is(i + 1, '.') || !this.name(i + 2)) return null; const of = `${t.s}.${this.name(i + 2)}`
    if (of === 'Vector2.zero' || of === 'Vector2.one') return { type: 'Vector2', v: of === 'Vector2.one' ? [1, 1] : [0, 0], end: i + 3 }
    const a = this.args(i + 3); if (!a) return null; const [l, end] = a, v = l.map(x => x.v), nums = l.every(x => x.type === 'number'), n = v as number[], put = (type: string, v: unknown): Lit => ({ type, v, end })
    switch (of) {
      case 'UDim.new': return nums && n.length <= 2 ? put('UDim', [n[0] ?? 0, n[1] ?? 0]) : null
      case 'UDim2.new': return l.length === 2 && l.every(x => x.type === 'UDim') ? put('UDim2', [...v[0] as number[], ...v[1] as number[]]) : nums && (n.length === 4 || !n.length) ? put('UDim2', n.length ? n : [0, 0, 0, 0]) : null
      case 'UDim2.fromScale': return nums && n.length === 2 ? put('UDim2', [n[0], 0, n[1], 0]) : null
      case 'UDim2.fromOffset': return nums && n.length === 2 ? put('UDim2', [0, n[0], 0, n[1]]) : null
      case 'Vector2.new': return nums && n.length <= 2 ? put('Vector2', [n[0] ?? 0, n[1] ?? 0]) : null
      case 'Rect.new': return nums && n.length === 4 ? put('Rect', n) : l.length === 2 && l.every(x => x.type === 'Vector2') ? put('Rect', [...v[0] as number[], ...v[1] as number[]]) : null
      case 'NumberRange.new': return nums && (n.length === 1 || n.length === 2) ? put('NumberRange', [n[0], n[1] ?? n[0]]) : null
      case 'Color3.new': return nums && n.length <= 3 ? put('Color3', hex((n[0] ?? 0) * 255, (n[1] ?? 0) * 255, (n[2] ?? 0) * 255)) : null
      case 'Color3.fromRGB': return nums && n.length <= 3 ? put('Color3', hex(n[0] ?? 0, n[1] ?? 0, n[2] ?? 0)) : null
      case 'Color3.fromHex': { const h = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v[0]))?.[1]?.toLowerCase(); return h ? put('Color3', `#${h.length === 3 ? [...h].map(c => c + c).join('') : h}`) : null }
      case 'Color3.fromHSV': { if (!nums || n.length !== 3) return null; const [h, s, x] = n as [number, number, number], f = (k: number) => { const q = (k + h * 6) % 6; return (x - x * s * Math.max(0, Math.min(q, 4 - q, 1))) * 255 }; return put('Color3', hex(f(5), f(3), f(1))) }
      case 'Font.new': case 'Font.fromName': case 'Font.fromId': { const id = of === 'Font.fromId' ? `rbxassetid://${v[0]}` : of === 'Font.fromName' ? `rbxasset://fonts/families/${v[0]}.json` : v[0]; return (l[0]?.type === 'string' || of === 'Font.fromId' && l[0]?.type === 'number') && (!l[1] || l[1].type === 'weight' && l[1].v !== undefined) && (!l[2] || l[2].type === 'EnumItem') ? put('Font', { family: id, weight: l[1]?.v ?? 400, italic: l[2]?.v === 'Italic' }) : null }
      case 'Content.fromUri': return l.length === 1 && l[0]!.type === 'string' ? put('Content', v[0]) : null; case 'Content.fromAssetId': return l.length === 1 && nums ? put('Content', `rbxassetid://${v[0]}`) : null
      case 'ColorSequenceKeypoint.new': return l.length === 2 && l[0]!.type === 'number' && l[1]!.type === 'Color3' ? put('ColorKey', v) : null
      case 'NumberSequenceKeypoint.new': return nums && (n.length === 2 || n.length === 3 && n[2] === 0) ? put('NumberKey', n.slice(0, 2)) : null
      case 'ColorSequence.new': case 'NumberSequence.new': { const one = of === 'ColorSequence.new' ? 'Color3' : 'number', key = one === 'number' ? 'NumberKey' : 'ColorKey', type = of.split('.')[0]!; return l.length === 1 && l[0]!.type === 'list' && (v[0] as Lit[]).length > 1 && (v[0] as Lit[]).every(x => x.type === key) ? put(type, (v[0] as Lit[]).map(x => x.v)) : l.length && l.length < 3 && l.every(x => x.type === one) ? put(type, [[0, v[0]], [1, v[1] ?? v[0]]]) : null }
      case 'TweenInfo.new': { const [time = 1, style = 'Quad', direction = 'Out', times = 0, back = false, delay = 0] = v as [number?, string?, string?, number?, boolean?, number?]; return times === 0 && !back ? put('TweenInfo', { time, ...(style !== 'Quad' ? { style } : {}), ...(direction !== 'Out' ? { direction } : {}), ...(delay ? { delay } : {}) } as Timing) : null }
    }
    return null
  }
  /** Values between brackets, if that is all there is. A table of them counts as one. */
  private args(i: number): [Lit[], number] | null { if (!this.is(i, '(')) return null; const l = this.list(i); if (!l) return null; const out: Lit[] = []; for (const [a, b] of l.parts) { let x = this.literal(a); if (!x && this.is(a, '{')) { const t = this.list(a), all = t?.parts.map(([p, q]) => { const y = this.literal(p); return y?.end === q ? y : null }); if (t && all!.every(y => y)) x = { type: 'list', v: all, end: t.end } } if (!x || x.end !== b) return null; out.push(x) } return [out, l.end] }
}

// MARK: a view

/** What of a file is not in its tree: samples, the code around it by the name of its function, and remarks. */
export interface Around { name: string; /** By list: the value of each field, for each item. */ samples: Record<string, Record<string, unknown>[]>; /** A sum of each part. */ parts: Record<string, string>; notes: string[]; /** Elements that are made somewhere else in the file than in its tree. */ loose: string[] }
const sum = (s: string) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) } return ((a ^ b >>> 16) >>> 0).toString(36) + ((b ^ a >>> 13) >>> 0).toString(36) }
/** Code in a line, for someone to know it by. */
export const line = (s: string) => { const t = s.replace(/ ?([.:]) ?/g, '$1').replace(/([\w\])]) \(/g, (all, c: string) => `${c}(`).replace(/\( /g, '(').replace(/ ([),])/g, '$1').replace(/§/g, '…'); return t.length > 70 ? `${t.slice(0, 68)}…` : t }

/** Reads a view that the editor wrote, whatever was done to it since. What it cannot make sense of at all is an error, in words. */
export function readView(code: string): { tree: Dump; around: Around } {
  const { tokens, comments } = words(code.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')), r = new Reader(tokens, code), top: { from: number; to: number; name: string }[] = []
  // What is at the top of the file: functions, tables and types.
  for (let i = 0; i < tokens.length;) {
    const fn = r.is(i, 'local', 'function') ? r.name(i + 2) : undefined, table = r.is(i, 'local') && r.is(i + 2, '=', '{') ? r.name(i + 1) : undefined
    if (fn) { const to = r.closes(i + 1); top.push({ from: i, to, name: fn }); i = to } else if (r.is(i, 'function')) { const to = r.closes(i); i = to } else if (table) { const to = r.list(i + 3)?.end; if (!to) throw new Error(`${table} in it has no end`); top.push({ from: i, to, name: table }); i = to } else i++
  }
  const last = tokens.findLastIndex((_, i) => r.is(i, 'return') && !!r.name(i + 1) && i + 2 >= tokens.length), view = last < 0 ? undefined : r.name(last + 1), home = top.find(x => x.name === view && r.is(x.from + 1, 'function')); if (!home) throw new Error('It no longer ends with the view that it is for')

  const fns = new Map(top.filter(x => r.is(x.from + 1, 'function')).map(x => [x.name, x])), used: [number, number][] = [], busy = new Set<string>()
  /** An element that starts here. */
  const element = (i: number): { d: Dump; end: number } | null => {
    if (r.is(i - 1, '.') || r.is(i - 1, ':')) return null
    const react = r.is(i, 'e', '(') ? i + 1 : r.is(i, 'React', '.', 'createElement', '(') ? i + 3 : -1
    if (react > 0) {
      const l = r.list(react), cls = l && r.text(react + 1); if (!l || !cls || l.parts[0]![1] !== react + 2) return null; const d = made(cls), [, props, ...kids] = l.parts
      if (props && !r.is(props[0], 'nil')) { const t = r.table(props[0]); if (t?.end === props[1]) fill(d, t.rows); else put(d, '*', props[0], props[1]) }
      for (const [a, b] of kids) { const t = r.table(a); if (t?.end === b) for (const x of t.rows) child(d, x.from, x.to, x.own ? undefined : x.k); else child(d, a, b) } return { d, end: l.end }
    }
    if (r.is(i, 'tag', '(')) { const e = element(i + 2), l = r.list(i + 1); if (!e || !l || l.parts[0]![1] !== e.end) return null; for (const [a, b] of l.parts.slice(1)) { const t = r.text(a); if (t !== undefined && b === a + 1) e.d.t!.push(t); else put(e.d, 'Tags', a, b) } return { d: e.d, end: l.end } }
    let cls: string | undefined, at = -1; const tags: string[] = []
    if (r.is(i, 'Host', '.') && r.name(i + 2)) { cls = r.name(i + 2); at = i + 3 }
    else { const n = r.is(i, 'create') ? i + 1 : r.is(i, 'vide', '.', 'create') || r.is(i, 'Fusion', '.', 'New') || r.is(i, 'scope', ':', 'New') ? i + 3 : -1; if (n < 0) return null; if (r.text(n) !== undefined) { cls = r.text(n); at = n + 1 } else { const l = r.list(n); if (!l || !r.is(n, '(')) return null; for (const [a, b] of l.parts) { const t = r.text(a); if (b !== a + 1) return null; if (t !== undefined) { if (cls === undefined) cls = t; else tags.push(t) } } at = l.end } }
    const t = at > 0 ? r.table(at) : null; if (!t || !cls) return null; const d = made(cls); d.t!.push(...tags); fill(d, t.rows); return { d, end: t.end }
  }
  const made = (c: string): Dump => ({ c, n: '', p: {}, t: [], k: [], ...(c in CLASSES ? {} : { x: true }) })
  const put = (d: Dump, k: string, from: number, to: number, but: [number, number, string][] = []) => { (d.g ??= {})[k] = r.said(from, to, but) }
  const fill = (d: Dump, rows: { k?: string; own?: boolean; from: number; to: number }[]) => {
    let key = ''
    for (const { k, own, from, to } of rows) {
      const v = r.literal(from), whole = v?.end === to
      if (k === undefined) { if (r.is(from, 'tag', '(')) { const l = r.list(from + 1); if (l?.end === to && l.parts.every(([a, b]) => b === a + 1 && r.text(a) !== undefined)) { d.t!.push(...l.parts.map(([a]) => r.text(a)!)); continue } } if (r.is(from, 'vide', '.', 'action')) { put(d, 'action', from, to); continue } child(d, from, to); continue }
      if (own && (k === 'Children' || k === 'Fusion . Children')) { const t = r.table(from); if (t?.end === to) for (const x of t.rows) child(d, x.from, x.to, x.own ? undefined : x.k); else child(d, from, to); continue }
      if (own) { if (k === 'React . Tag' && whole && v!.type === 'string') d.t!.push(...String(v!.v).split(/\s+/).filter(Boolean)); else put(d, k === 'React . Tag' ? 'Tags' : k, from, to); continue }
      if (k === 'key') { if (whole) key = String(v!.v); continue }
      if (k === 'Name') { if (whole && v!.type === 'string') d.n = v!.v as string; else put(d, k, from, to); continue }
      if (!(k in (CLASSES[d.c] ?? {}))) { put(d, k, from, to); continue }
      if (whole) { if (v!.v !== undefined) d.p![k] = v!.v; continue }
      // Given by code, with the design's value for when it gives none.
      const s = sample(from, to); put(d, k, from, to, s ? [[s.at, s.lit.end, '§']] : []); if (s) d.p![k] = s.lit.v
    }
    if (!d.n && !d.g?.Name) d.n = key || d.c
  }
  /** The value that an expression falls back to. */
  const sample = (from: number, to: number): { at: number; lit: Lit } | undefined => {
    for (let i = from; i < to - 2; i++) if (r.is(i, '==', 'nil', 'then')) { const lit = r.literal(i + 3); if (lit && lit.type !== 'nil' && r.is(lit.end, 'else')) return { at: i + 3, lit } }
    for (let i = to - 1; i > from; i--) if (r.is(i, 'or') || r.is(i, 'else')) { const lit = r.literal(i + 1); if (lit && lit.type !== 'nil' && lit.end === to) return { at: i + 1, lit } }
  }
  const child = (d: Dump, from: number, to: number, key?: string) => {
    const e = element(from), add = (c: Dump) => { if (key && c.n === c.c) c.n = key; d.k!.push(c) }; if (e?.end === to) return add(e.d); if (r.is(from, 'nil') && to === from + 1) return
    const t = r.table(from); if (t?.end === to) { for (const x of t.rows) child(d, x.from, x.to, x.own ? undefined : x.k); return }
    // Each item of a list is made by a function: it stands here as the one that all of them are.
    let fn: string | undefined, of: string | undefined; for (let i = from; i < to; i++) { if (r.is(i, 'lists', '.')) of ??= r.name(i + 2); const n = r.name(i); if (n && fns.has(n) && n !== 'each' && n !== view) fn ??= n }
    if (fn && of && !busy.has(fn)) { const x = root(fn); if (x) { d.k!.push({ ...x, l: of, n: `${of}: each ${fn.endsWith('Page') ? 'page' : 'item'}`, w: r.said(from, to) }); return } }
    const found: [number, number, string][] = [], all: Dump[] = []; for (let i = from; i < to; i++) { const y = element(i); if (y && y.end <= to) { found.push([i, y.end, '§']); all.push(y.d); i = y.end - 1 } }
    const w = r.said(from, to, found); if (all.length) for (const x of all) d.k!.push({ ...x, w }); else d.k!.push({ c: '', n: line(w), x: true })
  }
  const roots = new Map<string, Dump | null>()
  const root = (fn: string): Dump | null => {
    if (roots.has(fn)) return roots.get(fn)!; const f = fns.get(fn)!, all: { i: number; d: Dump; end: number }[] = []; busy.add(fn)
    for (let i = f.from + 3; i < f.to; i++) { const e = element(i); if (e) { all.push({ i, ...e }); i = e.end - 1 } } busy.delete(fn)
    const main = (fn === view ? all.find(x => x.d.c === 'ScreenGui') : undefined) ?? all.find(x => r.is(x.i - 1, 'return') || r.is(x.i - 3, 'local', 'i', '=')) ?? all.at(-1); if (main) used.push([main.i, main.end]); roots.set(fn, main?.d ?? null); return main?.d ?? null
  }
  const tree = root(view!); if (!tree || tree.c !== 'ScreenGui') throw new Error('The screen is not in it any more')

  // MARK: the styles
  const styles = top.find(x => x.name === 'STYLES'), sheet = styles && r.table(styles.from + 3), around: Around = { name: view!, samples: {}, parts: {}, notes: comments.filter(c => !c.startsWith(MARK) && !c.startsWith('-- Check: ')), loose: [] }, odd = (k: string, from: number, to: number) => { around.parts[k] = sum(r.said(from, to)) }
  if (sheet) {
    const part = (k: string) => { const x = sheet.rows.find(x => x.k === k), t = x && r.table(x.from); return t?.end === x?.to ? t?.rows : undefined }, s: Dump = { c: 'StyleSheet', n: 'Styles', a: {}, k: [] }, q: Dump[] = []
    for (const x of part('tokens') ?? []) { const v = r.literal(x.from); if (x.k && v?.end === x.to && v.type !== 'nil') s.a![x.k] = [v.type, v.v]; else odd(`Token ${x.k ?? ''}`, x.from, x.to) }
    for (const x of part('queries') ?? []) { const t = r.table(x.from), o: Record<string, unknown> = {}; for (const y of t?.rows ?? []) { const v = r.literal(y.from); if (y.k && v?.end === y.to) o[y.k] = v.v; else odd(`Query ${x.k ?? ''}`, x.from, x.to) } q.push({ c: 'StyleQuery', n: x.k ?? '', q: o }) }
    for (const x of part('rules') ?? []) {
      const t = r.table(x.from), to = t ? r.text(t.rows[0]?.from ?? -1) : undefined, props = t?.rows[1] && r.table(t.rows[1].from), times = t?.rows[2] && r.table(t.rows[2].from); if (!t || to === undefined || !props || t.rows.length > 2 && !times) { odd(`Rule ${to ?? ''}`, x.from, x.to); continue }
      const d: Dump = { c: 'StyleRule', n: to, r: { s: to, p: {}, g: {} }, k: [] }; for (const y of props.rows) { const v = r.literal(y.from); if (y.k && v?.end === y.to) { if (v.v !== undefined) d.r!.p[y.k] = v.v } else put(d, y.k ?? '', y.from, y.to) }
      for (const y of times?.rows ?? []) { const v = r.literal(y.from); if (y.k && v?.end === y.to && v.type === 'TweenInfo') d.r!.g[y.k] = v.v as Timing; else odd(`Rule ${to}`, x.from, x.to) } s.k!.push(d)
    }
    tree.k!.unshift(s, ...q)
  } else if (styles) odd('STYLES', styles.from, styles.to)

  // MARK: the samples
  const samples = top.find(x => x.name === 'SAMPLES'); for (const l of samples ? r.table(samples.from + 3)?.rows ?? [] : []) { const t = l.k ? r.table(l.from) : null; if (!t) { odd('SAMPLES', l.from, l.to); continue } around.samples[l.k!] = t.rows.map(x => { const o: Record<string, unknown> = {}; for (const y of r.table(x.from)?.rows ?? []) { const v = r.literal(y.from); if (y.k && v?.end === y.to) o[y.k] = v.v; else odd(`SAMPLES.${l.k}`, l.from, l.to) } return o }) }

  // MARK: all else
  const inside: [number, number, string][] = used.map(([a, b]) => [a, b, '§']), rest: [number, number, string][] = []
  for (const x of top) { rest.push([x.from, x.to, '']); if (x.name !== 'STYLES' && x.name !== 'SAMPLES') around.parts[x.name] = sum(r.said(x.from, x.to, inside)) }
  const types: [number, number][] = []; for (let i = 0; i < tokens.length; i++) if (r.is(i, 'type') && r.name(i + 1) && r.is(i + 2, '=', '{')) { const from = r.is(i - 1, 'export') ? i - 1 : i; let to = i + 4, deep = 1; for (; to < tokens.length && deep; to++) if (r.is(to, '{')) deep++; else if (r.is(to, '}')) deep--; around.parts[r.name(i + 1)!] = sum(r.said(from, to)); types.push([from, to]); i = to - 1 }
  around.parts[''] = sum(r.said(0, tokens.length, [...rest, ...types.map(([a, b]) => [a, b, ''] as [number, number, string])]).replace(/ +/g, ' '))
  for (let i = 0; i < tokens.length; i++) { const u = used.find(u => u[0] === i); if (u) { i = u[1] - 1; continue } const e = element(i); if (e) { around.loose.push(...[...each(e.d)].map(d => `${d.c} ${d.n}`)); i = e.end - 1 } }
  return { tree, around }
}
export function* each(d: Dump): Generator<Dump> { yield d; for (const c of d.k ?? []) yield* each(c) }
