import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bring, carried, componentize, detach, expand } from '../src/core/components.ts'
import { apply, index, parse, type Doc, type Edit } from '../src/core/edits.ts'
import { child, type Node } from '../src/core/model.ts'
import { resolve } from '../src/core/resolve.ts'

const none = { left: 0, top: 0, right: 0, bottom: 0 }, tall = { w: 1920, h: 1080, insets: none }, short = { w: 800, h: 360, insets: none }
const base = (): Doc => apply({ version: 1, screens: [{ class: 'ScreenGui', name: 'S', id: 's', children: [
  { class: 'TextButton', name: 'Buy', id: 'buy', props: { Text: 'Buy', Position: [0, 10, 0, 20] }, children: [{ class: 'UICorner', id: 'corner', props: { CornerRadius: [0, 4] } }, { class: 'TextLabel', name: 'Price', id: 'price', props: { TextSize: 20 } }] },
  { class: 'Frame', name: 'Box', id: 'box' }] }] }, [
  { op: 'token', name: 'Primary', to: { kind: 'Color3', value: '#335fff' } }, { op: 'query', name: 'Short', to: { MaxSize: [100000, 500] } },
  { op: 'add', parent: null, to: 'styles', node: { class: 'TextButton', name: 'Main', id: 'main', props: { BackgroundColor3: { token: 'Primary' }, TextSize: 24 }, when: { ':Hover': { BackgroundColor3: '#5577ff' }, '@Short': { TextSize: 16 } }, children: [{ class: 'UIStroke', id: 'st', props: { Thickness: 2 }, when: { ':Hover': { Thickness: 4 } } }, { class: 'UICorner', id: 'sc', props: { CornerRadius: [0, 20] } }] } },
  { op: 'set', id: 'buy', styles: ['main'] }])
const see = (d: Doc, id: string, v = tall, look?: any): Node => index({ version: 1, screens: resolve(d, v, look) }).get(id)!.node
const no = (d: Doc, e: Edit[], why: RegExp) => assert.throws(() => apply(d, e), why)

