// Out to Roblox: .rbxmx / .rbxlx for a file, Luau for a cloud task or a script.

import type { Doc } from './edits.ts'
import { START } from './script.ts'
import { base64, compile, conditions, kinds, packed, packedTransition, type Piece } from './sheet.ts'
import { CLASSES, ENUMS, fontUrl, type ColorSeq, type FontFace, type Kind, type Node, type NumberSeq, type Value } from './model.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const rgb = (hex: string): [number, number, number] => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${hex} is not a color like #1a2b3c`)
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
}

/** Roblox keeps offsets as whole pixels. It reads 2.5 in a file as 0, and Luau cuts it to 2, so they are rounded here. */
export const offset = (v: number | undefined) => Math.round(v!)

/** Studio has two kinds of these: ids as text, and Content, which can also be something made while the game runs. */
const isContent = (name: string) => name.endsWith('Content')
function xml(name: string, kind: Kind, v: Value): string {
  const tag = (t: string, body: string) => `<${t} name="${name}">${body}</${t}>`
  const a = v as number[]
  if (kind.startsWith('Enum.')) return tag('token', String(ENUMS[kind.slice(5)]![v as string]))
  switch (kind) {
    case 'UDim': return tag('UDim', `<S>${a[0]}</S><O>${offset(a[1])}</O>`)
    case 'UDim2': return tag('UDim2', `<XS>${a[0]}</XS><XO>${offset(a[1])}</XO><YS>${a[2]}</YS><YO>${offset(a[3])}</YO>`)
    case 'Vector2': return tag('Vector2', `<X>${a[0]}</X><Y>${a[1]}</Y>`)
    case 'Rect': return tag('Rect2D', `<min><X>${a[0]}</X><Y>${a[1]}</Y></min><max><X>${a[2]}</X><Y>${a[3]}</Y></max>`)
    case 'Color3': { const [r, g, b] = rgb(v as string); return tag('Color3', `<R>${r}</R><G>${g}</G><B>${b}</B>`) }
    case 'Font': { const f = v as FontFace; return tag('Font', `<Family><url>${esc(fontUrl(f.family))}</url></Family><Weight>${f.weight ?? 400}</Weight><Style>${f.italic ? 'Italic' : 'Normal'}</Style>`) }
    case 'Content': return isContent(name) ? tag('Content', `<uri>${esc(v as string)}</uri>`) : tag('Content', `<url>${esc(v as string)}</url>`)
    case 'ColorSequence': return tag(kind, (v as ColorSeq).map(([t, c]) => `${t} ${rgb(c).join(' ')} 0 `).join(''))
    case 'NumberSequence': return tag(kind, (v as NumberSeq).map(([t, x]) => `${t} ${x} 0 `).join(''))
    case 'NumberRange': return tag(kind, `${a[0]} ${a[1]} `)
    default: return tag(kind, esc(String(v)))
  }
}

/** Studio reads these from a file as their own packed bytes. */
function special(n: Piece, refs: Map<Piece, string>): string {
  const bin = (name: string, data: string) => `<BinaryString name="${name}">${data}</BinaryString>`
  return [
    n.tags.length ? bin('Tags', base64(n.tags.join('\0'))) : '',
    n.tokens?.length ? bin('AttributesSerialize', packed(n.tokens.map(t => [t.name, t.kind, t.value]))) : '',
    n.rule ? `<string name="Selector">${esc(n.rule.selector)}</string><int name="Priority">${n.rule.priority}</int>${bin('PropertiesSerialize', packed(kinds(n.rule)))}${n.rule.transition ? bin('PropertyTransitionsSerialize', packedTransition(n.rule.transition)) : ''}` : '',
    n.query ? bin('ConditionsSerialize', packed(conditions(n.query))) : '',
    n.source !== undefined ? `<ProtectedString name="Source">${esc(n.source + START)}</ProtectedString>` : '',
    n.sheet ? `<Ref name="StyleSheet">${refs.get(n.sheet)}</Ref>` : '',
  ].join('')
}
function item(n: Piece, id: { n: number }, refs: Map<Piece, string>): string {
  const kinds = CLASSES[n.class]!, me = `R${id.n++}`; refs.set(n, me)
  const props = Object.entries(n.props).map(([k, v]) => xml(k, kinds[k]!, v)).join('')
  return `<Item class="${n.class}" referent="${me}"><Properties><string name="Name">${esc(n.name)}</string>${props}${special(n, refs)}</Properties>${n.children.map(c => item(c, id, refs)).join('')}</Item>`
}
const file = (v: Doc | Node[]): Doc => Array.isArray(v) ? { version: 1, screens: v } : v
const items = (v: Doc | Node[], from: number) => { const id = { n: from }, refs = new Map<Piece, string>(); return compile(file(v)).map(r => item(r, id, refs)).join('') }

export const toRbxmx = (v: Doc | Node[]) => `<roblox version="4">${items(v, 0)}</roblox>`
/** A whole place holding only these screens, to open in Studio. */
export const toRbxlx = (v: Doc | Node[]) => `<roblox version="4"><Item class="StarterGui" referent="R0"><Properties><string name="Name">StarterGui</string></Properties>${items(v, 1)}</Item></roblox>`

