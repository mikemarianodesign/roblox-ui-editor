// A screen as a component of React, Vide, Fusion or Facet: the view, which the editor owns, for the engineer's own file to give data to.
// What it does when it is used is the script of a normal export, in one Runtime module for all views (src/core/script.ts).

import { expand, type Path } from './components.ts'
import { typeOf, viewOf, type Given, type View } from './code.ts'
import type { Doc } from './edits.ts'
import { luaString, luaValue } from './export.ts'
import { CLASSES, get, isGui, isToken, type Kind, type Node, type Value } from './model.ts'
import { BODY, LISTS, lua, partsOf, Raw, SELECTED, type Parts } from './script.ts'
import { compile, conditions, kinds, paths, started, type Piece } from './sheet.ts'

/** What a view can be written for. Facet's state and elements are those of Compose, which comes with it. */
export const WAYS = ['React', 'Vide', 'Fusion', 'Facet'] as const
export type Way = typeof WAYS[number]
export const isWay = (x: unknown): x is Way => WAYS.includes(x as Way)
/** Where the library is in the game, as the code says it. */
export const PACKAGE: Record<Way, string> = { React: 'ReplicatedStorage.Packages.React', Vide: 'ReplicatedStorage.Packages.Vide', Fusion: 'ReplicatedStorage.Packages.Fusion', Facet: 'ReplicatedStorage.Facet' }
export const isPackage = (s: string) => /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)+$/.test(s)
export const MARK = '-- Made by Roblox UI Editor'
/** How a view is when it is first there: a closed one is opened by a button or by code. One the design has off shows all the same, as code would not use it otherwise; a cover hides all that is behind it. */
export type Start = 'on' | 'off' | 'cover' | 'closed'
export interface Shown { name: string; gui: string; start: Start }
/** Which of them a script that only shows them has on: a cover only if there is nothing else. */
export const shows = (views: Shown[]) => { const on = new Set(views.filter(v => v.start !== 'cover').map(v => v.name)); if (!on.size && views[0]) on.add(views[0].name); return on }
/** A script that shows views, for a game that has none. It is made once: from then on it is the engineer's. */
export function starter(way: Way, views: Shown[], base: string, lib: string): string {
  const get = (at: string) => { const [s, ...rest] = at.split('.'); return s + rest.map(r => /^[A-Za-z_]\w*$/.test(r) ? `.${r}` : `[${luaString(r)}]`).join('') }, services = [...new Set([lib, base].map(x => x.split('.')[0]!))].sort(), home = lib.split('.').slice(0, -1).join('.')
  const need = [...(way === 'React' ? [`local React = require(${get(lib)})`, `local ReactRoblox = require(${get(`${home}.ReactRoblox`)})`] : [`local ${LIB[way]} = require(${get(lib)})`]), ...views.map(v => `local ${v.name} = require(${get(`${base}.${v.name}`)})`)]
  const on = shows(views), short = (v: Shown) => v.name.replace(/View$/, '') || v.name, choice = views.filter(v => v.start === 'off' || v.start === 'cover'), make = (v: Shown) => { const c = `React.createElement(${v.name}, {})`; return choice.includes(v) ? `if show.${short(v)} then ${c} else nil` : c }
  const closed = views.filter(v => on.has(v.name)).every(v => v.start === 'closed') ? views.find(v => on.has(v.name)) : undefined, samples = '-- Each view shows the samples of the design until you give it something, such as { title = "Shop" }.'
  const each = (f: (v: Shown) => string) => views.map(v => choice.includes(v) ? `if show.${short(v)} then\n\t${f(v)}\nend` : f(v)).join('\n')
  const show = way === 'Fusion' ? `${samples}
local scope = Fusion.scoped(Fusion)
${each(v => `${v.name}(scope, {}).Parent = playerGui`)}
` : way === 'Facet' ? `-- The views are native elements. Facet's own controls go with them: local UI = Facet.controls(runtime)
local runtime = Facet.Roblox.createRuntime()

${samples}
local function show_(view)
	runtime.mount(function()
		return view(runtime, {})
	end, playerGui)
end
${each(v => `show_(${v.name})`)}
`.replaceAll('show_', 'mount') : way === 'React' ? `${samples}
local function App()
	return React.createElement(React.Fragment, nil, {
${views.map(v => `\t\t${short(v)} = ${make(v)},`).join('\n')}
	})
end

local root = ReactRoblox.createRoot(Instance.new("Folder"))
root:render(ReactRoblox.createPortal(React.createElement(App), playerGui))
` : `${samples}
vide.mount(function()
	local views = {}
${views.map(v => choice.includes(v) ? `\tif show.${short(v)} then\n\t\ttable.insert(views, ${v.name}({}))\n\tend` : `\ttable.insert(views, ${v.name}({}))`).join('\n')}
	return views
end, playerGui)
`
  return `-- Shows the screens. Roblox UI Editor made this file. It is yours to change: after that, the editor leaves it as it is.
local Players = game:GetService("Players")
${services.map(s => `local ${s} = game:GetService("${s}")`).join('\n')}

${need.join('\n')}

local playerGui = Players.LocalPlayer:WaitForChild("PlayerGui")

${choice.length ? `-- The design has these turned off, as code says when they show. True shows one, with its samples.\nlocal show = {\n${choice.map(v => `\t${short(v)} = ${on.has(v.name)},${v.start === 'cover' ? ' -- covers the whole screen' : ''}`).join('\n')}\n}\n\n` : ''}${show}${closed ? `\n-- It starts closed, and nothing here opens it.\nplayerGui:WaitForChild(${luaString(closed.gui)}).Enabled = true\n` : ''}`
}
const big = (s: string) => s[0]!.toUpperCase() + s.slice(1), named = (s: string) => /^[A-Za-z_]\w*$/.test(s) ? s : `[${luaString(s)}]`
const inner = (n: Node): Node[] => [n, ...(n.children ?? []).flatMap(inner)]

