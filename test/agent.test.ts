import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edits, find, findAll, hidden, outline, revealed, shadowed, type Said } from '../src/core/agent.ts'
import { apply, index, shown, type Doc } from '../src/core/edits.ts'
import { layoutScreen } from '../src/core/layout.ts'
import { grouped, review, scrolls } from '../src/core/review.ts'
import { GUIDE, instructions } from '../src/server/instructions.ts'
import type { Node } from '../src/core/model.ts'
import { compile } from '../src/core/sheet.ts'
import { resolved, used } from '../src/core/images.ts'
import { bleed, clearness, decode, encode, measure, shrink, trim, type Raster } from '../src/server/png.ts'

const base = (): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', name: 'Shop', id: 's', children: [
  { class: 'Frame', name: 'List', id: 'list', children: [{ class: 'UIListLayout', id: 'l', props: { SortOrder: 'LayoutOrder' } }, { class: 'Frame', name: 'A', id: 'a', props: { LayoutOrder: 1 } }, { class: 'Frame', name: 'B', id: 'b', props: { LayoutOrder: 2 } }] },
  { class: 'Frame', name: 'Other', id: 'o', children: [{ class: 'Frame', name: 'A', id: 'a2' }] }] }] })
const names = (d: Doc, id: string) => shown(index(d).get(id)!.node).map(n => n.name)