test('styles, tokens, states and queries come together in the order of the sheet', () => {
  const d = base(), b = see(d, 'buy'); assert.equal(b.props!.BackgroundColor3, '#335fff'); assert.equal(b.props!.TextSize, 24); assert.equal(b.props!.Text, 'Buy')
  assert.equal(child(b, 'UIStroke')!.props!.Thickness, 2); assert.deepEqual(child(b, 'UICorner')!.props!.CornerRadius, [0, 4], 'its own wins'); assert.equal(see(d, 'buy', short).props!.TextSize, 16)
  const h = see(d, 'buy', tall, { state: 'Hover', on: null }); assert.equal(h.props!.BackgroundColor3, '#5577ff'); assert.equal(child(h, 'UIStroke')!.props!.Thickness, 4)
  let e = apply(d, [{ op: 'set', id: 'price', when: ':Hover', props: { TextSize: 22 } }, { op: 'set', id: 'price', when: '@Short:Hover', props: { TextSize: 12 } }, { op: 'set', id: 'buy', props: { TextSize: 30 } }])
  assert.equal(see(e, 'price').props!.TextSize, 20); assert.equal(see(e, 'price', tall, { state: 'Hover', on: new Set(['buy']) }).props!.TextSize, 22); assert.equal(see(e, 'price', short, { state: 'Hover', on: null }).props!.TextSize, 12); assert.equal(see(e, 'buy', short).props!.TextSize, 30, 'its own beats a style\'s variant')
  e = apply(e, [{ op: 'set', id: 'price', when: ':Hover', props: { TextSize: null } }, { op: 'set', id: 'price', when: '@Short:Hover', props: { TextSize: null } }]); assert.equal(index(e).get('price')!.node.when, undefined)
  e = apply(e, [{ op: 'set', id: 'buy', props: { Interactable: false } }, { op: 'set', id: 'price', when: ':NonInteractable', props: { TextTransparency: 0.5 } }]); assert.equal(see(e, 'price').props!.TextTransparency, 0.5)
})
test('names have to lead somewhere, and renaming or removing takes care of what used them', () => {
  const d = base()
  no(d, [{ op: 'set', id: 'box', styles: ['main'] }], /Box is a Frame and the style Main is for a TextButton/); no(d, [{ op: 'set', id: 'box', props: { BackgroundColor3: { token: 'Nope' } } }], /no token Nope/); no(d, [{ op: 'set', id: 'price', props: { TextSize: { token: 'Primary' } } }], /TextSize is a float and the token Primary is a Color3/)
  no(d, [{ op: 'set', id: 'box', when: '@Tiny', props: { Visible: false } }], /no query Tiny/); no(d, [{ op: 'set', id: 'box', when: 'Hover', props: {} }], /not a variant/); no(d, [{ op: 'set', id: 's', when: '@Short', props: { Enabled: false } }], /cannot change in a variant/)
  no(d, [{ op: 'add', parent: null, to: 'styles', node: { class: 'TextButton', name: 'Main' } }], /already is a style called Main/); no(d, [{ op: 'add', parent: null, to: 'styles', node: { class: 'Frame', name: 'Two words' } }], /not a name/); no(d, [{ op: 'add', parent: 'main', node: { class: 'TextLabel' } }], /A style can have modifiers/); no(d, [{ op: 'token', name: 'Primary', to: { kind: 'number', value: 3 } }], /BackgroundColor3 is a Color3/)
  const r = apply(d, [{ op: 'token', name: 'Primary', to: { name: 'Brand', value: '#ff0000' } }, { op: 'query', name: 'Short', to: { name: 'Phone', MaxSize: [100000, 450] } }]), m = r.styles![0]!; assert.deepEqual(m.props!.BackgroundColor3, { token: 'Brand' }); assert.deepEqual(m.when!['@Phone'], { TextSize: 16 }); assert.equal(see(r, 'buy').props!.BackgroundColor3, '#ff0000')
  const g = apply(r, [{ op: 'token', name: 'Brand', to: null }, { op: 'query', name: 'Phone', to: null }]); assert.equal(g.styles![0]!.props!.BackgroundColor3, '#ff0000'); assert.deepEqual(Object.keys(g.styles![0]!.when!), [':Hover']); assert.equal(g.tokens, undefined)
  assert.equal(index(apply(g, [{ op: 'delete', id: 'main' }])).get('buy')!.node.styles, undefined)
  assert.deepEqual(parse(JSON.parse(JSON.stringify(r))), r)
})
test('a component has instances that say only what is their own', () => {
  let d = base(); const was = see(d, 'buy'); d = apply(d, componentize(d, 'buy', 'BuyButton', 'c'))
  const i = index(d).get('buy')!.node; assert.equal(i.component, 'c'); assert.equal(i.children, undefined); assert.deepEqual(i.props, { AnchorPoint: [0, 0], Position: [0, 10, 0, 20] }); assert.deepEqual({ ...see(d, 'buy').props, AnchorPoint: 0 }, { ...was.props, AnchorPoint: 0 })
  d = apply(d, [{ op: 'add', parent: 'box', node: { class: 'TextButton', name: 'Two', id: 'two', component: 'c' } }, { op: 'set', id: 'two', props: { Text: 'Sell' } }, { op: 'set', id: 'two/price', props: { Text: '90' } }, { op: 'set', id: 'two/price', when: '@Short', props: { TextSize: 11 } }, { op: 'set', id: 'price', props: { TextSize: 28 } }])
  assert.equal(see(d, 'two/price').props!.TextSize, 28); assert.equal(see(d, 'two/price').props!.Text, '90'); assert.equal(see(d, 'buy/price').props!.Text, undefined); assert.equal(see(d, 'two/price', short).props!.TextSize, 11); assert.equal(see(d, 'two').props!.Text, 'Sell')
  no(d, [{ op: 'delete', id: 'two/price' }], /part of an instance/); no(d, [{ op: 'add', parent: 'two', node: { class: 'Frame' } }], /is an instance/); no(d, [{ op: 'add', parent: 'c', node: { class: 'TextButton', component: 'c' } }], /inside itself/); no(d, [{ op: 'set', id: 'two/nope', props: {} }], /part of an instance|no element/)
  // One in another, with a word from the outside.
  let e = apply(d, componentize(d, 'box', 'Card', 'k')); assert.equal(see(e, 'box/two/price').props!.Text, '90')
  e = apply(e, [{ op: 'set', id: 'box/two/price', props: { Text: '70' } }]); assert.equal(see(e, 'box/two/price').props!.Text, '70'); assert.equal(see(e, 'box/two/price', short).props!.TextSize, 11)
  const loose = apply(e, detach(e, 'box')), two = index(loose).get('box')!.node.children![0]!; assert.equal(two.component, 'c'); assert.equal(see(loose, `${two.id}/price`).props!.Text, '70')
  const gone = apply(e, [{ op: 'delete', id: 'c' }]); assert.deepEqual(gone.components!.map(c => c.name), ['Card']); assert.equal(expand(gone, gone.screens[0]!).children![0]!.children![1]!.props!.TextSize, 28)
  // What is gone from the component is gone from what instances say of it.
  assert.equal(index(apply(d, [{ op: 'delete', id: 'price' }])).get('two')!.node.over, undefined)
})
test('what is copied to another file brings what it needs', () => {
  let d = base(); d = apply(d, componentize(d, 'buy', 'BuyButton', 'c')); const n = index(d).get('buy')!.node, pack = carried(d, [n]); assert.deepEqual([pack.components!.length, pack.styles!.length, pack.tokens!.length, pack.queries!.length], [1, 1, 1, 1])
  const to: Doc = { version: 1, screens: [{ class: 'ScreenGui', id: 'x' }] }, e = apply(to, [...bring(to, pack), { op: 'add', parent: 'x', node: n }]); assert.equal(see(e, 'buy').props!.BackgroundColor3, '#335fff'); assert.deepEqual(bring(e, pack), [])
})