/** One list of the view, with the one item, and the one page, that all of them are made from. */
interface Made { given: Given; home: string; item: Node; page?: Node; /** What its type and its functions are called. */ one: string; suffix: string }

/** What the tab of an item opens. */
export const pageOf = (item: Node, all: Map<string, Node>) => all.get(inner(item).find(x => x.interaction?.does === 'Tab')?.interaction?.target ?? '')
/** The file with every screen written out, and in this one only the first item of each list. */
function cut(doc: Doc, root: string, view: View): { doc: Doc; tree: Node; lists: Made[]; /** As they are in the design. */ nodes: Map<string, Node> } {
  const plain = (n: Node): Node => { const { component: _, over: __, ...rest } = n; return { ...rest, ...(n.children ? { children: n.children.map(plain) } : {}) } }
  const screens = doc.screens.map(s => plain(expand(doc, s))), i = doc.screens.findIndex(s => s.id === root), lists: Made[] = [], away = new Set<string>(), all = inner(screens[i]!), byId = new Map(all.map(n => [n.id!, n]))
  for (const g of view.given) if (g.kind === 'list' && g.items?.length) {
    const items = g.items.map(id => byId.get(id)!), pages = items.map(n => pageOf(n, byId)), tabs = g.open !== undefined
    items.slice(1).forEach(n => away.add(n.id!)); if (tabs) pages.slice(1).forEach(n => away.add(n!.id!))
    const key = g.fields![0]!.samples[0] as string, name = tabs ? pages[0]!.name ?? '' : '', tail = tabs && pages.every((p, i) => p!.name === `${g.fields![0]!.samples[i]}${name.slice(key.length)}`) ? name.slice(key.length) : 'Page'
    let one = /[^s]s$/i.test(g.name) && g.name.length > 3 ? g.name.slice(0, -1) : `${g.name}Item`; one = big(one); while (/^(Props|React|Fusion|Facet|Compose|Computed|Children|Host|Runtime|SAMPLES|STYLES|SPEC)$/.test(one) || one === view.name || lists.some(l => l.one === one)) one += 'Item'
    lists.push({ given: g, home: all.find(n => n.children?.includes(items[0]!))!.id!, item: items[0]!, ...(tabs ? { page: pages[0]! } : {}), one, suffix: tail })
  }
  // What differs between the items is given by code, so that no style says it for all of them.
  const loose = new Map<string, Set<string>>(); for (const l of lists) for (const f of l.given.fields!) if (f.found) for (const p of f.places) { const id = p.ids[0]!; loose.set(id, (loose.get(id) ?? new Set()).add(p.k)) }
  const prune = (n: Node): Node => { const off = loose.get(n.id!); return { ...n, ...(off && n.props ? { props: Object.fromEntries(Object.entries(n.props).filter(([k]) => !off.has(k))) } : {}), ...(n.children ? { children: n.children.filter(c => !away.has(c.id!)).map(prune) } : {}) } }
  const now = screens.map((s, x) => x === i ? prune(s) : s), { components: _, ...rest } = doc, out = { ...rest, screens: now }
  return { doc: out, tree: now[i]!, lists, nodes: byId }
}

interface Making { way: Way; view: View; doc: Doc; lists: Made[]; nodes: Map<string, Node>; /** Windows that the runtime opens, when code says so. */ windows: Set<string> }
/** A value of the file, as Luau. A token is the value that it has. */
function literal(m: Making, kind: Kind, v: Value): string { for (let i = 0; isToken(v) && i < 9; i++) { const t = m.doc.tokens?.find(t => t.name === (v as { token: string }).token); if (!t) break; v = t.value } return luaValue(kind, v) }
const content = (k: string, v: string) => k.endsWith('Content') ? `Content.fromUri(${v})` : v
/** What code gives for this property, and the list it is an item of. */
function source(m: Making, id: string, k: string): { g: Given; list?: Made } | undefined {
  const on = (g: Given) => g.places.some(p => p.k === k && p.ids.includes(id))
  for (const g of m.view.given) { if (g.kind !== 'list' && on(g)) return { g }; const f = g.fields?.find(on), list = f && m.lists.find(l => l.given === g); if (list) return { g: f!, list } }
}
/** How those that keep values in sources say it: one that is read again when it changes, what is read in it, and the item that an element of a list is made from. */
const SAY: Record<Way, { live: (body: string) => string; read: (x: string) => string; item: string }> = {
  React: { live: b => b, read: x => x, item: 'item' },
  Vide: { live: b => `function() ${b} end`, read: x => `read(${x})`, item: 'item()' },
  Fusion: { live: b => `Computed(scope, function(use) ${b} end)`, read: x => `use(${x})`, item: 'use(item)' },
  Facet: { live: b => `function(use) ${b} end`, read: x => `value(use, ${x})`, item: 'use(item)' },
}
const LIB: Record<Way, string> = { React: 'React', Vide: 'vide', Fusion: 'Fusion', Facet: 'Facet' }
/** One property, as Luau; undefined if it is not set here at all. */
function property(m: Making, p: Piece, k: string): string | undefined {
  const kind = CLASSES[p.class]![k]!, own = p.props[k], s = p.id === undefined ? undefined : source(m, p.id, k), plain = own === undefined ? undefined : content(k, literal(m, kind, own)); if (!s) return plain
  // The runtime opens and closes it, with its animation.
  if (s.g.places.length && (k === 'Visible' || k === 'Enabled') && m.windows.has(p.id!)) return plain
  const react = m.way === 'React', say = SAY[m.way], from = s.list ? say.item : 'props', at = `${from}.${s.g.name}`
  const shape = (v: string) => { if (s.g.part === undefined) return content(k, v); const a = [...get<number[]>(m.nodes.get(p.id!)!, k)].map((x, i) => i === s.g.part ? i % 2 ? `math.round(${v})` : v : i % 2 ? String(Math.round(x)) : String(x)); return `UDim2.new(${a.join(', ')})` }
  // In a list every item has its own. What is the same in all of them, and what is on the screen, can be left out.
  if (s.list && s.g.found) return react ? shape(at) : say.live(`return ${shape(say.read(at))}`)
  const bool = kind === 'bool', easy = s.g.part === undefined && !k.endsWith('Content')
  if (react) return plain === undefined ? easy ? at : `${at} and ${shape(at)}` : bool ? `if ${at} == nil then ${plain} else ${at}` : easy ? `${at} or ${plain}` : `if ${at} then ${shape(at)} else ${plain}`
  // Nothing cannot be given to a property in these, so without one from the start it is left to the styles.
  const sample = plain ?? content(k, literal(m, kind, get(m.nodes.get(p.id!)!, k))), now = say.live(`local v = ${say.read(at)} return if v == nil then ${sample} else ${shape('v')}`)
  if (plain !== undefined) return now
  // Asked where the element is made, outside of what is read again, so there is no `use` there.
  const once = s.list && m.way === 'Facet' ? `item:peek().${s.g.name}` : s.list && m.way === 'Fusion' ? `Fusion.peek(item).${s.g.name}` : at
  return `if ${once} == nil then nil else ${now}`
}

