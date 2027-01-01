import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { describe as told, edits, find } from '../src/core/agent.ts'
import { camel, clash, givenAt, misnamed, nameEvent, nameProp, propName, repeat, usage, viewOf } from '../src/core/code.ts'
import { componentize, definition } from '../src/core/components.ts'
import { apply, index, parse, type Doc } from '../src/core/edits.ts'
import { toRbxmx } from '../src/core/export.ts'

const loadout = () => parse(JSON.parse(readFileSync(new URL('../examples/Loadout.json', import.meta.url), 'utf8')))
const view = (d: Doc) => viewOf(d, (d.screens.find(s => s.name === 'LoadoutGui') ?? d.screens[0]!).id!), fields = (d: Doc) => view(d).given.find(g => g.kind === 'list')!.fields!.map(f => f.name)
const slots = (d: Doc) => find(d, 'Slots').id!
/** A row of cards, each with a name and a bar. */
const cards = (n = 2): Doc => parse({ version: 1, screens: [{ class: 'ScreenGui', name: 'ShopGui', id: 's', children: [
  { class: 'TextLabel', name: 'Title', id: 't', props: { Text: 'Shop' } }, { class: 'TextLabel', name: 'Foot', id: 'foot', props: { Text: 'Bye' } },
  { class: 'Frame', name: 'Row', id: 'row', children: [{ class: 'UIListLayout', id: 'l' }, ...Array.from({ length: n }, (_, i) => ({ class: 'Frame', name: `Card${i}`, id: `c${i}`, props: { LayoutOrder: i }, children: [{ class: 'TextLabel', name: 'Price', id: `p${i}`, props: { Text: `${i}0` } }, { class: 'TextButton', name: 'Buy', id: `b${i}`, props: { Text: 'Buy' } }] }))] }] }] })

