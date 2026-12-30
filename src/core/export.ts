// Out to Roblox: .rbxmx / .rbxlx for a file, Luau for a cloud task or a script.

import { CLASSES, ENUMS, fontUrl, type ColorSeq, type FontFace, type Kind, type Node, type NumberSeq, type Value } from './model.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const rgb = (hex: string): [number, number, number] => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${hex} is not a color like #1a2b3c`)
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
}

function xml(name: string, kind: Kind, v: Value): string {
  const tag = (t: string, body: string) => `<${t} name="${name}">${body}</${t}>`
  const a = v as number[]
  if (kind.startsWith('Enum.')) return tag('token', String(ENUMS[kind.slice(5)]![v as string]))
  switch (kind) {
    case 'UDim': return tag('UDim', `<S>${a[0]}</S><O>${a[1]}</O>`)
    case 'UDim2': return tag('UDim2', `<XS>${a[0]}</XS><XO>${a[1]}</XO><YS>${a[2]}</YS><YO>${a[3]}</YO>`)
    case 'Vector2': return tag('Vector2', `<X>${a[0]}</X><Y>${a[1]}</Y>`)
    case 'Rect': return tag('Rect2D', `<min><X>${a[0]}</X><Y>${a[1]}</Y></min><max><X>${a[2]}</X><Y>${a[3]}</Y></max>`)
    case 'Color3': { const [r, g, b] = rgb(v as string); return tag('Color3', `<R>${r}</R><G>${g}</G><B>${b}</B>`) }
    case 'Font': { const f = v as FontFace; return tag('Font', `<Family><url>${esc(fontUrl(f.family))}</url></Family><Weight>${f.weight ?? 400}</Weight><Style>${f.italic ? 'Italic' : 'Normal'}</Style>`) }
    case 'Content': return tag('Content', `<url>${esc(v as string)}</url>`)
    case 'ColorSequence': return tag(kind, (v as ColorSeq).map(([t, c]) => `${t} ${rgb(c).join(' ')} 0 `).join(''))
    case 'NumberSequence': return tag(kind, (v as NumberSeq).map(([t, x]) => `${t} ${x} 0 `).join(''))
    default: return tag(kind, esc(String(v)))
  }
}

function item(n: Node, id: { n: number }): string {
  const kinds = CLASSES[n.class]!
  const props = Object.entries(n.props ?? {}).map(([k, v]) => xml(k, kinds[k]!, v)).join('')
  return `<Item class="${n.class}" referent="R${id.n++}"><Properties><string name="Name">${esc(n.name ?? n.class)}</string>${props}</Properties>${(n.children ?? []).map(c => item(c, id)).join('')}</Item>`
}

export const toRbxmx = (roots: Node[]) => { const id = { n: 0 }; return `<roblox version="4">${roots.map(r => item(r, id)).join('')}</roblox>` }
/** A whole place holding only these screens, to open in Studio. */
export const toRbxlx = (roots: Node[]) => { const id = { n: 1 }; return `<roblox version="4"><Item class="StarterGui" referent="R0"><Properties><string name="Name">StarterGui</string></Properties>${roots.map(r => item(r, id)).join('')}</Item></roblox>` }

export const luaString = (s: string) => `"${[...new TextEncoder().encode(s)].map(b => b === 34 || b === 92 || b < 32 || b > 126 ? `\\${String(b).padStart(3, '0')}` : String.fromCharCode(b)).join('')}"`
export function luaValue(kind: Kind, v: Value): string {
  const a = v as number[], c3 = (c: string) => `Color3.new(${rgb(c).join(',')})`
  if (kind.startsWith('Enum.')) return `${kind}.${v}`
  switch (kind) {
    case 'UDim': return `UDim.new(${a})`
    case 'UDim2': return `UDim2.new(${a})`
    case 'Vector2': return `Vector2.new(${a})`
    case 'Rect': return `Rect.new(${a})`
    case 'Color3': return c3(v as string)
    case 'Font': { const f = v as FontFace; return `Font.new(${luaString(fontUrl(f.family))},Enum.FontWeight:FromValue(${f.weight ?? 400}),Enum.FontStyle.${f.italic ? 'Italic' : 'Normal'})` }
    case 'ColorSequence': return `ColorSequence.new({${(v as ColorSeq).map(([t, c]) => `ColorSequenceKeypoint.new(${t},${c3(c)})`)}})`
    case 'NumberSequence': return `NumberSequence.new({${(v as NumberSeq).map(([t, x]) => `NumberSequenceKeypoint.new(${t},${x})`)}})`
    case 'string': case 'Content': return luaString(v as string)
    default: return String(v)
  }
}

/** Luau that returns the tree. Recursive, so a big screen does not run out of local registers. */
export function toLuau(root: Node): string {
  const one = (n: Node): string => `N(${luaString(n.class)},${luaString(n.name ?? n.class)},{${Object.entries(n.props ?? {}).map(([k, v]) => `${k}=${luaValue(CLASSES[n.class]![k]!, v)}`)}},{${(n.children ?? []).map(one)}})`
  return `local function N(class,name,props,children)\n\tlocal i=Instance.new(class)\n\ti.Name=name\n\tfor k,v in props do i[k]=v end\n\tfor _,c in children do c.Parent=i end\n\treturn i\nend\nreturn ${one(root)}\n`
}
