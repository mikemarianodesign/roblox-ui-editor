// What was changed by hand in Studio since the screens were last sent there. Studio is read as a tree of what is set on
// each instance; the same tree, read when they were sent, is the base. What differs becomes edits to the file. When some
// are brought in, the base takes them over too, so only what is still different is left.

import { definition, expand, inner, inside } from './components.ts'
import { apply, index, newId, type Doc, type Edit, type TokenKind } from './edits.ts'
import { luaString } from './export.ts'
import { CLASSES, CORNERS, DEFAULTS, isToken, valid, type Glides, type Kind, type Node, type Props, type Timing, type Timings, type Value } from './model.ts'
import { line } from './read.ts'
import type { Piece } from './sheet.ts'

/** An instance as Studio has it: its class and name, and only what is not at its default. */
export interface Dump { c: string; n: string; /** The element it was made from, as the send wrote on it. A copy made in Studio says the same. */ i?: string; p?: Record<string, unknown>; /** Tags. */ t?: string[]; /** A StyleSheet's tokens: type and value. */ a?: Record<string, [string, unknown]>; /** A StyleRule. */ r?: { s: string; p: Record<string, unknown>; g: Glides }; /** A StyleQuery's conditions. */ q?: Record<string, unknown>; /** A sum of a script this tool made. */ s?: string; /** Nothing this tool has. */ x?: boolean; k?: Dump[]
  /** In a view (src/core/read.ts): what code says of a property, §: where the design's value is in it; what it is made by; and the list whose items it stands for. */ g?: Record<string, string>; w?: string; l?: string }
/** The same as it was sent, with which element it is, or which styles or elements a rule is from. */
export interface Base extends Dump { id?: string; /** Of an item in a list: the same in each of them. */ ids?: string[]; when?: string; cls?: string; /** Brought in from Studio and not sent since, so its id is not on it there. */ fresh?: true; k?: Base[] }
/** What was sent, by screen. Without a base it still has to be read from what `doc` makes. */
export interface Sent { doc: Doc; base: Record<string, Base> }

export interface Change {
  /** The same for as long as it is the same change. */ key: string; screen: string; /** Where: names from the screen down. */ who: string; what: string
  from?: Value; to?: Value; /** It was changed here too, since it was sent: this is what it is here. */ here?: Value | 'default'
  /** Why it cannot be brought in. */ no?: string; /** It may be that this was changed here and not there: what was sent is not known. */ unsure?: true; /** Sending leaves it as it is in Studio. */ kept?: boolean
}
export interface Found extends Change { edits: Edit[]; order: number; /** Put it in the base. */ take: (() => void)[] }

// MARK: reading Studio