test('elements are found by id, by name and by path', () => {
  const d = base(); assert.equal(find(d, 'a').id, 'a'); assert.equal(find(d, 'List').id, 'list'); assert.equal(find(d, 'Other/A').id, 'a2'); assert.equal(find(d, 'Shop/List/A').id, 'a')
  assert.equal(find(d, 'Shop/B').id, 'b', 'a level left out'); assert.equal(find(d, 's/B').id, 'b'); assert.throws(() => find(d, 'Shop/A'), /2 elements.*a \(Shop\/List\/A\)/); assert.throws(() => find(d, 'Nope/A'), /There is Shop\/List\/A/)
  assert.throws(() => find(d, 'A'), /2 elements are called A/); assert.throws(() => find(d, 'Nope'), /no element Nope/)
})
test('an agent\'s edits come out as plain edits, in order, with a sane start', () => {
  const d = base(), r = edits(d, [
    { op: 'add', in: 'List', before: 'b', node: { class: 'TextButton', name: 'New', id: 'new', props: { Text: 'Hi', TextXAlignment: 'Enum.TextXAlignment.Left' } } },
    { op: 'add', in: 'new', node: { class: 'UICorner', props: { CornerRadius: [0, 8] } } },
    { op: 'duplicate', id: 'new', name: 'Twin' }, { op: 'move', id: 'a', before: undefined, in: 'List' }, { op: 'set', id: 'List/New', props: { Text: 'Yo' } }, { op: 'delete', id: 'b' }])
  assert.deepEqual(apply(d, r.edits), r.doc); assert.deepEqual(names(r.doc, 'list'), ['New', 'Twin', 'A'])
  const n = find(r.doc, 'new'); assert.equal(n.props!.BorderSizePixel, 0); assert.equal(n.props!.TextXAlignment, 'Left'); assert.equal(n.props!.Text, 'Yo'); assert.equal((n.props!.FontFace as any).family, 'BuilderSans'); assert.equal(find(r.doc, 'Twin').children![0]!.class, 'UICorner')
  assert.throws(() => edits(d, [{ op: 'set', id: 'a', props: { Size: [1, 2] } }]), /Edit 1 \(set\).*UDim2.*Nothing was changed/)
  assert.match(outline(r.doc.screens), /TextButton New #new \{/)
})
test('one set can change many, and a wrong property says what there is', () => {
  const d = base(), r = edits(d, [{ op: 'set', id: 'List/*', props: { Visible: false } }, { op: 'set', id: ['a2', 'o'], props: { ZIndex: 3 } }].slice(1) as any)
  assert.equal(find(r.doc, 'a2').props!.ZIndex, 3); assert.equal(find(r.doc, 'o').props!.ZIndex, 3)
  assert.deepEqual(findAll(d, 'L*/A').map(n => n.id), ['a']); assert.deepEqual(findAll(d, '*/A').map(n => n.id), ['a', 'a2']); assert.throws(() => findAll(d, 'Z*'), /Nothing matches/)
  assert.throws(() => edits(d, [{ op: 'set', id: 'a', props: { TextStrokeColor3: '#ffffff' } }]), /add a UIStroke/); assert.throws(() => edits(d, [{ op: 'set', id: 'a', props: { Text: 'x' } }]), /belongs to TextLabel.*It has .*BackgroundColor3/)
})
test('the check sees text and images that run into each other', () => {
  const words = () => 40, on = (y: number, h: number, before = false) => {
    const t: Node = { class: 'TextLabel', name: 'T', id: 't', props: { Text: 'Day', Size: [0, 100, 0, 20], Position: [0, 200, 0, 200] } }, i: Node = { class: 'ImageLabel', name: 'I', id: 'i', props: { Image: 'x', ScaleType: 'Fit', Size: [0, 100, 0, h], Position: [0, 200, 0, y] } }
    const v = { w: 900, h: 500, insets: { left: 0, right: 0, top: 0, bottom: 0 } } as any
    return review([layoutScreen({ class: 'ScreenGui', id: 's', props: { ZIndexBehavior: 'Sibling' }, children: before ? [i, t] : [t, i] }, v.w, v.h, v.insets, words)], { kind: 'Computer', ...v }, () => ({ w: 100, h: 100 })).join('|')
  }
  assert.match(on(210, 100), /I #i: it covers the text of T/); assert.match(on(210, 100, true), /half over the image I/); assert.equal(on(160, 100, true), '', 'a count on an icon'); assert.equal(on(230, 100), '')
})
test('a tree added at once is numbered for its layout', () => {
  const r = edits(base(), [{ op: 'add', in: 'Shop', node: { class: 'Frame', name: 'G', children: [{ class: 'ImageLabel', name: 'One' }, { class: 'ImageLabel', name: 'Two' }, { class: 'UIGridLayout' }] } }])
  assert.deepEqual(find(r.doc, 'G').children!.filter(c => c.name).map(c => c.props!.LayoutOrder), [1, 2])
})
test('pictures become Roblox ids on the way out, and those without one are named', () => {
  const roots: Node[] = [{ class: 'ScreenGui', children: [{ class: 'ImageLabel', props: { Image: 'local://aaaaaaaaaaaa', ImageTransparency: 0 } }, { class: 'ImageLabel', props: { Image: 'local://bbbbbbbbbbbb' } }, { class: 'ImageLabel', props: { Image: 'rbxassetid://9' } }] }]
  const d: Doc = { version: 1, screens: roots }
  assert.deepEqual(used(d), ['aaaaaaaaaaaa', 'bbbbbbbbbbbb'])
  const r = resolved(d, id => id[0] === 'a' ? '5' : undefined), im = r.doc.screens[0]!.children!.map(c => c.props!.Image)
  assert.deepEqual(im, ['rbxassetid://5', undefined, 'rbxassetid://9']); assert.deepEqual(r.without, ['bbbbbbbbbbbb']); assert.equal(roots[0]!.children![0]!.props!.Image, 'local://aaaaaaaaaaaa')
})
test('png: round trip, trim, shrink and edges', () => {
  const w = 40, h = 30, px = new Uint8Array(w * h * 4); for (let y = 10; y < 20; y++) for (let x = 5; x < 25; x++) px.set([200, x * 5, 40, 255], (y * w + x) * 4)
  const r: Raster = { w, h, px }, file = encode(r); assert.deepEqual(measure(file), { ext: 'png', w, h }); assert.deepEqual(decode(file), r); assert.ok(clearness(r) > 0.8)
  const t = trim(r, 0); assert.deepEqual([t.w, t.h], [20, 10])
  const s = shrink(r, 20); assert.deepEqual([s.w, s.h], [20, 15]); assert.equal(s.px[(5 * 20 + 6) * 4], 200, 'clear pixels do not darken the edge')
  const b = bleed(r), beside = (15 * w + 4) * 4; assert.equal(b.px[beside], 200); assert.equal(b.px[beside + 3], 0); assert.ok(b.px[0]! > 150, 'far away it has the mean color')
  assert.throws(() => measure(Buffer.from('GIF89a, not one of these')), /Only PNG and JPEG/)
})

test('an agent shares and varies: a component, a style, a state and a query', () => {
  let doc: Doc = { version: 1, screens: [{ class: 'ScreenGui', id: 's', name: 'Shop', props: {}, children: [{ class: 'Frame', id: 'c', name: 'Card', props: {}, children: [{ class: 'TextButton', id: 'b', name: 'Buy', props: { Text: '$5' } }] }] }] }
  const run = (...said: Said[]) => { doc = apply(doc, edits(doc, said).edits) }
  run({ op: 'query', name: 'Short', MaxSize: [0, 500] }, { op: 'token', name: 'Main', kind: 'Color3', value: '#335fff' }, { op: 'add', to: 'styles', node: { class: 'TextButton', name: 'Primary', props: { BackgroundColor3: { token: 'Main' } }, when: { ':Hover': { TextSize: 20 } } } }, { op: 'set', id: 'Buy', styles: ['Primary'] })
  assert.deepEqual(doc.queries, [{ name: 'Short', MaxSize: [100000, 500] }]); assert.equal(doc.styles![0]!.props!.AutoButtonColor, false, 'Roblox would darken it too')
  run({ op: 'component', id: 'Card', name: 'Card' }, { op: 'add', in: 'Shop', node: { component: 'Card', name: 'Two' } as any }, { op: 'set', id: 'Two/Buy', props: { Text: '$9' } }, { op: 'set', id: 'Two', when: '@Short', props: { Visible: false } })
  const two = doc.screens[0]!.children!.find(n => n.name === 'Two')!
  assert.deepEqual(Object.values(two.over!), [{ props: { Text: '$9' } }]); assert.deepEqual(two.when, { '@Short': { Visible: false } })
  assert.throws(() => run({ op: 'delete', id: 'Two/Buy' }), /part of an instance/)
  assert.throws(() => run({ op: 'set', id: 'Two', styles: ['Nope'] }), /no style Nope/)
  run({ op: 'detach', id: 'Two' }); assert.equal(doc.screens[0]!.children!.find(n => n.name === 'Two')!.children![0]!.props!.Text, '$9')
})

test('the instructions are short enough to arrive whole, and lead to the guide', () => {
  assert.ok(instructions.length < 2000, `${instructions.length} characters`); assert.match(instructions, /FIRST call guide/)
  const all = Object.values(GUIDE).join(' '); for (const x of ['"token"', ':Hover', '"component"', '"copy"', 'UIShadow', 'show']) assert.ok(all.includes(x), x)
})
test('the guide\'s pressed button works as written, also as a component', () => {
  const said = /give an element in it, Face, .*?: (\{"op".*?\}\]\}\]\}\})\. /.exec(GUIDE.sharing)![1]!
  const d = edits({ version: 1, screens: [{ class: 'ScreenGui', name: 'Screen', id: 's', children: [{ class: 'Frame', name: 'Window', id: 'w' }] }] }, [JSON.parse(said) as Said,
    { op: 'component', id: 'Buy', name: 'BuyButton' }, { op: 'add', in: 'Window', node: { component: 'BuyButton', name: 'Sell', parts: { Face: { Text: 'Sell' } } } as unknown as Node }]).doc
  const c = d.components![0]!, face = c.children!.find(n => n.name === 'Face')!
  assert.ok(!c.children!.some(n => n.class === 'UIScale')); assert.equal(face.children!.find(n => n.class === 'UIScale')!.when![':Press']!.Scale, 0.94)
  assert.equal(find(d, 'Sell/Face').props!.Text, 'Sell'); assert.equal(find(d, 'Buy/Face').props!.Text, 'Buy')
})
test('a copy from another file brings what it uses', () => {
  const from: Doc = { version: 1, tokens: [{ name: 'Main', kind: 'Color3', value: '#ff0000' }, { name: 'Unused', kind: 'number', value: 1 }], queries: [{ name: 'Short', MaxSize: [100000, 500] }], styles: [{ class: 'TextButton', id: 'st', name: 'Primary', props: { BackgroundColor3: { token: 'Main' } } }],
    components: [{ class: 'Frame', id: 'card', name: 'Card', children: [{ class: 'TextButton', id: 'cb', name: 'Buy', styles: ['st'] }] }],
    screens: [{ class: 'ScreenGui', id: 's', name: 'Shop', children: [{ class: 'Frame', id: 'w', name: 'Window', when: { '@Short': { Visible: false } }, children: [{ class: 'Frame', id: 'one', name: 'One', component: 'card', over: { cb: { props: { Text: 'Hi' } } } }] }] }] }
  const read = (f: string) => { if (f !== 'Old') throw new Error(`There is no file called ${f}`); return from }
  const r = edits(base(), [{ op: 'token', name: 'Main', kind: 'Color3', value: '#00ff00' }, { op: 'copy', from: 'Old', id: 'Window', in: 'List', before: 'b' }], read)
  assert.deepEqual(names(r.doc, 'list'), ['A', 'Window', 'B']); assert.equal(find(r.doc, 'List/Window/One/Buy').props!.Text, 'Hi'); assert.notEqual(find(r.doc, 'Window').id, 'w')
  assert.deepEqual(r.doc.tokens, [{ name: 'Main', kind: 'Color3', value: '#00ff00' }]); assert.match(r.notes.join(), /already had Main/); assert.equal(r.doc.styles!.length, 1); assert.equal(r.doc.queries!.length, 1)
  const again = edits(r.doc, [{ op: 'copy', from: 'Old', id: 'Shop' }, { op: 'theme', from: 'Old', replace: true }], read).doc
  assert.equal(again.screens.length, 2); assert.equal(again.components!.length, 1); assert.deepEqual(again.tokens!.map(t => t.value), ['#ff0000', 1])
  assert.equal(edits(base(), [{ op: 'copy', from: 'Old', id: 'Card' }], read).doc.components!.length, 1)
  assert.throws(() => edits(base(), [{ op: 'copy', from: 'New', id: 'x' }], read), /no file called New/); assert.throws(() => edits(base(), [{ op: 'copy', from: 'Old', id: 'One/Buy', in: 'List' }], read), /part of an instance there/)
})
test('hidden things can be looked at without opening them in the file', () => {
  const d: Doc = { version: 1, queries: [{ name: 'Short', MaxSize: [100000, 500] }], screens: [{ class: 'ScreenGui', id: 's', name: 'Shop', props: { Enabled: false }, children: [{ class: 'Frame', id: 'p', name: 'Popup', props: { Visible: false }, when: { '@Short': { Visible: false } }, children: [{ class: 'Frame', id: 'x', name: 'Inner' }] }, { class: 'Frame', id: 'e', name: 'Eggs' }] }, { class: 'ScreenGui', id: 't', name: 'Hud' }] }, was = structuredClone(d)
  assert.deepEqual(hidden(d), ['Shop']); const r = revealed(d, ['Inner'], ['Eggs'], 'x')
  assert.deepEqual(d, was, 'the file is as it was'); assert.deepEqual(r.screens.map(s => s.name), ['Shop']); assert.equal(r.screens[0]!.props!.Enabled, true); assert.equal(find(r, 'p').props!.Visible, true); assert.equal(find(r, 'p').when!['@Short']!.Visible, true); assert.equal(find(r, 'e').props!.Visible, false)
})
test('an element can change its class, a path can start at an id, and a token has a hint', () => {
  const r = edits(base(), [{ op: 'set', id: 'list', props: { BackgroundColor3: '#112233' } }, { op: 'convert', id: 'list', to: 'ScrollingFrame' }, { op: 'convert', id: 'o/A', to: 'TextLabel' }]), l = find(r.doc, 'list')
  assert.equal(l.class, 'ScrollingFrame'); assert.equal(l.children!.length, 3); assert.equal(l.props!.BackgroundColor3, '#112233'); assert.equal(find(r.doc, 'a2').class, 'TextLabel'); assert.equal(r.doc.screens[0]!.children![0]!.id, 'list', 'where it was')
  assert.throws(() => edits(base(), [{ op: 'set', id: 'a', props: { BackgroundColor3: '$Main' } }]), /\{"token":"Name"\}/); assert.throws(() => edits(base(), [{ op: 'convert', id: 'l', to: 'Frame' }]), /not an element/)
})
test('the check knows a popup covers what is behind it, and finds text too small for the screen', () => {
  const words = () => 60, label = (id: string, props = {}): Node => ({ class: 'TextLabel', name: id, id, props: { Text: 'Day', TextSize: 16, FontFace: { family: 'BuilderSans' }, BackgroundTransparency: 1, Size: [0, 100, 0, 30], Position: [0, 300, 0, 200], ...props } })
  const see = (children: Node[], kind: 'Computer' | 'Phone' = 'Phone', h = 500) => { const v = { w: 900, h, insets: { left: 0, right: 0, top: 0, bottom: 0 } } as any; return review([layoutScreen({ class: 'ScreenGui', id: 's', props: { ZIndexBehavior: 'Sibling' }, children }, v.w, v.h, v.insets, words)], { kind, ...v }, () => ({ w: 100, h: 100 })) }
  const panel = (props = {}): Node => ({ class: 'Frame', name: 'P', id: 'p', props: { Size: [0, 400, 0, 200], Position: [0, 200, 0, 100], ...props } }), dim: Node = { class: 'TextButton', name: 'Dim', id: 'dim', props: { Text: '', AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [1, 400, 1, 400], BackgroundTransparency: 0.5 } }
  assert.match(see([label('a'), label('b')]).join(), /runs over the text of a/); assert.deepEqual(see([label('a'), panel(), label('b')]), []); assert.deepEqual(see([label('a'), dim, label('b')]), [], 'a backdrop is meant to be larger than the screen')
  assert.match(see([label('a'), panel({ BackgroundTransparency: 0.6 }), label('b')]).join(), /runs over/, 'seen through it')
  assert.deepEqual(see([label('a', { TextSize: 13 })]), []); assert.match(see([label('a', { TextSize: 13 })], 'Computer', 1080).join(), /13 px, small to read here; 15/)
  assert.deepEqual(grouped(['A #a: it has no image', 'B #b: it has no image', 'C #c: x']), ['2 elements (A #a, B #b): it has no image', 'C #c: x'])
})