/** A screen that the design has off, which nothing but code would show. To code, a view that is there shows. */
const hidden = (m: Making, p: Piece) => p.props.Enabled === false && !m.windows.has(p.id!) && !source(m, p.id!, 'Enabled')
/** Whether one thing in it is all over the screen, and can't be seen through. */
const covers = (p: Piece) => p.children.some(c => { const s = c.props.Size as number[] | undefined; return 'AnchorPoint' in (CLASSES[c.class] ?? {}) && c.props.Visible !== false && Array.isArray(s) && s[0]! >= 1 && s[2]! >= 1 && ((c.props.BackgroundTransparency as number | undefined) ?? 0) < .1 })

/** The tree, as calls of React.createElement, or of what makes an element in the others. */
function tree(m: Making, p: Piece, d: number, top: 'screen' | 'item' | 'page' | null, list: Made | null): string {
  const t = '\t'.repeat(d), lines: string[] = [], react = m.way === 'React', vide = m.way === 'Vide', fusion = m.way === 'Fusion', name = top === 'item' ? 'key' : top === 'page' ? list!.suffix ? `key .. ${luaString(list!.suffix)}` : 'key' : luaString(p.name)
  lines.push(`Name = ${name}`)
  for (const k of new Set([...Object.keys(p.props), ...m.view.given.flatMap(g => [g, ...g.fields ?? []]).flatMap(g => g.places.filter(x => p.id !== undefined && x.ids.includes(p.id)).map(x => x.k))])) {
    if (top === 'screen' && k === 'Enabled' && hidden(m, p)) continue
    if (top === 'item' && k === 'LayoutOrder' || top === 'page' && k === 'Visible' || top === 'screen' && k === 'ResetOnSpawn') continue
    const v = property(m, p, k); if (v !== undefined) lines.push(`${k} = ${v}`)
  }
  if (top === 'item') lines.push(`LayoutOrder = ${react ? 'props.index' : vide ? 'function() return at()[key] or 0 end' : fusion ? 'Computed(scope, function(use) return use(at)[key] or 0 end)' : 'index'}`)
  if (top === 'page') lines.push('Visible = false')
  if (top === 'screen') lines.push('ResetOnSpawn = false')
  const tags = p.tags.filter(x => !(list && x === SELECTED && p.id !== undefined && m.nodes.get(p.id)?.interaction?.does === 'Tab' && m.nodes.get(p.id)?.interaction?.target === list.page?.id))
  const tagged = tags.map(x => `, ${luaString(x)}`).join('')
  if (tags.length && (react || vide)) lines.push(react ? `[React.Tag] = ${luaString(tags.join(' '))}` : `tag(${tagged.slice(2)})`)
  if (top && (react || vide)) lines.push(react ? 'ref = ref' : 'vide.action(made)')
  const seen = new Map<string, number>(), kids: string[] = []
  for (const c of p.children) {
    const l = m.lists.find(l => c.id === l.item.id || c.id === l.page?.id)
    if (l) { const what = `${l.one}${c.id === l.item.id ? '' : 'Page'}`; const n = l.given.name; kids.push(react ? `${t}\t\teach(${what}, lists.${n}, screen)` : fusion ? `${t}\t\teach(scope, ${what}, lists.${n}, screen)` : !vide ? `${t}\teach(runtime, ${what}, lists.${n}, screen)` : `${t}\tvide.indexes(lists.${l.given.name}.byKey, function(item, key) return ${what}(item, key, lists.${l.given.name}.at, screen) end)`); continue }
    const n = (seen.get(c.name) ?? 0) + 1; seen.set(c.name, n)
    const body = tree(m, c, react || fusion ? d + 2 : d + 1, null, list)
    kids.push(react ? body.replace(/^(\t+e\("\w+", \{\n)/, `$1${t}\t\t\tkey = ${luaString(n > 1 ? `${c.name} ${n}` : c.name)},\n`) : body)
  }
  if (react) return `${t}e(${luaString(p.class)}, {\n${lines.map(x => `${t}\t${x},\n`).join('')}${t}}${kids.length ? `, {\n${kids.map(k => `${k},\n`).join('')}${t}}` : ''})`
  if (fusion) return `${t}create(scope, ${luaString(p.class)}${tagged}) {\n${lines.map(x => `${t}\t${x},\n`).join('')}${kids.length ? `${t}\t[Children] = {\n${kids.map(k => `${k},\n`).join('')}${t}\t},\n` : ''}${t}}`
  if (!vide) return `${t}${tags.length ? 'tag(' : ''}Host.${p.class} {\n${[...lines.map(x => `${t}\t${x}`), ...kids].map(x => `${x},\n`).join('')}${t}}${tags.length ? `${tagged})` : ''}`
  return `${t}create ${luaString(p.class)} {\n${[...lines.map(x => `${t}\t${x}`), ...kids].map(x => `${x},\n`).join('')}${t}}`
}

const TYPES: Record<string, string> = { int: 'number' }
const typed = (m: Making, g: Given, optional: boolean) => { const t = `${g.kind === 'list' ? `{ ${m.lists.find(l => l.given === g)!.one} }` : g.name === 'key' && g.kind === 'key' ? 'string' : TYPES[g.kind] ?? typeOf(g)}${optional ? '?' : ''}`; return m.way === 'React' || g.kind === 'key' ? t : m.way === 'Vide' ? `(${t}) | (() -> ${t})` : m.way === 'Fusion' ? `Fusion.UsedAs<${t}>${optional ? '?' : ''}` : `(${t}) | Facet.ReadOnlyValue<${t}> | ((use: Facet.Use) -> ${t})` }
const GIVES: Record<string, string> = { key: 'key: string', value: 'value: any', text: 'text: string', open: 'open: boolean' }

/** Each part of the screen that does something, and below it the same for one item of each list. */
function split(m: Making, parts: Parts | null): { screen: Parts; of: Map<Made, Parts & { tab?: unknown }>; trouble: string[] } {
  const none = (): Parts => Object.fromEntries(LISTS.map(k => [k, []])) as unknown as Parts, screen = none(), of = new Map(m.lists.map(l => [l, none() as Parts & { tab?: unknown }])), trouble: string[] = []
  const raws = (v: unknown): Raw[] => v instanceof Raw ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(raws) : []
  const say = (e: any) => (e.at as Path).map(s => Array.isArray(s) ? s[0] : typeof s === 'string' ? s : 'item').join('/')
  const put = (k: typeof LISTS[number], e: any) => { const head = e.at?.[0], l = head instanceof Raw ? m.lists.find(l => l.given.name === head.of) : undefined; if (raws(e).some(r => r.of !== l?.given.name)) return void trouble.push(`${say(e)} acts on something in one item of ${raws(e).find(r => r.of !== l?.given.name)!.of}, which code may not have`); (l ? of.get(l)! : screen)[k].push(e) }
  for (const k of LISTS) for (const e of parts?.[k] ?? []) {
    if (k !== 'tabs') { put(k, e); continue }
    const tab = e.find((x: any) => x.to?.length === 1 && x.to[0] instanceof Raw && x.at[0] instanceof Raw), l = tab && m.lists.find(l => l.given.name === tab.at[0].of); if (l) { of.get(l)!.tab = tab; continue }
    const head = e[0].at[0]; if (raws(e).some(r => r.of !== (head instanceof Raw ? head.of : undefined))) trouble.push(`The tabs around ${say(e[0])} open something in one item of a list, which code may not have`); else (head instanceof Raw ? of.get(m.lists.find(l => l.given.name === head.of)!)! : screen).tabs.push(e)
  }
  return { screen, of, trouble }
}

const both = (l: Made) => [['item', l.item, l.one] as const, ...(l.page ? [['page', l.page, `${l.one}Page`] as const] : [])]
type Body = (of?: { of: Made; what: 'item' | 'page' }) => string
const inFusion = (head: string, name: string, lists: Made[], body: Body, given: boolean) => `${head}-- Fusion's New gives an element colors and a font of its own, which would win over the styles.
local function create(scope, class, ...)
	local tags = { ... }
	return function(props)
		local i = Fusion.Hydrate(scope, Instance.new(class))(props)
		for _, t in tags do
			i:AddTag(t)
		end
		table.insert(scope, i)
		return i
	end
end

${lists.length ? `-- A list by the keys of its items, so that one that moves stays the same element.
local function keyed(scope, now)
	return {
		now = now,
		byKey = Computed(scope, function(use)
			local out = {}
			for _, item in use(now) do
				out[item.key] = item
			end
			return out
		end),
		keys = Computed(scope, function(use)
			local out = {}
			for _, item in use(now) do
				out[item.key] = true
			end
			return out
		end),
		at = Computed(scope, function(use)
			local out = {}
			for i, item in use(now) do
				out[item.key] = i
			end
			return out
		end),
	}
end
local function each(scope, component, list, screen)
	return Fusion.ForPairs(scope, list.keys, function(_, scope, key)
		-- One that is on its way out is still asked for.
		local last
		local item = Computed(scope, function(use)
			last = use(list.byKey)[key] or last
			return last
		end)
		return key, component(scope, item, key, list.at, screen)
	end)
end

` : ''}${lists.flatMap(l => both(l).map(([what, , called]) => `local function ${called}(scope, item, key, at, screen)
	local i = ${body({ of: l, what })}
	table.insert(scope, screen.hold(${luaString(l.given.name)}, key, ${luaString(what)}, i))
	return i
end

`)).join('')}local function ${name}(scope: Fusion.Scope<any>, props: Props): ScreenGui
	local screen = Runtime.screen(SPEC)
${given ? '	local lists = {}\n' : ''}${lists.map(({ given: { name: n } }) => `	lists.${n} = keyed(scope, Computed(scope, function(use)
		return use(props.${n}) or SAMPLES.${n}
	end))
`).join('')}	local gui = ${body()}
	table.insert(scope, screen.mount(gui))
${given ? `	-- All that code gives, as it is now.
	local given = Computed(scope, function(use)
		local function read(t)
			local out = {}
			for k, v in t do
				out[k] = use(v)
			end
			return out
		end
		local now = { props = read(props), lists = {} }
		for name, list in lists do
			now.lists[name] = {}
			for i, item in use(list.now) do
				now.lists[name][i] = read(item)
			end
		end
		return now
	end)
	Fusion.Observer(scope, given):onBind(function()
		local now = Fusion.peek(given)
		screen.update(now.props, now.lists)
	end)
` : ''}	return gui
end
return ${name}
`
const inFacet = (head: string, name: string, lists: Made[], body: Body, given: boolean) => `${head}local function tag(i, ...)
	for _, t in { ... } do
		i:AddTag(t)
	end
	return i
end

${given ? `-- What code gives: a value, a cell or a formula, or a function of \`use\`.
local function value(use, v)
	if type(v) == "function" then
		return v(use)
	end
	return if Compose.isValue(v) then use(v) else v
end

` : ''}${lists.length ? `-- A list by the keys of its items, so that one that moves stays the same element.
local function each(runtime, component, list, screen)
	return Compose.keyed({
		from = list,
		key = function(item)
			return item.key
		end,
		render = function(item, index, key)
			return component(runtime, item, index, key, screen)
		end,
	})
end

` : ''}${lists.flatMap(l => both(l).map(([what, , called]) => `local function ${called}(runtime, item, index, key, screen)
	local Host = runtime.constructors
	local i = ${body({ of: l, what })}
	Compose.cleanup(screen.hold(${luaString(l.given.name)}, key, ${luaString(what)}, i))
	return i
end

`)).join('')}-- Call it where a component of Facet is called: in what \`app.mount\` or \`runtime.mount\` shows.
local function ${name}(runtime: Facet.Runtime, props: Props)
	local Host = runtime.constructors
	local screen = Runtime.screen(SPEC)
${given ? '	local lists = {}\n' : ''}${lists.map(({ given: { name: n } }) => `	lists.${n} = Compose.formula(function(use)
		return value(use, props.${n}) or SAMPLES.${n}
	end)
