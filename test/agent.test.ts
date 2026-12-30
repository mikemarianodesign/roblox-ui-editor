import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edits, find, findAll, outline, type Said } from '../src/core/agent.ts'
import { apply, index, shown, type Doc } from '../src/core/edits.ts'
import { layoutScreen } from '../src/core/layout.ts'
import { review } from '../src/core/review.ts'
import type { Node } from '../src/core/model.ts'
import { resolved, used } from '../src/core/images.ts'
import { bleed, clearness, decode, encode, measure, shrink, trim, type Raster } from '../src/server/png.ts'

const base = (): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', name: 'Shop', id: 's', children: [
  { class: 'Frame', name: 'List', id: 'list', children: [{ class: 'UIListLayout', id: 'l', props: { SortOrder: 'LayoutOrder' } }, { class: 'Frame', name: 'A', id: 'a', props: { LayoutOrder: 1 } }, { class: 'Frame', name: 'B', id: 'b', props: { LayoutOrder: 2 } }] },
  { class: 'Frame', name: 'Other', id: 'o', children: [{ class: 'Frame', name: 'A', id: 'a2' }] }] }] })
const names = (d: Doc, id: string) => shown(index(d).get(id)!.node).map(n => n.name)

test('elements are found by id, by name and by path', () => {
  const d = base(); assert.equal(find(d, 'a').id, 'a'); assert.equal(find(d, 'List').id, 'list'); assert.equal(find(d, 'Other/A').id, 'a2'); assert.equal(find(d, 'Shop/List/A').id, 'a')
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
  const words = () => [{ text: 'Day', width: 40 }] as any, on = (y: number, h: number, before = false) => {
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