/** Luau: READ(instance) gives a Dump. */
export const READ = `local PROPS={${Object.entries(CLASSES).map(([c, p]) => `${c}={${Object.keys(p).map(k => `"${k}"`)}}`)}}
local FRESH={}
local function num(n) if n~=n or math.abs(n)==math.huge then return "inf" end return tonumber(string.format("%.6g",n)) end
local function ser(v)
	local t=typeof(v)
	if t=="number" then return num(v) end
	if t=="UDim" then return {num(v.Scale),v.Offset} end
	if t=="UDim2" then return {num(v.X.Scale),v.X.Offset,num(v.Y.Scale),v.Y.Offset} end
	if t=="Vector2" then return {num(v.X),num(v.Y)} end
	if t=="Color3" then return "#"..string.lower(Color3.new(math.clamp(v.R,0,1),math.clamp(v.G,0,1),math.clamp(v.B,0,1)):ToHex()) end
	if t=="NumberRange" then return {num(v.Min),num(v.Max)} end
	if t=="Content" then return v.Uri or "" end
	if t=="Rect" then return {num(v.Min.X),num(v.Min.Y),num(v.Max.X),num(v.Max.Y)} end
	if t=="EnumItem" then return v.Name end
	if t=="Font" then return {family=v.Family,weight=v.Weight.Value,italic=v.Style==Enum.FontStyle.Italic} end
	if t=="ColorSequence" or t=="NumberSequence" then local o={} for _,k in v.Keypoints do table.insert(o,{num(k.Time),ser(k.Value)}) end return o end
	if t=="string" or t=="boolean" then return v end
	return "?"..t
end
local function READ(i)
	local o={c=i.ClassName,n=i.Name}
	local props=PROPS[i.ClassName]
	if props then
		local f=FRESH[i.ClassName] or Instance.new(i.ClassName)
		FRESH[i.ClassName]=f
		o.p,o.t,o.i={},i:GetTags(),i:GetAttribute("UIWebId")
		for _,k in props do
			local ok,v=pcall(function() return i[k] end)
			if ok and v~=f[k] then o.p[k]=ser(v) end
		end
		if i:IsA("UICorner") then
			local a=i.TopLeftRadius
			local same=a==i.TopRightRadius and a==i.BottomRightRadius and a==i.BottomLeftRadius
			o.p={}
			if not same then for _,k in {${CORNERS.map(k => `"${k}"`)}} do o.p[k]=ser(i[k]) end
			elseif a~=f.CornerRadius then o.p.CornerRadius=ser(a) end
		end
	elseif i:IsA("StyleSheet") then
		o.a={}
		for k,v in i:GetAttributes() do o.a[k]={typeof(v),ser(v)} end
	elseif i:IsA("StyleRule") then
		local p,g={},{}
		for k,v in i:GetProperties() do p[k]=ser(v) end
		local ok,all=pcall(function() return i:GetPropertyTransitions() end)
		for k,t in ok and all or {} do g[k]={time=num(t.Time),style=t.EasingStyle.Name,direction=t.EasingDirection.Name,delay=num(t.DelayTime)} end
		o.r={s=i.Selector,p=p,g=g}
	elseif i:IsA("StyleQuery") then
		o.q={}
		for k,v in i:GetConditions() do o.q[k]=ser(v) end
		return o
	elseif i:IsA("StyleLink") then return o
	else
		o.x=true
		if i:IsA("LocalScript") and i.Name=="Interactions" then
			local ok,s=pcall(function() return i.Source end)
			if ok and string.find(s,"Made by Roblox UI ",1,true) then
				local h=5381
				for j=1,#s do h=(h*33+string.byte(s,j))%4294967296 end
				o.x,o.s=nil,#s..":"..h
			end
		end
		return o
	end
	o.k={}
	for _,c in i:GetChildren() do table.insert(o.k,READ(c)) end
	return o
end
`
/** Where this file's screens are, with what is set in them; and what `build` makes, for a base that was not kept. */
export const readScript = (key: string, build: { id: string; make: string }[] = []) => `local Http=game:GetService("HttpService")
${READ}local out,had={screens={},built={}},{}
for _,root in {game:GetService("StarterGui"),game:GetService("ReplicatedStorage"),game:GetService("ServerStorage")} do
	for _,i in root:GetDescendants() do
		local v=i:IsA("ScreenGui") and i:GetAttribute("UIWebSync")
		local ok,m=pcall(Http.JSONDecode,Http,type(v)=="string" and v or "")
		if ok and type(m)=="table" and m.key==${luaString(key)} and not had[m.id] then
			had[m.id]=true
			table.insert(out.screens,{id=m.id,name=i.Name,sent=m.sent,tree=READ(i)})
		end
	end
end
${build.map(b => `out.built[${luaString(b.id)}]=READ((function()\n${b.make}end)())\n`).join('')}local s=game:GetService("StarterPlayer"):FindFirstChildOfClass("StarterPlayerScripts")
s=s and s:FindFirstChild("Screens")
if s and s:IsA("LocalScript") and s.Enabled then out.script=s.Source end
return Http:JSONEncode(out)
`
export interface Read { /** The script that shows views, if there is one. */ script?: string; screens: { id: string; name: string; sent?: string; tree: Dump }[]; built: Record<string, Dump> }
/** Luau has one kind of empty table. */
const table = <T>(v: T | undefined): T => (Array.isArray(v) && !v.length || v === undefined ? {} : v) as T
export function tidy(d: Dump): Dump {
  return { c: d.c, n: d.n, ...(typeof d.i === 'string' ? { i: d.i } : {}), ...(d.p ? { p: table(d.p) } : {}), ...(d.t ? { t: Object.values(d.t) } : {}), ...(d.a ? { a: table(d.a) } : {}), ...(d.q ? { q: table(d.q) } : {}), ...(d.s ? { s: d.s } : {}), ...(d.x ? { x: true } : {}), ...(d.k ? { k: Object.values(d.k).map(tidy) } : {}),
    ...(d.r ? { r: { s: d.r.s, p: table(d.r.p), g: Object.fromEntries(Object.entries(table(d.r.g)).map(([k, t]) => [k, brief(t)])) } } : {}) }
}
export const brief = (t: Timing): Timing => ({ time: t.time, ...(t.style && t.style !== 'Quad' ? { style: t.style } : {}), ...(t.direction && t.direction !== 'Out' ? { direction: t.direction } : {}), ...(t.delay ? { delay: t.delay } : {}) })

/** Each with its way from the top: names, with a number for the second and later of the same name. */
function* walk<T extends { k?: T[]; n: string }>(d: T, path = ''): Generator<[T, string]> { yield [d, path]; const seen = new Map<string, number>(); for (const c of d.k ?? []) { const n = (seen.get(c.n) ?? 0) + 1; seen.set(c.n, n); yield* walk(c, `${path && `${path}\n`}${c.n}${n > 1 ? `\t${n}` : ''}`) } }
/** Says of each instance which element it is, from what it was made of. */
export function based(d: Dump, made: Piece): Base {
  const all = new Map<string, Piece>(), go = (p: Piece, path: string) => { all.set(path, p); const seen = new Map<string, number>(); for (const c of p.children) { const n = (seen.get(c.name) ?? 0) + 1; seen.set(c.name, n); go(c, `${path && `${path}\n`}${c.name}${n > 1 ? `\t${n}` : ''}`) } }; go(made, '')
  const out = structuredClone(d) as Base; for (const [b, path] of walk(out)) { const p = all.get(path); if (p?.id) b.id = p.id; if (p?.rule) { b.ids = [...p.rule.ids]; b.cls = p.rule.cls; if (p.rule.when) b.when = p.rule.when } } return out
}