`).join('')}	local gui = ${body()}
	Compose.cleanup(screen.mount(gui))
${given ? `	Compose.watch(function(use)
		local now = {}
		for name, list in lists do
			now[name] = use(list)
		end
		screen.update(props, now, function(v)
			return value(use, v)
		end)
	end)
` : ''}	return gui
end
return ${name}
`
/** What the runtime puts in is not for the framework to make. */
function bare(piece: Piece) { const sheet = piece.children.find(c => c.class === 'StyleSheet'), queries = piece.children.filter(c => c.query); piece.children = piece.children.filter(c => c.class !== 'StyleSheet' && c.class !== 'StyleLink' && !c.query && c.source === undefined); return { sheet, queries } }
/** What the elements of a view are made from, in the same order, and what is the same in every item of a list as one of these. */
export function layout(doc: Doc, root: string): { piece: Piece; sheet: Piece | undefined; same: Map<string, string[]> } {
  const made = cut(doc, root, viewOf(doc, root)), piece = compile(made.doc)[doc.screens.findIndex(s => s.id === root)]!, { sheet } = bare(piece), same = new Map<string, string[]>(), beside = (all: Node[]) => { same.set(all[0]!.id!, all.map(n => n.id!)); all[0]!.children?.forEach((_, i) => beside(all.map(n => n.children![i]!))) }
  for (const l of made.lists) { const items = l.given.items!.map(id => made.nodes.get(id)!); beside(items); if (l.page) beside(items.map(n => pageOf(n, made.nodes)!)) }
  return { piece, sheet, same }
}
const HEAD = (from: string) => `${MARK}${from ? `, from ${from.replace(/[\r\n]/g, ' ')}` : ''}. Sending the design again writes this file again, so keep your own code in another one.\n`
/** What is in the way of writing this screen as a view, and the view. */
export function toView(doc: Doc, root: string, way: Way, o: { package?: string; from?: string } = {}): { name: string; code: string; trouble: string[]; start: Start } {
  const view = viewOf(doc, root), made = cut(doc, root, view), { lists } = made, at = doc.screens.findIndex(s => s.id === root), react = way === 'React'
  const piece = compile(made.doc)[at]!, live = started(made.doc, made.tree), nodes = made.nodes, ways = paths(piece), { sheet, queries } = bare(piece)
  // The way to what is in an item starts from that item.
  const go = (p: Piece, from: Path, above: Path) => { const l = lists.find(l => p.id !== undefined && (l.item.id === p.id || l.page?.id === p.id)); if (l) { above = ways.get(p.id!)!; from = [new Raw(l.item.id === p.id ? 'item' : 'page', l.given.name) as unknown as string] } if (p.id !== undefined && from.length) ways.set(p.id, [...from, ...ways.get(p.id)!.slice(above.length)]); p.children.forEach(c => go(c, from, above)) }
  go(piece, [], [])
  const parts = partsOf(made.doc, live, id => ways.get(id)), m: Making = { way, view, doc, lists, nodes, windows: new Set() }, windowAt = new Set((parts?.windows ?? []).map(w => lua(w.at)))
  for (const [id, p] of ways) if (windowAt.has(lua(p))) m.windows.add(id)
  const { screen, of, trouble } = split(m, parts)
  // Items go by LayoutOrder, as code gives them.
  const order = (p: Piece) => { if (lists.some(l => l.home === p.id)) for (const c of p.children) if (c.class === 'UIListLayout' || c.class === 'UIGridLayout') c.props.SortOrder = 'LayoutOrder'; p.children.forEach(order) }; order(piece)

  /** What code is told of, and the values and windows that it can set. */
  const wired = (given: Given[], ids: (g: string[]) => string[], keyed: boolean) => {
    const told = view.told.filter(t => !t.list && (t.gives[0] === 'key') === keyed), where = (id: string) => ways.get(id)
    const mine = (g: string[]) => ids(g).filter(id => ways.has(id))
    return {
      events: told.filter(t => !t.sets).flatMap(t => mine(t.ids).map(id => ({ at: where(id), name: t.name, text: t.gives.includes('text') || undefined }))),
      values: given.filter(g => g.value).flatMap(g => mine(g.value!).map(id => ({ at: where(id), name: g.name, tell: told.find(t => t.sets === g.name)?.name }))),
      opens: given.flatMap(g => g.places.filter(p => p.k === 'Visible' || p.k === 'Enabled').flatMap(p => mine(p.ids)).filter(id => m.windows.has(id)).map(id => ({ at: where(id), name: g.name, tell: told.find(t => t.sets === g.name)?.name }))),
    }
  }
  const table = (p: object, d: string) => { const e = Object.entries(p).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)); return e.length ? `{\n${e.map(([k, v]) => Array.isArray(v) && v.length > 1 && typeof v[0] === 'object' ? `${d}\t${k} = {\n${v.map(x => `${d}\t\t${lua(x)},\n`).join('')}${d}\t},\n` : `${d}\t${k} = ${lua(v)},\n`).join('')}${d}}` : '{}' }
  const flat = view.given.filter(g => g.kind !== 'list'), names = (w: ReturnType<typeof wired>) => [...new Set([...w.values, ...w.opens].map(x => x.name))], top = wired(flat, x => x, false)
  const listed = lists.map(l => { const own = new Set([l.item, ...(l.page ? [l.page] : [])].flatMap(inner).map(n => n.id!)), w = wired(l.given.fields!, g => g.filter(id => own.has(id)), true), { tab, ...rest } = of.get(l)!, t = view.told.find(t => t.list === l.home), sel = t && view.given[view.given.findIndex(g => g === l.given) + 1]; return { l, w, t, sel, parts: table({ ...rest, tab, ...w }, '\t\t\t') } })
  const val = (kind: string, v: Value) => kind === 'token' ? luaString(`$${(v as { token: string }).token}`) : luaValue(kind === 'number' ? 'float' : kind as Kind, v), row = (e: [string, string][]) => e.length ? `{ ${e.map(([k, v]) => `${named(k)} = ${v}`).join(', ')} }` : '{}'
  const rules = (sheet?.children ?? []).map(n => `\t\t{ ${luaString(n.rule!.selector)}, ${row(kinds(n.rule!).map(([k, kind, v]) => [k, val(kind, v)]))}${n.rule!.transition ? `, { ${Object.entries(n.rule!.transition).map(([k, x]) => `[${luaString(k)}] = TweenInfo.new(${x.time}, Enum.EasingStyle.${x.style ?? 'Quad'}, Enum.EasingDirection.${x.direction ?? 'Out'}${x.delay ? `, 0, false, ${x.delay}` : ''})`).join(', ')} }` : ''} },\n`).join('')
  const styles = sheet ? `{\n\ttokens = ${row((sheet.tokens ?? []).map(t => [t.name, val(t.kind, t.value)]))},\n\tqueries = ${row(queries.map(q => [q.name, row(conditions(q.query!).map(([k, kind, v]) => [k, val(kind, v)]))]))},\n\trules = {\n${rules}\t},\n}` : 'nil'
  const samples = lists.map(l => `\t${l.given.name} = {\n${l.given.items!.map((_, i) => `\t\t${row(l.given.fields!.filter(f => f.found || f.kind === 'key' || f.value).map(f => [f.name, literal(m, (f.kind === 'key' ? 'string' : f.kind) as Kind, f.samples[i] ?? '')]))},\n`).join('')}\t},\n`).join('')
  const types = `${lists.map(l => `export type ${l.one} = {\n${l.given.fields!.map(f => `\t${f.name}: ${typed(m, f, !f.found)},\n`).join('')}}\n`).join('')}-- Everything can be left out: then the samples of the design show.\nexport type Props = {\n${view.given.map(g => `\t${g.name}: ${typed(m, g, true)},\n`).join('')}${view.told.map(t => `\t${t.name}: ((${t.gives.map(x => x === 'value' ? `value: ${typeOf(view.given.flatMap(g => [g, ...g.fields ?? []]).find(g => g.name === t.sets && g.value)!)}` : GIVES[x]).join(', ')}) -> ())?,\n`).join('')}}\n`
  const lib = o.package ?? PACKAGE[way], service = lib.split('.')[0]!, known = service !== 'script'
  const spec = `local SPEC = {\n\tname = ${luaString(view.name)},\n\tstyles = STYLES,\n\tgiven = ${lua(names(top))},\n\tparts = ${table({ ...screen, ...top }, '\t')},\n\tlists = {${listed.length ? `\n${listed.map(({ l, w, t, sel, parts }) => `\t\t${l.given.name} = {\n${t ? `\t\t\tselected = ${luaString(sel!.name)},\n\t\t\tonSelect = ${luaString(t.name)},\n\t\t\tfirst = ${luaString(String(sel!.samples[0]))},\n` : ''}\t\t\tgiven = ${lua(names(w))},\n\t\t\tparts = function(item, page)\n\t\t\t\treturn ${parts.replace(/\n/g, '\n\t')}\n\t\t\tend,\n\t\t},\n`).join('')}\t` : ''}},\n}\n`
  const head = `${HEAD(o.from ?? '')}${known ? `local ${service} = game:GetService(${luaString(service)})\n` : ''}local ${LIB[way]} = require(${lib})\nlocal Runtime = require(script.Parent.Runtime)\n${{ React: 'local e = React.createElement\n', Vide: 'local create, read = vide.create, vide.read\n', Fusion: 'local Computed, Children = Fusion.Computed, Fusion.Children\n', Facet: 'local Compose = Facet.Compose\n' }[way]}\n${types}\n${lists.length ? `local SAMPLES = {\n${samples}}\n\n` : ''}local STYLES = ${styles}\n\n-- What does what, for the runtime.\n${spec}\n`
  const byId = new Map<string, Piece>(), walk = (p: Piece) => { if (p.id !== undefined) byId.set(p.id, p); p.children.forEach(walk) }; walk(piece)
  const code = way === 'Fusion' || way === 'Facet' ? (way === 'Fusion' ? inFusion : inFacet)(head, view.name, lists, n => tree(m, n ? byId.get(n.of[n.what]!.id!)! : piece, 1, n?.what ?? 'screen', n?.of ?? null).trim(), !!view.given.length) : react ? `${head}${lists.length ? `local function each(component, items, screen)
	local out = {}
	for i, item in items do
		out[i] = e(component, { key = item.key, item = item, index = i, screen = screen })
	end
	return e(React.Fragment, nil, out)