test('names for code are words Luau and React can use', () => {
  for (const ok of ['title', 'onBuy', 'a_1']) assert.equal(misnamed(ok), null); for (const no of ['', '1a', 'end', 'key', 'ref', 'my name', 'é', 3]) assert.ok(misnamed(no), String(no))
  assert.deepEqual(['Buy button', 'HPBar', 'Title', '3Coins', 'ItemID'].map(camel), ['buyButton', 'hpBar', 'title', 'n3Coins', 'itemID'])
})
test('a list finds what differs, in its items and in the pages they open', () => {
  const was = loadout(), d = apply(was, repeat(was, slots(was))), v = view(d), list = v.given[0]!
  assert.deepEqual(fields(d), ['key', 'icon', 'name', 'about', 'armor', 'armorBar', 'speed', 'speedBar', 'energy', 'energyBar']); assert.deepEqual(v.trouble, [])
  assert.deepEqual(list.fields![0]!.samples, ['Drone', 'Shield', 'Jetpack', 'Helmet', 'Grapple', 'Core']); assert.equal(list.fields![1]!.places.length, 2, 'the icon of the slot is the one of its page')
  assert.equal(list.fields!.find(f => f.name === 'armorBar')!.kind, 'float'); assert.deepEqual(v.told.map(t => [t.name, ...t.gives]), [['onSelect', 'key']]); assert.equal(v.given[1]!.samples[0], find(d, 'Slots/Jetpack').name)
  assert.equal(toRbxmx(d), toRbxmx(was), 'nothing of it is exported')
})
test('a name in one item is for all, and taking it away leaves the file as it was', () => {
  const was = apply(loadout(), repeat(loadout(), slots(loadout()))); let d = was
  const label = find(d, 'JetpackPage/Panel/Name').id!, equip = find(d, 'JetpackPage/Equip').id!
  d = apply(d, nameProp(d, label, 'Text', 'caption')); d = apply(d, nameEvent(d, equip, 'onEquip')); assert.ok(fields(d).includes('caption') && !fields(d).includes('name')); assert.deepEqual(view(d).told.at(-1)!.gives, ['key']); assert.equal(view(d).told.at(-1)!.ids.length, 6)
  assert.equal(givenAt(d, find(d, 'CorePage/Panel/Name').id!, 'Text')!.given.name, 'caption'); assert.throws(() => nameProp(d, label, 'Text', 'armor'), /already in use in items/); assert.throws(() => nameProp(d, label, 'Text', 'end'), /Luau/)
  assert.deepEqual(d.components!.length, was.components!.length); d = apply(d, nameProp(d, label, 'Text', null)); d = apply(d, nameEvent(d, equip, null)); assert.deepEqual(d, was)
})
test('something that is the same in every item can come from each of them too', () => {
  let d = cards(); d = apply(d, repeat(d, 'row')); assert.deepEqual(fields(d), ['key', 'price'])
  d = apply(d, nameProp(d, 'b1', 'Text', 'action')); assert.deepEqual(fields(d), ['key', 'price', 'action']); assert.equal(find(d, 'b0').code!.props!.Text, 'action')
  d = apply(d, nameEvent(d, 'b0', 'onBuy')); assert.equal(find(d, 'b1').code!.event, 'onBuy'); assert.deepEqual(view(d).told, [{ name: 'onBuy', gives: ['key'], ids: ['b0', 'b1'] }])
})
test('what is in the way of a list is said', () => {
  const at = (d: Doc, id: string) => index(d).get(id)!.node, bad = (f: (d: Doc) => void, re: RegExp, n = 2) => { const d = cards(n); f(d); assert.match(view(apply(d, repeat(d, 'row'))).trouble.join('|'), re) }
  bad(d => { at(d, 'c1').children!.push({ class: 'Frame', name: 'New', id: 'x' }) }, /Card1 has New in it, and Card0 does not/); bad(d => { at(d, 'c1').name = 'Card0' }, /same name/)
  bad(d => { at(d, 'row').children!.shift() }, /has no layout/); bad(d => { at(d, 'row').children!.length = 1 }, /is empty/); bad(d => { at(d, 'p1').when = { ':Hover': { TextSize: 30 } } }, /other variants/)
})
test('outside a list, one name can be for two things of one kind and not of two', () => {
  let d = cards(); assert.equal(propName(d, 't', 'Text'), 'title'); d = apply(d, nameProp(d, 't', 'Text', 'title')); d = apply(d, nameProp(d, 'foot', 'Text', 'title')); assert.equal(view(d).given[0]!.places.length, 2)
  assert.throws(() => nameProp(d, 't', 'TextSize', 'title'), /already in use/); assert.ok(clash(d, 'b0', 'title', {})); assert.throws(() => nameEvent(d, 'b0', 'title'), /already in use/)
  d = apply(d, nameProp(d, 'foot', 'Text', 'bye')); assert.deepEqual(view(d).given.map(g => g.name), ['bye'], 'a shared name is changed in both')
})
test('a name is checked, and goes with what it was for', () => {
  const d = cards(), set = (id: string, code: any) => apply(d, [{ op: 'set', id, code }])
  for (const [id, code] of [['t', { props: { Nope: 'a' } }], ['t', { props: { Text: '1a' } }], ['t', { list: { name: 'a' } }], ['row', { list: { name: 'a', other: 'b' } }], ['row', { odd: 1 }]] as const) assert.throws(() => set(id, code))
  assert.equal(find(set('t', { event: 'onA' }), 't').code, undefined, 'a label is not used'); assert.equal(find(set('t', { props: { Text: null } }), 't').code, undefined)
  const made = edits(set('b0', { event: 'onBuy', props: { Text: 'buy' } }), [{ op: 'convert', id: 'b0', to: 'ImageButton' } as any]).doc; assert.deepEqual(find(made, 'b0').code, { event: 'onBuy' })
  assert.throws(() => parse({ ...d, screens: [{ ...d.screens[0]!, code: { event: 3 } }] } as any), /code/)
})
test('a name in a component is there in each instance, and can be another in one', () => {
  let d = cards(); d = apply(d, nameProp(d, 'p0', 'Text', 'price')); d = apply(d, componentize(d, 'c0', 'Card')); const c = d.components![0]!; assert.equal(definition(d, c.id!)!.id, c.id)
  const inst = find(d, 'Row/Card0').id!, twin = edits(d, [{ op: 'duplicate', id: inst, name: 'Two' }]).doc; assert.equal(view(twin).given.find(g => g.name === 'price')!.places.length, 2)
  const own = apply(twin, [{ op: 'set', id: `${find(twin, 'Row/Two').id}/p0`, code: { props: { Text: 'other' } } }]); assert.deepEqual(view(own).given.map(g => g.name).sort(), ['other', 'price'])
})
test('an agent names things the same way, and reads them', () => {
  const d = cards(), r = edits(d, [{ op: 'set', id: 'Row', code: { list: { name: 'goods' } } }, { op: 'set', id: 'Row/Card1/Price', code: { props: { Text: 'cost' } } }, { op: 'set', id: 'Row/Card0/Buy', code: { event: 'onBuy' } }, { op: 'set', id: 'Title', code: { props: { Text: 'title' } } }]).doc
  assert.match(told(r), /From code\n {2}ShopView\n {4}title: string = Shop\n {4}goods: \{ key: string, cost: string \}, 2 samples\n {4}onBuy\(key\)/); assert.equal(find(r, 'p0').code!.props!.Text, 'cost'); assert.ok(!/From code/.test(told(d)))
  assert.throws(() => edits(d, [{ op: 'set', id: 'Title', code: { event: 'onA' } }]), /not used by players/); assert.throws(() => edits(d, [{ op: 'set', id: 'Title', code: { props: { Nope: 'a' } } }]), /has no Nope/)
  const text = (w: 'React' | 'Vide' | 'Fusion' | 'Facet') => usage(view(r), w).map(l => l.map(x => x[0]).join('')).join('\n'); assert.match(text('React'), /^-- .*\ne\(ShopView, \{\n {2}title = "Shop",\n {2}goods = goods,\n {2}onBuy = function\(key\)\n {2}end,\n\}\)$/); assert.match(text('Vide'), /ShopView \{/); assert.match(text("Fusion"), /ShopView\(scope, \{[\s\S]*\}\)$/); assert.match(text("Facet"), /ShopView\(runtime, \{[\s\S]*\}\)$/)
})