// MARK: which is which

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const known = (d: Dump) => !d.x
const plain = (b: Dump): string => JSON.stringify([b.c, b.n, sorted(b.p), b.t && [...b.t].sort(), b.r?.s, sorted(b.r?.p), b.k?.filter(known).map(plain)])
const sorted = (o: object | undefined) => o && Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1)
/** How much of two is alike, from 0 to 1. */
function alike(a: Dump, b: Dump): number { const x = [...Object.entries(a.p ?? {}).map(e => JSON.stringify(e)), ...(a.k ?? []).filter(known).map(c => `${c.c} ${c.n}`)], y = [...Object.entries(b.p ?? {}).map(e => JSON.stringify(e)), ...(b.k ?? []).filter(known).map(c => `${c.c} ${c.n}`)], most = Math.max(x.length, y.length); return most ? x.filter(e => y.includes(e)).length / most : 1 }

class Match {
  readonly now = new Map<Dump, Base>(); readonly was = new Map<Base, Dump>()
  readonly up = new Map<Dump, Dump>()
  private base: Base; private top: Dump; /** Elements have their ids on them, so what is not found by its id is gone. */ private ids = false
  constructor(base: Base, now: Dump) {
    this.base = base; this.top = now; for (const t of [base, now] as Dump[]) for (const [d] of walk(t)) d.k?.forEach(c => this.up.set(c, d))
    this.put(base, now); this.marked(); for (const [n, b] of [...this.now]) this.kids(b, n)
    for (let more = true; more;) more = this.renamed() || this.moved()
  }
  private put(b: Base, n: Dump) { this.now.set(n, b); this.was.set(b, n) }
  /** By the element's id, whatever it is called now and wherever it is. Of an element and its copies, the one that is most where it was. */
  private marked() {
    const all = new Map<string, Dump[]>(); for (const [d] of walk(this.top)) if (d.i && d !== this.top && known(d)) all.set(d.i, [...all.get(d.i) ?? [], d])
    this.ids = all.size > 0
    for (const [b] of walk(this.base)) {
      const same = b.id && b !== this.base ? all.get(b.id)?.filter(d => d.c === b.c) ?? [] : [], up = this.up.get(b) as Base | undefined, near = (d: Dump) => { const p = this.up.get(d); return (p && up && (p === this.was.get(up) || p.i === up.id) ? 2 : 0) + (d.n === b.n ? 1 : 0) }
      const best = same.reduce<Dump | undefined>((x, d) => !x || near(d) > near(x) ? d : x, undefined); if (best) this.put(b, best)
    }
  }
  private pair(b: Base, n: Dump) { this.put(b, n); this.kids(b, n) }
  private kids(b: Base, n: Dump) {
    const from = (b.k ?? []).filter(c => known(c) && !this.was.has(c)), to = (n.k ?? []).filter(c => known(c) && !this.now.has(c)), found: [Base, Dump][] = []
    for (const ok of [(x: Base, y: Dump) => plain(x) === plain(y), (x: Base, y: Dump) => x.c === y.c && x.n === y.n, (x: Base) => /^UI/.test(x.c)]) for (const x of [...from]) { const i = to.findIndex(y => x.c === y.c && ok(x, y) && (!y.i || !x.id || x.fresh || y.i === x.id)); if (i < 0) continue; found.push([x, to.splice(i, 1)[0]!]); from.splice(from.indexOf(x), 1) }
    for (const [x, y] of found) this.pair(x, y)
  }
  private left() { return { gone: [...walk(this.base)].map(x => x[0]).filter(b => b.id && !this.was.has(b) && (!this.ids || b.fresh)), extra: [...walk(this.top)].map(x => x[0]).filter(d => known(d) && d.p && !this.now.has(d)) } }
  /** Another name in the same place. Not if either name is still to be found somewhere else. */
  private renamed(): boolean {
    const { gone, extra } = this.left()
    for (const b of gone) {
      const p = this.was.get(this.up.get(b) as Base); if (!p || extra.some(e => e.c === b.c && e.n === b.n)) continue
      const best = extra.filter(e => e.c === b.c && this.up.get(e) === p && !gone.some(g => g.c === e.c && g.n === e.n)).map(e => ({ e, s: alike(b, e) })).sort((x, y) => y.s - x.s)[0]
      if (best && best.s >= 0.5) { this.pair(b, best.e); return true }
    }
    return false
  }
  private moved(): boolean {
    const { gone, extra } = this.left()
    // The very same somewhere else first, so that what is in it does not pass for another.
    for (const b of gone) { if (/^UI/.test(b.c)) continue; const e = extra.find(e => e.c === b.c && e.n === b.n && plain(e) === plain(b)); if (e) { this.pair(b, e); return true } }
    // One layout or corner is much like another: those do not tell where they came from.
    for (const b of gone) { if (/^UI/.test(b.c)) continue; const best = extra.filter(e => e.c === b.c && e.n === b.n).map(e => ({ e, s: alike(b, e) })).sort((x, y) => y.s - x.s)[0]; if (best && (best.s >= 0.5 || extra.filter(e => e.c === b.c && e.n === b.n).length === 1 && gone.filter(g => g.c === b.c && g.n === b.n).length === 1)) { this.pair(b, best.e); return true } }
    return false
  }
}
/** For the script that sends: which instance in Studio is which element, whatever it is called there now. */
export function standing(base: Base, now: Dump): Record<string, string[]> {
  const m = new Match(base, now), paths = new Map([...walk(base)].map(([b, p]) => [b, p])), out: Record<string, string[]> = {}
  for (const [d, path] of walk(now)) { const b = m.now.get(d); if (b) out[path] = [b.id ?? `=${paths.get(b)}`, ...b.t ?? []] } return out
}