end

` : ''}${lists.flatMap(l => both(l).map(([what, n, called]) => `local function ${called}(props)
	local item, key, screen, ref = props.item, props.item.key, props.screen, React.useRef(nil)
	React.useLayoutEffect(function()
		return screen.hold(${luaString(l.given.name)}, key, ${luaString(what)}, ref.current)
	end, { key })
	return ${tree(m, byId.get(n.id!)!, 1, what, l).trim()}
end

`)).join('')}local function ${view.name}(props: Props)
	local ref, made = React.useRef(nil), React.useRef(nil)
	if not made.current then
		made.current = Runtime.screen(SPEC)
	end
	local screen = made.current
	local lists = {${lists.map(l => ` ${l.given.name} = props.${l.given.name} or SAMPLES.${l.given.name}`).join(',')}${lists.length ? ' ' : ''}}
	React.useLayoutEffect(function()
		return screen.mount(ref.current)
	end, {})
	React.useLayoutEffect(function()
		screen.update(props, lists)
	end)
	return ${tree(m, piece, 1, 'screen', null).trim()}
end
return ${view.name}
` : `${head}local function tag(...)
	local tags = { ... }
	return vide.action(function(i)
		for _, t in tags do
			i:AddTag(t)
		end
	end)
end

${lists.length ? `-- A list by the keys of its items, so that one that moves stays the same element.
local function keyed(now)
	return {
		now = now,
		byKey = vide.derive(function()
			local out = {}
			for _, item in now() do
				out[item.key] = item
			end
			return out
		end),
		at = vide.derive(function()
			local out = {}
			for i, item in now() do
				out[item.key] = i
			end
			return out
		end),
	}