export const luaString = (s: string) => `"${[...new TextEncoder().encode(s)].map(b => b === 34 || b === 92 || b < 32 || b > 126 ? `\\${String(b).padStart(3, '0')}` : String.fromCharCode(b)).join('')}"`
export function luaValue(kind: Kind, v: Value): string {
  const a = v as number[], c3 = (c: string) => `Color3.fromRGB(${rgb(c).map(x => Math.round(x * 255)).join(',')})`
  if (kind.startsWith('Enum.')) return `${kind}.${v}`
  switch (kind) {
    case 'UDim': return `UDim.new(${a[0]},${offset(a[1])})`
    case 'UDim2': return `UDim2.new(${a[0]},${offset(a[1])},${a[2]},${offset(a[3])})`
    case 'Vector2': return `Vector2.new(${a})`
    case 'Rect': return `Rect.new(${a})`
    case 'Color3': return c3(v as string)
    case 'Font': { const f = v as FontFace; return `Font.new(${luaString(fontUrl(f.family))},Enum.FontWeight:FromValue(${f.weight ?? 400}),Enum.FontStyle.${f.italic ? 'Italic' : 'Normal'})` }
    case 'ColorSequence': return `ColorSequence.new({${(v as ColorSeq).map(([t, c]) => `ColorSequenceKeypoint.new(${t},${c3(c)})`)}})`
    case 'NumberSequence': return `NumberSequence.new({${(v as NumberSeq).map(([t, x]) => `NumberSequenceKeypoint.new(${t},${x})`)}})`
    case 'NumberRange': return `NumberRange.new(${a})`
    case 'string': case 'Content': return luaString(v as string)
    default: return String(v)
  }
}

/**
 * Luau that returns the first screen. Recursive, so a big one does not run out of local registers. Only Studio and Roblox's
 * cloud may give a script its code, so without `scripts` the interactions start with the screen that is returned.
 */
export function toLuau(v: Doc | Node, scripts = false): string {
  const root = compile('version' in v ? v : file([v]))[0]!, code = scripts ? undefined : root.children.find(c => c.source !== undefined)?.source, styled = root.children.some(c => c.class === 'StyleSheet'), table = (e: [string, string][]) => `{${e.map(([k, v]) => `${k}=${v}`)}}`
  const val = (kind: string, v: Value) => kind === 'token' ? luaString(`$${(v as { token: string }).token}`) : luaValue(kind === 'number' ? 'float' : kind as Kind, v)
  const one = (n: Piece): string => {
    if (n.rule) { const t = n.rule.transition; return `Rule(${luaString(n.rule.selector)},${n.rule.priority},${table(kinds(n.rule).map(([k, kind, v]) => [k, val(kind, v)]))}${t ? `,{${Object.entries(t).map(([k, x]) => `[${luaString(k)}]=TweenInfo.new(${x.time},Enum.EasingStyle.${x.style ?? 'Quad'},Enum.EasingDirection.${x.direction ?? 'Out'}${x.delay ? `,0,false,${x.delay}` : ''})`)}}` : ''})` }
    if (n.source !== undefined) return `Script(${luaString(n.name)},${luaString(n.source + START)})`
    if (n.query) return `Query(${luaString(n.name)},${table(conditions(n.query).map(([k, kind, v]) => [k, val(kind, v)]))})`
    if (n.tokens) return `Sheet(${table(n.tokens.map(t => [t.name, val(t.kind, t.value)]))},{${n.children.map(one)}})`
    return `N(${luaString(n.class)},${luaString(n.name)},${table(Object.entries(n.props).map(([k, v]) => [k, isContent(k) ? `Content.fromUri(${luaString(v as string)})` : luaValue(CLASSES[n.class]![k]!, v)]))},{${n.children.map(one)}}${n.tags.length ? `,{${n.tags.map(luaString)}}` : ''})`
  }
  const make = (tags: boolean) => `local function N(class,name,props,children${tags ? ',tags' : ''})\n\tlocal i=Instance.new(class)\n\ti.Name=name\n\tfor k,v in props do i[k]=v end\n${tags ? '\tfor _,t in tags or {} do i:AddTag(t) end\n' : ''}\tfor _,c in children do c.Parent=i end\n\treturn i\nend\n`
  if (code !== undefined) root.children = root.children.filter(c => c.source === undefined)
  const script = root.children.some(c => c.source !== undefined) ? 'local function Script(name,source)\n\tlocal s=Instance.new("LocalScript")\n\ts.Name=name\n\ts.Source=source\n\treturn s\nend\n' : '', end = code === undefined ? 'return root\n' : `do\n${code}task.defer(run,root)\nend\nreturn root\n`
  if (!styled) return code === undefined ? `${make(false)}${script}return ${one(root)}\n` : `${make(false)}local root=${one(root)}\n${end}`
  root.children = root.children.filter(c => c.class !== 'StyleLink')
  return `${make(true)}${script}local function Rule(selector,priority,props,transitions)\n\tlocal r=Instance.new("StyleRule")\n\tr.Name=selector\n\tr.Selector=selector\n\tr.Priority=priority\n\tr:SetProperties(props)\n\tif transitions then r:SetPropertyTransitions(transitions) end\n\treturn r\nend
local function Query(name,conditions)\n\tlocal q=Instance.new("StyleQuery")\n\tq.Name=name\n\tfor k,v in conditions do q:SetCondition(k,v) end\n\treturn q\nend
local function Sheet(tokens,rules)\n\tlocal s=Instance.new("StyleSheet")\n\ts.Name="Styles"\n\tfor k,v in tokens do s:SetAttribute(k,v) end\n\tfor _,r in rules do r.Parent=s end\n\treturn s\nend
local root=${one(root)}\nlocal link=Instance.new("StyleLink")\nlink.StyleSheet=root.Styles\nlink.Parent=root\n${end}`
}