// MARK: what changed

const FAMILY = /^rbxasset:\/\/fonts\/families\/(.+)\.json$/
export function valued(v: unknown, kind: Kind, asset?: (id: string) => string | undefined): Value {
  if (kind === 'Font' && v && typeof v === 'object') { const f = v as { family: string; weight?: number; italic?: boolean }; return { family: FAMILY.exec(f.family)?.[1] ?? f.family, ...(f.weight && f.weight !== 400 ? { weight: f.weight } : {}), ...(f.italic ? { italic: true } : {}) } }
  if (kind === 'Content') { const id = /^rbxassetid:\/\/(\d+)$/.exec(String(v))?.[1]; return id && asset?.(id) || v as string }
  return v as Value
}
const KINDS: Record<string, TokenKind> = { Color3: 'Color3', number: 'number', UDim: 'UDim', UDim2: 'UDim2', Vector2: 'Vector2', Font: 'Font', string: 'string' }
/** What the file itself says of one property there: not what comes of it with styles. */
function said(doc: Doc, id: string, k: string, when?: string): Value | undefined {
  const of = (l: { props?: Props; when?: Record<string, Props> } | undefined) => (when === undefined ? l?.props : l?.when?.[when])?.[k]
  const n = index(doc).get(id)?.node; if (n) return of(n) ?? of(definition(doc, n.component)); const p = inner(doc, id); return p && (of(p.instance.over?.[p.path]) ?? of(p.node))
}
const stylesAt = (doc: Doc, id: string): string[] => { const n = index(doc).get(id)?.node; if (n) return n.styles ?? definition(doc, n.component)?.styles ?? []; const p = inner(doc, id); return p?.instance.over?.[p.path]?.styles ?? p?.node.styles ?? [] }
/** What a style gives it. */
const worn = (doc: Doc, id: string, k: string) => stylesAt(doc, id).map(s => doc.styles?.find(x => x.id === s)?.props?.[k]).findLast(v => v !== undefined)
/** A rule that every instance of a component shares is the component's. */
function homes(doc: Doc, ids: string[]): string[] {
  const parts = ids.map(id => inner(doc, id)), one = parts[0]?.node.id; if (ids.length < 2 || !one || parts.some(p => p?.node.id !== one || p.instance.over?.[p.path])) return ids
  const all = doc.screens.flatMap(s => { const t = expand(doc, s); return inside(t) }).filter(n => n.id!.endsWith(`/${one}`)); return all.length === ids.length ? [one] : ids
}