end

` : ''}${lists.flatMap(l => both(l).map(([what, n, called]) => `local function ${called}(item, key, at, screen)
	local function made(i)
		vide.cleanup(screen.hold(${luaString(l.given.name)}, key, ${luaString(what)}, i))
	end
	return ${tree(m, byId.get(n.id!)!, 1, what, l).trim()}
end

`)).join('')}local function ${view.name}(props: Props)
	local screen = Runtime.screen(SPEC)
	local lists = {}
${lists.map(({ given: { name: n } }) => `	lists.${n} = keyed(function()
		return read(props.${n}) or SAMPLES.${n}
	end)
`).join('')}	local function made(gui)
		vide.cleanup(screen.mount(gui))
	end
	local gui = ${tree(m, piece, 1, 'screen', null).trim()}
	-- Vide takes away only what came from a function, so a view that goes takes its screen with it.
	vide.cleanup(gui)
	vide.effect(function()
		screen.update(props, {${lists.map(l => ` ${l.given.name} = lists.${l.given.name}.now()`).join(',')}${lists.length ? ' ' : ''}}, read)
	end)
	return gui
end
return ${view.name}
`
  return { name: view.name, code, trouble: [...view.trouble, ...trouble], start: m.windows.has(piece.id!) && piece.props.Enabled === false ? 'closed' : !hidden(m, piece) ? 'on' : covers(piece) ? 'cover' : 'off' }
}

