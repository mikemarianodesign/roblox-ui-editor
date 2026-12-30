// Is a styled export in Studio what the preview says it is? Writes a place with everything a style can say, and Luau that
// compares each property there (GetStyled) with resolve(). node scripts/styles-proof.ts <folder> [width height]
import { writeFileSync } from 'node:fs'
import { componentize } from '../src/core/components.ts'
import { apply, index, type Doc, type Edit } from '../src/core/edits.ts'
import { luaString, luaValue, toLuau, toRbxlx } from '../src/core/export.ts'
import { CLASSES, DEFAULTS, ENUMS, fixed, isGui, valid, type Kind, type Node, type Value } from '../src/core/model.ts'
import { resolve } from '../src/core/resolve.ts'

/** Some other value than the default one. */
function other(kind: Kind, d: Value): Value {
  if (kind.startsWith('Enum.')) return Object.keys(ENUMS[kind.slice(5)]!).find(k => k !== d)!
  const v: Partial<Record<Kind, Value>> = { UDim: [0.25, 7], UDim2: [0.25, 60, 0.125, 40], Vector2: [0.25, 0.75], Color3: '#336699', bool: !d, int: 3, float: 0.5, string: 'Styled “é”', Content: 'rbxasset://textures/ui/GuiImagePlaceholder.png', Font: { family: 'Zekton', weight: 700, italic: true }, ColorSequence: [[0, '#ff0000'], [0.3, '#00ff00'], [1, '#0000ff']], NumberSequence: [[0, 0.2], [1, 0.8]], Rect: [1, 2, 3, 4] }
  return v[kind]!
}
const all = (c: string) => Object.fromEntries(Object.entries(CLASSES[c]!).filter(([k]) => !fixed(c, k) && k !== 'Visible' && k !== 'CanvasPosition' && !(c === 'CanvasGroup' && k === 'ClipsDescendants')).map(([k, kind]) => { const v = other(kind, DEFAULTS[c]![k]!); if (!valid(kind, v)) throw new Error(`${c}.${k}`); return [k, v] }))
export function proof(): Doc {
  const gui = Object.keys(CLASSES).filter(c => 'Size' in CLASSES[c]!), mods = Object.keys(CLASSES).filter(c => /^UI/.test(c) && !/Layout$|FlexItem$/.test(c))
  let d: Doc = { version: 1, screens: [{ class: 'ScreenGui', name: 'Proof', id: 's', props: { ScreenInsets: 'None', ZIndexBehavior: 'Sibling' }, children: [] }] }
  const run = (...e: Edit[]) => { d = apply(d, e) }
  run({ op: 'token', name: 'Primary', to: { kind: 'Color3', value: '#335fff' } }, { op: 'token', name: 'Big', to: { kind: 'number', value: 31 } }, { op: 'token', name: 'Gap', to: { kind: 'UDim', value: [0, 9] } }, { op: 'token', name: 'Box', to: { kind: 'UDim2', value: [0, 150, 0, 44] } }, { op: 'token', name: 'Mid', to: { kind: 'Vector2', value: [0.5, 0.5] } }, { op: 'token', name: 'Face', to: { kind: 'Font', value: { family: 'GothamSSm', weight: 700 } } }, { op: 'token', name: 'Word', to: { kind: 'string', value: 'From a token' } },
    { op: 'query', name: 'Short', to: { MaxSize: [100000, 500] } }, { op: 'query', name: 'Wide', to: { MinSize: [900, 0] } }, { op: 'query', name: 'Narrow', to: { MaxSize: [600, 100000] } })
  for (const c of gui) run({ op: 'add', parent: null, to: 'styles', node: { class: c, name: `All${c}`, id: `a${c}`, props: all(c) } }, { op: 'add', parent: 's', node: { class: c, name: `E${c}`, id: `e${c}` } }, { op: 'set', id: `e${c}`, styles: [`a${c}`] })
  for (const m of mods) if (m !== 'UITextSizeConstraint') run({ op: 'add', parent: null, to: 'styles', node: { class: 'Frame', name: `With${m}`, id: `m${m}`, children: [{ class: m, props: all(m) }] } }, { op: 'add', parent: 's', node: { class: 'Frame', name: `M${m}`, id: `n${m}`, children: [{ class: m, id: `r${m}`, props: {}, when: { '@Wide': all(m), '@Short': all(m) } }] } })
  const t = (token: string) => ({ token })
  run({ op: 'add', parent: null, to: 'styles', node: { class: 'TextButton', name: 'Main', id: 'main', props: { BackgroundColor3: t('Primary'), TextSize: t('Big'), Size: t('Box'), AnchorPoint: t('Mid'), FontFace: t('Face'), TextColor3: '#ffffff', AutoButtonColor: false, BorderSizePixel: 0 }, when: { ':Hover': { BackgroundColor3: '#ff8800' }, ':Press': { BackgroundColor3: '#008833', TextSize: 20 }, ':NonInteractable': { BackgroundColor3: '#555555', TextTransparency: 0.5 }, '@Short': { TextSize: 16 }, '@Short:NonInteractable': { TextSize: 11 } }, transition: { time: 0.3 }, children: [{ class: 'UICorner', props: { CornerRadius: t('Gap') } }, { class: 'UIStroke', props: { Color: '#ffffff', Thickness: 2 }, when: { ':Hover': { Thickness: 6 } }, children: [{ class: 'UIGradient', props: { Rotation: 45 } }] }] } },
    { op: 'add', parent: null, to: 'styles', node: { class: 'TextButton', name: 'Quiet', id: 'quiet', props: { BackgroundTransparency: 0.5, TextSize: 25 } } })
  const b = (name: string, y: number, props: Record<string, Value>, more: Partial<Node> = {}): Edit => ({ op: 'add', parent: 's', node: { class: 'TextButton', name, id: name, props: { Text: name, Position: [0.5, 0, 0, y], ...props }, styles: ['main'], ...more } })
  run(b('Plain', 40, {}), b('Own', 100, { TextSize: 14, BackgroundColor3: '#a3a2a5', BorderSizePixel: 1 }), b('Dead', 160, { Interactable: false }, { children: [{ class: 'TextLabel', name: 'Kid', id: 'kid', props: { Text: '$100', TextSize: 12 }, when: { ':NonInteractable': { TextSize: 9, Text: '$50' }, '@Short': { Text: '$25' }, ':Hover': { TextSize: 30 } } }] }), b('Two', 220, {}, { styles: ['quiet', 'main'] }),
    b('Comp', 280, {}, { children: [{ class: 'ImageLabel', name: 'Icon', id: 'icon', props: { Size: [0, 20, 0, 20], ImageColor3: t('Primary') }, when: { ':Hover': { ImageColor3: '#ff0000' } } }] }))
  d = apply(d, componentize(d, 'Comp', 'Button', 'comp')); run({ op: 'add', parent: 's', node: { class: 'TextButton', name: 'Second', id: 'second', component: 'comp', props: { Text: 'Second', Position: [0.5, 0, 0, 340] } } }, { op: 'set', id: 'second/icon', props: { ImageColor3: '#00ff00' } }, { op: 'set', id: 'second/icon', when: '@Short', props: { Size: [0, 12, 0, 12] } })
  run({ op: 'add', parent: 's', node: { class: 'UIScale', id: 'scale', when: { '@Narrow': { Scale: 0.5 } } } })
  return d
}
/** Luau that lists every property that is not what resolve() says, or "same". */
export function compare(d: Doc, w: number, h: number): string {
  const rows: string[] = []
  const walk = (n: Node, path: string) => { for (const [k, kind] of Object.entries(CLASSES[n.class]!)) if (n.class !== 'ScreenGui') rows.push(`{${path},${luaString(n.class)},${luaString(k)},${luaValue(kind, n.props?.[k] ?? DEFAULTS[n.class]![k]!)}}`); for (const c of n.children ?? []) if (!c.styled) walk(c, `${path}.."/"..${luaString(c.name ?? c.class)}`) }
  for (const s of resolve(d, { w, h, insets: { left: 0, top: 0, right: 0, bottom: 0 } })) for (const c of s.children ?? []) walk(c, luaString(c.name ?? c.class))
  return rows.join(',\n')
}
if (import.meta.main) {
  const dir = process.argv[2] ?? '.', d = proof(), esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const mod = (name: string, src: string) => `<Item class="ModuleScript" referent="M${name}"><Properties><string name="Name">${name}</string><ProtectedString name="Source">${esc(src)}</ProtectedString></Properties></Item>`
  // One table for each set of queries that can hold together, by a size that has them.
  const rows = ([['None', 800, 700], ['Short', 800, 400], ['Wide', 1000, 700], ['ShortWide', 1000, 400], ['Narrow', 500, 700], ['NarrowShort', 500, 400]] as const).map(([n, w, h]) => mod(n, `return {\n${compare(d, w, h)}\n}`)).join('')
  // require(game.ReplicatedStorage.Check)(gui, "Short") lists what is not as resolve() has it.
  const check = `local function same(a,b)
	if typeof(a)=="number" then return math.abs(a-b)<1e-3 end
	if typeof(a)=="Color3" then return math.abs(a.R-b.R)+math.abs(a.G-b.G)+math.abs(a.B-b.B)<0.01 end
	if typeof(a)=="Font" then return a.Family==b.Family and a.Weight==b.Weight and a.Style==b.Style end
	return a==b or tostring(a)==tostring(b)
end
return function(gui,set)
	local out,n={},0
	for _,r in require(script.Parent[set]) do
		local at=gui for p in string.gmatch(r[1],"[^/]+") do at=at and at:FindFirstChild(p) end
		n+=1
		if not at then table.insert(out,"no "..r[1]) continue end
		local ok,v=pcall(at.GetStyled,at,r[3]) if not ok or v==nil then v=at[r[3]] end
		if not same(r[4],v) then table.insert(out,r[1].."."..r[3].." is "..tostring(v).." and should be "..tostring(r[4])) end
	end
	return n,out
end`
  writeFileSync(`${dir}/proof.rbxlx`, toRbxlx(d).replace('</roblox>', `<Item class="ReplicatedStorage" referent="RS"><Properties><string name="Name">ReplicatedStorage</string></Properties>${rows}${mod('Check', check)}${mod('Luau', toLuau(d))}</Item></roblox>`)); console.log(index(d).size, 'nodes')
}