/** `code`: it is read from a view and not from Studio, with the elements that are made elsewhere in that file. There the order says something too, and some things are only code. */
export function changes(cur: Doc, sent: Sent, screen: string, now: Dump, asset?: (id: string) => string | undefined, code?: { loose: string[] }): Found[] {
  const base = sent.base[screen]; if (!base) return []
  const m = new Match(base, now), out: Found[] = [], styles = cur.styles ?? [], sheetTokens = new Map(Object.entries(base.k?.find(c => c.a)?.a ?? {}))
  const who = (d: Dump): string => { const up = d === now ? undefined : m.up.get(d); return up && up.c !== 'StyleSheet' ? `${who(up)} › ${d.n}` : d.n }, whoWas = (b: Base): string => { const up = b === base ? undefined : m.up.get(b); return up ? `${whoWas(up)} › ${b.n}` : b.n }
  const part = 'This is inside an instance of a component, where only its properties can be changed. Change the component instead.'
  const add = (f: Omit<Found, 'screen' | 'key' | 'take' | 'order'> & { take: () => void; order?: number }, id: string) => {
    const c: Found = { order: 1, ...f, screen, key: JSON.stringify([id, f.what, f.to ?? null]), take: [f.take] }
    if (!c.no) { if (!c.edits.length) return; try { apply(cur, c.edits) } catch (e) { c.no = c.edits.some(x => 'id' in x && !index(cur).has(x.id.split('/')[0]!)) ? 'It is not in the file any more.' : (e as Error).message } }
    out.push(c)
  }
  const only = (who: string, what: string, no: string, id: string) => add({ who, what, no, edits: [], take: () => {} }, id)
  /** What code says of its properties. True: that is another thing than it was, so there is no value to compare. */
  const coded = (b: Dump | undefined, n: Dump, where: string, id: string): (k: string) => boolean => {
    const odd = new Set<string>(); if (!code) return k => odd.has(k)
    for (const k of new Set([...Object.keys(b?.g ?? {}), ...Object.keys(n.g ?? {})])) {
      const was = b?.g?.[k], is = n.g?.[k]; if (was === is) continue; const real = k in (CLASSES[b?.r ? (b as Base).cls! : n.c] ?? {})
      // A value in the place of what code gave: it is the sample now.
      if (is === undefined && real && n.p?.[k] !== undefined && !same(b!.p?.[k], n.p[k])) continue
      odd.add(k); const what = k === '*' ? 'Properties' : k.replace(/ /g, '')
      only(where, what, is === undefined ? real ? 'Code does not give this any more. If that is meant, take its name for code away here.' : 'This was code, and it is gone.' : was !== undefined ? `The code of this was changed: ${line(is)}` : real || k === 'Name' ? `Code works this out now: ${line(is)}` : /^[A-Za-z]\w*$/.test(k) && !/^(ref|function|action)$/.test(k) ? 'The editor does not have this property.' : `This is code: ${line(is)}`, `${id}.${k}`)
    }
    return k => odd.has(k)
  }
  /** The place after what is before it in the code, in what the file has. Without one, the end. */
  const after = (n: Dump, parent: string): { index?: number } => { if (!code) return {}; const kids = index(cur).get(parent)?.node.children ?? [], all = m.up.get(n)!.k!; for (let i = all.indexOf(n) - 1; i >= 0; i--) { const b = m.now.get(all[i]!), at = b?.id === undefined ? -1 : kids.findLastIndex(x => (b.ids ?? [b.id]).includes(x.id)); if (at >= 0) return { index: at + 1 } } return { index: 0 } }
  /** One property of an element, a style or a variant. */
  const property = (ids: string[], cls: string, k: string, was: unknown, is: unknown, where: string, when: string | undefined, take: () => void) => {
    const kind = CLASSES[cls]?.[k]; if (!kind) return
    const token = (v: unknown): Value | undefined => { const t = typeof v === 'string' && /^\$(\w+)$/.exec(v)?.[1]; if (when === undefined && !isRule || !t) return; const own = cur.tokens?.find(x => x.name === t); return own ? { token: t } : kind === 'string' && sheetTokens.has(t) ? sheetTokens.get(t)![1] as Value : undefined }
    const isRule = where.startsWith('@rule '), conv = (v: unknown) => v === undefined ? undefined : token(v) ?? valued(v, kind, asset), from = conv(was), to = conv(is), to_ = ids.length ? homes(cur, ids) : ids
    const reset = (id: string) => isRule || !id.includes('/') && !index(cur).get(id)?.node.component ? null : DEFAULTS[cls]![k]!
    const here = said(cur, to_[0]!, k, when), before = said(sent.doc, to_[0]!, k, when)
    if (to !== undefined && same(here, to)) return // the same was done here
    const what = when ? `${k} (${when})` : k, bad = to !== undefined && !isToken(to) && !valid(kind, to)
    const show = isRule ? { from, to } : { from: from ?? here ?? worn(cur, ids[0]!, k) ?? DEFAULTS[cls]![k], to: to ?? DEFAULTS[cls]![k] }
    add({ who: where.replace('@rule ', ''), what, ...(show.from === undefined ? {} : { from: show.from }), ...(show.to === undefined ? {} : { to: show.to }), ...(same(here, before) ? {} : { here: here ?? 'default' }), ...(bad ? { no: 'This value cannot be used here.' } : {}), edits: to_.map(id => ({ op: 'set', id, props: { [k]: to ?? reset(id) }, ...(when ? { when } : {}) })), take }, to_.join())
  }
  const set = (o: Record<string, unknown>, k: string, v: unknown) => { if (v === undefined) delete o[k]; else o[k] = structuredClone(v) }

  // MARK: elements
  const adding = new Set<Dump>()
  for (const [n] of walk(now)) {
    if (code && n.x && !adding.has(n)) { const up = m.up.get(n)!, b = m.now.get(up); if (b && !b.k?.some(c => c.x && c.n === n.n && c.c === n.c)) only(n.c ? who(n) : who(up), n.c ? `Added ${n.c}` : 'Children', n.c ? `The editor has no ${n.c}.` : `Code makes something here: ${n.n}`, `+${b.id}/${n.n}`) }
    if (!known(n)) continue
    const b = m.now.get(n), up = m.up.get(n)
    if (!b) {
      if (!n.p || !up || adding.has(n)) { if (code && n.r && up) only(`Rule ${n.n}`, 'Added StyleRule', 'A rule cannot be brought in. Make a style or a variant here.', `+${n.n}`); continue }
      const into = m.now.get(up); if (!into?.id) continue
      const moves: Edit[] = [], put: (() => void)[] = [], came: string[] = []
      const build = (d: Dump): [Node, Base] => {
        adding.add(d); d.k?.forEach(c => c.x && adding.add(c)); const id = newId(), kids: Node[] = [], mine: Base = { c: d.c, n: d.n, id, fresh: true, p: structuredClone(d.p ?? {}), t: [...d.t ?? []], k: [] }, dressed = styles.filter(s => s.class === d.c && d.t?.includes(s.name!)).map(s => s.id!)
        for (const c of d.k ?? []) { const had = m.now.get(c); if (had?.id) { moves.push({ op: 'move', id: had.id, parent: id, ...(code ? { index: mine.k!.length } : {}) }); came.push(had.n); mine.k!.push(had); put.push(() => { const p = parentIn(base, had); if (p) p.k = p.k!.filter(x => x !== had) }) } else if (known(c) && c.p) { const [x, y] = build(c); kids.push(x); mine.k!.push(y) } }
        const props = Object.fromEntries(Object.entries(d.p ?? {}).map(([k, v]) => [k, valued(v, CLASSES[d.c]![k]!, asset)]))
        return [{ class: d.c, id, name: d.n, ...(Object.keys(props).length ? { props } : {}), ...(dressed.length ? { styles: dressed } : {}), ...(kids.length ? { children: kids } : {}) }, mine]
      }
      const [node, mine] = build(n), into_ = into.ids ?? [into.id], made = [n, ...(n.k ? [...walk(n)].map(x => x[0]) : [])].find(d => d.w !== undefined), more = into_.slice(1).map(() => renewed(node)); if (more.length) alongside(mine, [node, ...more])
      const inst = into.id.includes('/') || !!index(cur).get(into.id)?.node.component, count = inside(node).length
      // In code the last goes first, so that none is in the way of the place of another.
      add({ order: code ? -(out.length + 1) * 1e-6 : 0, who: who(n), what: `Added ${n.c}${count ? ` with ${count} inside` : ''}${came.length ? `, and moved ${came.slice(0, 3).join(', ')}${came.length > 3 ? ` and ${came.length - 3} more` : ''} into it` : ''}`, ...(inst ? { no: 'It was added inside an instance of a component. It stays in Studio, or add it to the component here.' } : {}), kept: true, ...(made ? { no: `Code decides whether it is there: ${line(made.w!)}` } : more.length && came.length ? { no: 'Something that is not in the list was moved into its items.' } : {}), edits: [...into_.map((p, i): Edit => ({ op: 'add', parent: p, node: i ? more[i - 1]! : node, ...after(n, p) })), ...moves], take: () => { put.forEach(f => f()); (into.k ??= []).push(mine) } }, `+${into.id}/${n.n}/${plain(n)}`)
      // Sending puts back a modifier that the element has here already.
      const last = out.at(-1)!; if (code) { delete last.kept; if (!last.no) for (const [d] of walk(n)) { coded(undefined, d, who(d), `+${into.id}/${who(d)}`); for (const c of d.k ?? []) if (c.x) only(who(d), 'Children', c.c ? `The editor has no ${c.c}.` : `Code makes something here: ${c.n}`, `+${who(d)}/${c.n}`) } continue }
      if (last.no && !inst && /^UI/.test(n.c)) delete last.kept
      continue
    }
    if (b.r && n.r) {
      const where = `@rule ${ruleName(cur, b)}`
      if (n.r.s !== b.r.s) add({ who: ruleName(cur, b), what: 'Selector', from: b.r.s, to: n.r.s, no: 'The selector of a rule cannot be brought in.', edits: [], take: () => {} }, b.r.s)
      const odd = coded(b, n, ruleName(cur, b), b.n)
      for (const k of new Set([...Object.keys(b.r.p), ...Object.keys(n.r.p)])) if (!odd(k) && !same(b.r.p[k], n.r.p[k])) property(b.ids ?? [], b.cls!, k, b.r.p[k], n.r.p[k], where, b.when, () => set(b.r!.p, k, n.r!.p[k]))
      if (!same(sorted(b.r.g), sorted(n.r.g)) && b.ids?.length) {
        const { '*': all, ...props } = n.r.g, t: Timings = { ...all, ...(Object.keys(props).length ? { props } : {}) }, ids = homes(cur, b.ids), when = b.when, more = (id: string) => when === undefined ? { when: index(cur).get(id)?.node.transition?.when } : {}
        const text = (g: Glides) => Object.entries(g).map(([k, x]) => `${k === '*' ? '' : `${k} `}${x.time} s ${x.style ?? 'Quad'} ${x.direction ?? 'Out'}`).join(', ') || 'none'
        add({ who: ruleName(cur, b), what: `Transition${when ? ` (${when})` : ''}`, from: text(b.r.g), to: text(n.r.g), edits: ids.map(id => { const w = more(id); return { op: 'set', id, transition: { ...t, ...(w.when ? { when: w.when } : {}) }, ...(when ? { when } : {}) } }), take: () => { b.r!.g = structuredClone(n.r!.g) } }, ids.join())
      }
      continue
    }
    if (b.a && n.a) {
      for (const k of new Set([...Object.keys(b.a), ...Object.keys(n.a)])) {
        const was = b.a[k], is = n.a[k]; if (same(was, is)) continue
        const own = cur.tokens?.find(t => t.name === k), before = sent.doc.tokens?.find(t => t.name === k), kind = is && KINDS[is[0]], value = kind && valued(is![1], kind === 'number' ? 'float' : kind); if (own && same(own.value, value)) continue
        const from = was && KINDS[was[0]] ? valued(was[1], KINDS[was[0]] === 'number' ? 'float' : KINDS[was[0]] as Kind) : undefined
        add({ who: 'Tokens', what: k, ...(from === undefined ? {} : { from }), ...(value === undefined || !kind ? {} : { to: value }), ...(own && before && !same(own.value, before.value) ? { here: own.value } : {}),
          ...(!is ? { no: `The token was deleted in ${code ? 'the code' : 'Studio'}. Delete it here if it is not needed.` } : !kind ? { no: `A ${is[0]} cannot be a token here.` } : was && !own ? { no: 'The token is not in the file any more.' } : {}),
          edits: kind ? [{ op: 'token', name: k, to: { ...(own ? {} : { kind }), value: value! } }] : [], take: () => { if (is) b.a![k] = is; else delete b.a![k] } }, `$${k}`)
      }
      continue
    }
    if (b.q && n.q) {
      for (const k of ['MinSize', 'MaxSize'] as const) if (!same(b.q[k], n.q[k])) add({ who: `@${b.n}`, what: k, ...(b.q[k] ? { from: b.q[k] as Value } : {}), ...(n.q[k] ? { to: n.q[k] as Value } : {}), edits: [{ op: 'query', name: b.n, to: { [k]: (n.q[k] as [number, number] | undefined) ?? null } }], take: () => set(b.q!, k, n.q![k]) }, `@${b.n}`)
      if (b.q.PreferredInput !== n.q.PreferredInput) add({ who: `@${b.n}`, what: 'PreferredInput', ...(b.q.PreferredInput ? { from: b.q.PreferredInput as Value } : {}), ...(n.q.PreferredInput ? { to: n.q.PreferredInput as Value } : {}), edits: [{ op: 'query', name: b.n, to: { PreferredInput: (n.q.PreferredInput as string | undefined) ?? null } }], take: () => set(b.q!, 'PreferredInput', n.q!.PreferredInput) }, `@${b.n}`)
      continue
    }
    if (b.s && n.s) { if (b.s !== n.s) add({ who: who(n), what: 'Source', no: 'This script is generated. Sending generates it again, so put your own code in another script.', edits: [], take: () => {} }, who(n)); continue }
    if (!b.id) continue
    const id = b.id, ids = b.ids ?? [id], inst = id.includes('/'), odd = coded(b, n, who(n), id)
    if (code && b.w !== n.w) only(who(n), 'Code', n.w === undefined ? 'Code decided whether it is there, and does not any more.' : `Code decides whether it is there: ${line(n.w)}`, `${id}.w`)
    if (b.n !== n.n && !odd('Name') && (index(cur).get(id)?.node.name ?? '') !== n.n) add({ who: whoWas(b), what: 'Name', from: b.n, to: n.n, ...(inst ? { no: part } : {}), edits: ids.map(id => ({ op: 'set', id, name: n.n })), take: () => { b.n = n.n } }, id)
    const home = m.up.get(b) as Base | undefined, to = up && m.now.get(up)
    if (home && to?.id && to !== home) add({ who: whoWas(b), what: 'Parent', from: home.n, to: up!.n, ...(inst || to.id.includes('/') ? { no: part } : ids.length !== (to.ids ?? [to.id]).length ? { no: 'It was moved into or out of the items of a list.' } : {}), edits: ids.map((id, i) => { const p = to.ids?.[i] ?? to.id!; return { op: 'move', id, parent: p, ...after(n, p) } }), take: () => { const p = parentIn(base, b); if (p) p.k = p.k!.filter(x => x !== b); const all = m.up.get(n)!.k!, next = code && all.slice(all.indexOf(n) + 1).map(x => m.now.get(x)).find(x => x && to.k?.includes(x)); (to.k ??= []).splice(next ? to.k.indexOf(next) : to.k.length, 0, b) } }, id)
    if (n.c === 'UICorner') {
      if (!Object.keys(CLASSES.UICorner!).some(odd) && !same(sorted(b.p), sorted(n.p))) {
        const all = n.p!.CornerRadius ?? (n.p!.TopLeftRadius ? undefined : DEFAULTS.UICorner!.CornerRadius), show = (p: Record<string, unknown>) => (p.TopLeftRadius ? CORNERS.flatMap(k => (p[k] as number[])[0] ? p[k] as number[] : [(p[k] as number[])[1]!]).join(', ') : p.CornerRadius ?? DEFAULTS.UICorner!.CornerRadius) as Value
        add({ who: who(n), what: 'CornerRadius', from: show(b.p!), to: show(n.p!), edits: ids.map(id => ({ op: 'set', id, props: all ? { CornerRadius: all as Value } : { CornerRadius: null, ...n.p as Props } })), take: () => { b.p = structuredClone(n.p!) } }, id)
      }
    } else for (const k of new Set([...Object.keys(b.p ?? {}), ...Object.keys(n.p ?? {})])) if (!odd(k) && !same(b.p![k], n.p![k])) property(ids, n.c, k, b.p![k], n.p![k], who(n), undefined, () => set(b.p!, k, n.p![k]))
    const mine = styles.filter(s => s.class === n.c), on = mine.filter(s => n.t!.includes(s.name!)), off = mine.filter(s => b.t!.includes(s.name!)), more = on.filter(s => !off.includes(s)), less = off.filter(s => !on.includes(s))
    if (more.length || less.length) { const next = (id: string) => { const now = stylesAt(cur, id); return [...now.filter(x => !less.some(s => s.id === x)), ...more.map(s => s.id!).filter(x => !now.includes(x))] }; if (ids.some(id => !same(stylesAt(cur, id), next(id)))) add({ who: who(n), what: 'Styles', from: off.map(s => s.name).join(', '), to: on.map(s => s.name).join(', '), edits: ids.map(id => ({ op: 'set', id, styles: next(id) })), take: () => { b.t = [...b.t!.filter(t => !less.some(s => s.name === t)), ...more.map(s => s.name!)] } }, id) }
  }
  if (code) for (const [n] of walk(now)) { const b = m.now.get(n); if (!b?.id || !known(n)) continue; const t = (d: Dump) => (d.t ?? []).filter(t => !styles.some(s => s.class === d.c && s.name === t)), more = t(n).filter(x => !t(b).includes(x)), less = t(b).filter(x => !t(n).includes(x)); if (more.length || less.length) only(who(n), 'Tags', [more.length ? `${more.join(', ')} is not a style here.` : '', less.length ? `${less.join(', ')} gives it what its variants and tokens say, and is gone.` : ''].filter(Boolean).join(' '), `${b.id}.t`) }
  // MARK: what is gone
  for (const [b] of walk(base)) {
    const up = m.up.get(b) as Base | undefined; if (m.was.has(b) || !up || !m.was.has(up)) continue
    if (b.id) { if (!b.id.includes('/') && !index(cur).has(b.id)) continue; add({ order: 2, who: whoWas(b), what: `Deleted ${b.c}`, ...(b.id.includes('/') ? { no: part } : {}), ...(code?.loose.includes(`${b.c} ${b.n}`) ? { no: 'It was moved into code of its own.' } : {}), edits: (b.ids ?? [b.id]).map(id => ({ op: 'delete', id })), take: () => { const p = parentIn(base, b); if (p) p.k = p.k!.filter(x => x !== b) } }, `-${b.id}`) }
    else if (b.r || b.a || b.q) add({ who: b.r ? ruleName(cur, b) : b.n, what: `Deleted ${b.c}`, no: 'Sending puts it back.', edits: [], take: () => {} }, `-${b.n}`)
  }
  // MARK: in another order
  // As a rule the rest is brought in too, so the places are those of after that.
  let then = cur; if (code) for (const f of [...out].sort((a, b) => a.order - b.order)) if (!f.no) try { then = apply(then, f.edits) } catch { /* it goes by what is there */ }
  if (code) for (const [n] of walk(now)) {
    const b = m.now.get(n); if (!b?.id || b.fresh || b.id.includes('/') || !known(n)) continue
    const ours = (x: Base) => x.id !== undefined && !x.fresh && m.up.get(x) === b && m.up.get(m.was.get(x) ?? x) === n, was = (b.k ?? []).filter(ours), is = (n.k ?? []).map(c => m.now.get(c)).filter((x): x is Base => !!x && ours(x)); if (same(was.map(x => x.id), is.map(x => x.id))) continue
    const edits = (b.ids ?? [b.id]).flatMap((parent, i): Edit[] => { const id = (x: Base) => x.l ? x.ids! : [x.ids?.[i] ?? x.id!], all = (index(then).get(parent)?.node.children ?? []).map(c => c.id!), want = is.flatMap(id).filter(x => all.includes(x)), out: Edit[] = []; want.forEach((x, n) => { const last = all.indexOf(want[n - 1]!), at = all.indexOf(x); if (!n || at > last) return; all.splice(at, 1); all.splice(last, 0, x); out.push({ op: 'move', id: x, parent, index: last }) }); return out })
    add({ order: 3, who: who(n), what: 'Order of children', from: was.map(x => x.n).join(', '), to: is.map(x => x.n).join(', '), edits, take: () => { const next = [...is]; b.k = b.k!.map(x => is.includes(x) ? next.shift()! : x) } }, b.id)
  }
  return out.sort((a, b) => a.order - b.order)
}
/** The same once more, as elements of their own. */
const renewed = (n: Node): Node => ({ ...structuredClone(n), id: newId(), ...(n.children ? { children: n.children.map(renewed) } : {}) })
const alongside = (b: Base, all: Node[]) => { b.ids = all.map(n => n.id!); let i = 0; for (const c of b.k ?? []) if (all[0]!.children?.[i]?.id === c.id) { alongside(c, all.map(n => n.children![i]!)); i++ } }
function parentIn(top: Base, b: Base): Base | undefined { for (const [p] of walk(top)) if (p.k?.includes(b)) return p; return }
/** A rule by what it is for, not by its selector. */
function ruleName(doc: Doc, b: Base): string {
  const id = b.ids?.[0]; if (!id) return b.n; const all = index(doc), at = all.get(id)
  if (at?.in === 'styles') { let s = at; while (s.parent) s = all.get(s.parent.id!)!; return `Style ${s.node.name}${s === at ? '' : ` › ${at.node.class}`}` }
  const node = at?.node ?? inner(doc, id)?.node; return node ? `${node.name ?? node.class}${b.ids!.length > 1 ? ` (${b.ids!.length} instances)` : ''}` : b.n
}

/** The same change found in several screens, such as to a style they share, is one. */
export function merged(all: Found[]): Found[] { const out = new Map<string, Found>(); for (const f of all) { const had = out.get(f.key); if (had) had.take.push(...f.take); else out.set(f.key, f) } return [...out.values()].sort((a, b) => a.order - b.order) }