test('an instance says what is different as it is added, a token takes over a color, and null leaves it to the style', () => {
  const d = edits(base(), [{ op: 'token', name: 'Edge', kind: 'Color3', value: '#aabbcc' }, { op: 'add', to: 'styles', node: { class: 'TextLabel', name: 'Big', props: { TextSize: 40 } } },
    { op: 'add', to: 'components', node: { class: 'Frame', name: 'Row', props: { BackgroundColor3: '#AABBCC' }, children: [{ class: 'Frame', name: 'Slider', children: [{ class: 'TextLabel', name: 'Value', styles: ['Big'], props: { Text: '1', TextSize: null as any, FontFace: null as any } }] }] } },
    { op: 'add', in: 'List', node: { component: 'Row', name: 'Sound', class: undefined as any, parts: { Value: { Text: '90%', TextColor3: '#aabbcc' } } } }, { op: 'token', name: 'Edge', link: true }]).doc
  const v = find(d, 'Sound/Value'), row = d.components![0]!; assert.equal(v.props!.Text, '90%'); assert.deepEqual(v.props!.TextColor3, { token: 'Edge' }); assert.deepEqual(row.props!.BackgroundColor3, { token: 'Edge' })
  assert.ok(!('TextSize' in row.children![0]!.children![0]!.props!)); assert.ok(!('FontFace' in row.children![0]!.children![0]!.props!)); assert.throws(() => edits(d, [{ op: 'add', in: 'List', node: { component: 'Row', class: undefined as any, parts: { Nope: { Text: 'x' } } } }]), /no element/)
})
test('a * leaves out what cannot have the property, and a list says there is more', () => {
  const r = edits(base(), [{ op: 'set', id: 'List/*', props: { Visible: false } }]).doc; assert.equal(find(r, 'a').props!.Visible, false); assert.equal(find(r, 'l').props!.Visible, undefined)
  const v = { w: 900, h: 500, insets: { left: 0, right: 0, top: 0, bottom: 0 } } as any, b = layoutScreen({ class: 'ScreenGui', id: 's', children: [{ class: 'ScrollingFrame', id: 'q', name: 'Rows', props: { Size: [0, 200, 0, 100], CanvasSize: [0, 0, 0, 160] } }] }, v.w, v.h, v.insets, () => 9)
  assert.deepEqual(scrolls([b]), ['Rows #q: 60 px below'])
})
test('names scripts cannot reach, tags by what has them, and what shows on one device only', () => {
  const d = edits({ version: 1, screens: [] }, [{ op: 'query', name: 'Pad', PreferredInput: 'Gamepad' }, { op: 'add', node: { class: 'ScreenGui', name: 'S', children: [
    { class: 'TextButton', name: 'Buy', children: [{ class: 'TextLabel', name: 'Text' }, { class: 'TextLabel', name: 'Price' }] }, ...['Day1', 'Day2', 'Note'].map(name => ({ class: 'Frame', name, when: { '@Pad': { Rotation: 5 } } })),
    { class: 'Frame', name: 'Hint', props: { Visible: false }, when: { '@Pad': { Visible: true } } }, { class: 'Frame', name: 'Win', props: { Visible: false } }] } as never }]).doc
  assert.deepEqual([...shadowed(d).values()], ['Buy.Text']); assert.deepEqual(hidden(d), ['S/Win'])
  const tags = compile(d)[0]!.children.filter(c => /^(Day|Note)/.test(c.name)).map(c => c.tags); assert.deepEqual(tags, [['Day'], ['Day'], ['Note']])
})