/** What all views share. */
export const runtime = () => `--!nocheck
${HEAD('')}-- One for all the views in this folder: what opens, closes, slides, switches, moves and bursts, and the styles.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
${BODY}
local Runtime = {}

-- What to ask before a window opens or closes. A button in one view can open a window of another.
local ASKS = {}

-- One StyleSheet for each view, however many screens use it.
local sheets = {}
local function style(gui, spec)
	local styles = spec.styles
	if not styles or gui:FindFirstChildOfClass("StyleLink") then
		return
	end
	local sheet = sheets[spec]
	if not sheet then
		sheet = Instance.new("StyleSheet")
		sheet.Name = spec.name
		for name, value in styles.tokens do
			sheet:SetAttribute(name, value)
		end
		for priority, rule in styles.rules do
			local r = Instance.new("StyleRule")
			r.Name, r.Selector, r.Priority = rule[1], rule[1], priority
			r:SetProperties(rule[2])
			if rule[3] then
				r:SetPropertyTransitions(rule[3])
			end
			r.Parent = sheet
		end
		sheet.Parent = ReplicatedStorage
		sheets[spec] = sheet
	end
	for name, conditions in styles.queries do
		local query = Instance.new("StyleQuery")
		query.Name = name
		for k, v in conditions do
			query:SetCondition(k, v)
		end
		query.Parent = gui
	end
	local link = Instance.new("StyleLink")
	link.StyleSheet = sheet
	link.Parent = gui
end

-- A view that is on the screen. Elements of lists come and go on their own, so it waits until all of a change is there.
function Runtime.screen(spec)
	local screen, gui, with, whole, waiting = {}, nil, nil, nil, false
	local props, values, lists = {}, {}, {}
	for name in spec.lists do
		lists[name] = { at = {}, keys = {}, all = {}, values = {}, selected = nil, code = false, ready = false }
	end
	local function tell(name, key, ...)
		local f = name and props[name]
		if not f then
			return
		end
		if key == nil then
			f(...)
		else
			f(key, ...)
		end
	end

	-- Makes the parts of the screen, or of one item, work, and ties them to code. \`now\` has what code gives.
	local function begin(parts, key, now)
		local gives, ends = {}, {}
		for _, v in parts.values or {} do
			local control = find(gui, v.at)
			if control then
				local given = now()[v.name]
				if given ~= nil then
					control:SetAttribute("Value", given)
				end
			end
		end
		for _, o in parts.opens or {} do
			local window = find(gui, o.at)
			if window then
				local given = now()[o.name]
				if given ~= nil then
					window:SetAttribute("Open", given)
				end
				with.asks[window] = function(open)
					tell(o.tell, key, open)
					-- When code says what is open, a tap only asks.
					return now()[o.name] ~= nil
				end
				table.insert(ends, function()
					with.asks[window] = nil
				end)
				table.insert(gives, function()
					local open = now()[o.name]
					if open ~= nil and window:GetAttribute("Open") ~= open then
						window:SetAttribute("Open", open)
					end
				end)
			end
		end
		local stop = start(gui, parts, with)
		for _, v in parts.values or {} do
			local control = find(gui, v.at)
			if control then
				-- What code was told a moment ago comes back from it. A slider does not go back to that while it is dragged.
				local known, echo = control:GetAttribute("Value"), {}
				local connection = control:GetAttributeChangedSignal("Value"):Connect(function()
					local value = control:GetAttribute("Value")
					if value ~= known then
						known = value
						echo[value] = os.clock()
						tell(v.tell, key, value)
					end
				end)
				with.asks[control] = function(value)
					if now()[v.name] == nil then
						return false
					end
					tell(v.tell, key, value)
					return true
				end
				table.insert(ends, function()
					connection:Disconnect()
					with.asks[control] = nil
				end)
				table.insert(gives, function()
					local value = now()[v.name]
					local told = value ~= nil and echo[value]
					if value == nil or value == known then
						table.clear(echo)
					elseif not (told and os.clock() - told < 0.5) then
						known = value
						control:SetAttribute("Value", value)
					end
				end)
			end
		end
		for _, event in parts.events or {} do
			local element = find(gui, event.at)
			if element and event.text then
				-- What a player types, and not what code puts there itself.
				local known, typing = element.Text, element:IsFocused()
				local function look()
					local was = known
					known = element.Text
					if typing and known ~= was then
						tell(event.name, key, known)
					end
				end
				for _, connection in {
					element:GetPropertyChangedSignal("Text"):Connect(look),
					element.Focused:Connect(function()
						typing = true
					end),
					element.FocusLost:Connect(function()
						look()
						typing = false
					end),
				} do
					table.insert(ends, function()
						connection:Disconnect()
					end)
				end
			elseif element then
				local function used()
					tell(event.name, key)
				end
				local connection = element.Activated:Connect(used)
				-- Also by its shortcut.
				local also = with.bursts[element] or {}
				with.bursts[element] = also
				table.insert(also, used)
				table.insert(ends, function()
					connection:Disconnect()
					table.remove(also, table.find(also, used))
				end)
			end
		end
		return {
			give = function()
				for _, give in gives do
					give()
				end
			end,
			stop = function()
				stop()
				for _, f in ends do
					f()
				end
			end,
		}
	end

	-- Which item is selected, by code or by itself. If the one that was goes, the one that took its place is.
	local function choose(list, how, keys)
		local given, was = values[how.selected], list.selected
		list.code = given ~= nil
		if given ~= nil then
			list.selected = given
		elseif not list.ready then
			list.selected = if table.find(keys, how.first) then how.first else keys[1]
		elseif not (was and table.find(keys, was)) then
			list.selected = keys[math.min(was and table.find(list.keys, was) or 1, #keys)]
		end
	end

	local function settle()
		waiting = false
		if not gui or not gui:IsDescendantOf(game) then
			return
		end
		if not whole then
			with = shared()
			with.asks = ASKS
			whole = begin(spec.parts, nil, function()
				return values
			end)
		end
		for name, list in lists do
			local how = spec.lists[name]
			for key, at in list.at do
				if at.scope and (at.item ~= at.was[1] or at.page ~= at.was[2]) then
					at.scope.stop()
					at.scope = nil
				end
				if not at.item and not at.page then
					list.at[key] = nil
				end
			end
			local first = not list.ready
			list.ready = true
			for key, at in list.at do
				if not at.scope and at.item and (at.page or not how.selected) then
					local parts = how.parts(at.item, at.page)
					if at.page then
						at.page:SetAttribute("Open", first and key == list.selected)
						parts.tabs = parts.tabs or {}
						table.insert(parts.tabs, { parts.tab, all = list.all })
						with.asks[at.page] = function(open)
							if not open then
								return false
							end
							if not list.code then
								list.selected = key
							end
							tell(how.onSelect, key)
							return list.code
						end
					end
					at.was = { at.item, at.page }
					at.scope = begin(parts, key, function()
						return list.values[key] or {}
					end)
				end
			end
			if how.selected then
				for key, at in list.at do
					if at.scope and at.page:GetAttribute("Open") ~= (key == list.selected) then
						at.page:SetAttribute("Open", key == list.selected)
					end
				end
			end
			for _, at in list.at do
				if at.scope then
					at.scope.give()
				end
			end
		end
		whole.give()
	end
	local function soon()
		if not waiting then
			waiting = true
			task.defer(settle)
		end
	end

	-- One element of a list is there, and then is gone.
	function screen.hold(name, key, what, instance)
		local list = lists[name]
		local at = list.at[key] or {}
		list.at[key] = at
		at[what] = instance
		soon()
		return function()
			if at[what] == instance then
				at[what] = nil
				soon()
			end
		end
	end
	function screen.mount(instance)
		gui = instance
		style(gui, spec)
		local connection = gui.AncestryChanged:Connect(soon)
		soon()
		return function()
			connection:Disconnect()
			for _, list in lists do
				for _, at in list.at do
					if at.scope then
						at.scope.stop()
						at.scope = nil
					end
				end
				list.ready = false
			end
			if whole then
				whole.stop()
				whole = nil
			end
			gui = nil
		end
	end
	-- What code gives now. \`read\` is for what can also be a source, in Vide.
	function screen.update(given, items, read)
		read = read or function(v)
			return v
		end
		props = given
		for _, name in spec.given do
			values[name] = read(given[name])
		end
		for name, list in lists do
			local how, keys, seen = spec.lists[name], {}, {}
			list.values = {}
			for i, item in items[name] do
				if seen[item.key] then
					warn(spec.name .. ": two " .. name .. " have the key " .. tostring(item.key))
				end
				seen[item.key] = true
				keys[i] = item.key
				local mine = {}
				for _, field in how.given do
					mine[field] = read(item[field])
				end
				list.values[item.key] = mine
			end
			if how.selected then
				values[how.selected] = read(given[how.selected])
				choose(list, how, keys)
			end
			list.keys = keys
		end
		soon()
	end
	return screen
end
return Runtime
`
