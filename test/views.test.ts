import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { find } from '../src/core/agent.ts'
import { nameEvent, nameProp, repeat } from '../src/core/code.ts'
import { apply, parse, type Doc, type Edit } from '../src/core/edits.ts'
import { runtime, toView } from '../src/core/views.ts'
import { Library } from '../src/server/library.ts'
import { Settings } from '../src/server/settings.ts'
import { Store } from '../src/server/store.ts'
import { Handoff, names, signed } from '../src/server/views.ts'
import { Work } from '../src/server/work.ts'

const shop = (): Doc => parse({ version: 1, screens: [{ class: 'ScreenGui', name: 'ShopGui', id: 's', children: [
  { class: 'TextLabel', name: 'Title', id: 't', props: { Text: 'Shop' }, code: { props: { Text: 'title' } } }, { class: 'TextButton', name: 'Buy', id: 'b', props: { Text: 'Buy' }, code: { event: 'onBuy' } },
  { class: 'Frame', name: 'Row', id: 'row', code: { list: { name: 'items' } }, children: [{ class: 'UIListLayout', id: 'l' }, ...[0, 1].map(i => ({ class: 'Frame', name: `Card${i}`, id: `c${i}`, props: { LayoutOrder: i }, children: [{ class: 'TextLabel', name: 'Price', id: `p${i}`, props: { Text: `${i}0` } }] }))] }] }] })
const examples = (): Doc => parse(JSON.parse(readFileSync(new URL('../examples/Loadout.json', import.meta.url), 'utf8')))

test('a view says what it takes, and keeps the design as samples', () => {
  for (const way of ['React', 'Vide'] as const) {
    const v = toView(shop(), 's', way); assert.equal(v.name, 'ShopView'); assert.deepEqual(v.trouble, []); const n = names(v.code)
    assert.deepEqual([...n.keys()].sort(), ['Item.key', 'Item.price', 'items', 'onBuy', 'title']); assert.equal(n.get('title'), true, 'can be left out'); assert.equal(n.get('Item.price'), false)
    assert.match(v.code, way === 'React' ? /ReplicatedStorage\.Packages\.React\)/ : /ReplicatedStorage\.Packages\.Vide\)/); assert.match(v.code, /price = "10"/); assert.match(toView(shop(), 's', way, { package: 'ReplicatedStorage.Shared.Lib' }).code, /Shared\.Lib\)/)
  }
})
test('the example makes a view in both, and the same runtime serves them', () => {
  const was = examples(), d = apply(was, repeat(was, find(was, 'Slots').id!)), id = (d.screens.find(s => s.name === 'LoadoutGui') ?? d.screens[0]!).id!
  for (const way of ['React', 'Vide'] as const) { const v = toView(d, id, way); assert.ok(!v.trouble.length, v.trouble.join()); assert.match(v.code, /onSelect/) }
  assert.match(runtime(), /function Runtime\.screen/)
})
test('views go into the folder, and what may cost someone something is asked about', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-views-')), store = new Store(join(dir, 'files')), settings = new Settings(join(dir, 'settings.json')), work = new Work(store, new Library(join(dir, 'files'), () => {}), settings), h = new Handoff(work), out = join(dir, 'game', 'Generated')
  t.after(() => { store.flush(); rmSync(dir, { recursive: true, force: true }) })
  store.create('Game', shop()); const edit = (e: Edit[]) => store.edit('Game', e), view = join(out, 'ShopView.luau'), one = async () => (await h.look('Game')).views[0]!
  assert.match((await h.look('Game')).problem!, /Choose the folder/); await assert.rejects(h.send('Game'), /Choose the folder/)
  h.choose('Game', { folder: 'game/Generated' }); assert.match((await h.look('Game')).problem!, /whole path/); h.choose('Game', { folder: out }); assert.match((await h.look('Game')).problem!, /no folder/); mkdirSync(join(dir, 'game'))
  assert.equal((await one()).state, 'new'); assert.ok(!existsSync(out), 'looking writes nothing')
  assert.deepEqual(await h.send('Game'), { written: ['Runtime.luau', 'ShopView.luau'], folder: out }); assert.deepEqual(readdirSync(out).sort(), ['Runtime.luau', 'ShopView.luau'])
  assert.deepEqual(await h.send('Game'), { written: [], folder: out }); assert.equal((await one()).state, 'same')
  // Git on Windows may have changed the ends of the lines.
  writeFileSync(view, readFileSync(view, 'utf8').replace(/\n/g, '\r\n')); assert.equal((await one()).state, 'same')
  // A new name is fine; one that is gone is not.
  edit(nameProp(store.read('Game').doc, 'b', 'Text', 'buyText')); let w = await one(); assert.deepEqual([w.state, w.ask, w.fresh], ['changed', [], ['buyText']]); assert.ok('written' in await h.send('Game'))
  edit(nameEvent(store.read('Game').doc, 'b', 'onEquip')); w = await one(); assert.match(w.ask.join(), /no longer has onBuy/); const r = await h.send('Game'); assert.ok('ask' in r && r.ask[0]!.name === 'ShopView'); assert.match(readFileSync(view, 'utf8'), /onBuy/, 'nothing was written')
  assert.ok('written' in await h.send('Game', true)); assert.doesNotMatch(readFileSync(view, 'utf8'), /onBuy/)
  // A field that each item has to have now.
  edit([{ op: 'set', id: 'p0', props: { TextColor3: '#ff0000' } }]); w = await one(); assert.match(w.ask.join(), /Each item now needs/); await h.send('Game', true)
  // By hand, here or on another computer.
  writeFileSync(view, `${readFileSync(view, 'utf8')}-- mine\n`); assert.match((await one()).ask.join(), /by hand/); assert.ok('ask' in await h.send('Game')); assert.match(readFileSync(view, 'utf8'), /-- mine/); await h.send('Game', true); assert.doesNotMatch(readFileSync(view, 'utf8'), /-- mine/)
  writeFileSync(join(out, 'Runtime.luau'), `${readFileSync(join(out, 'Runtime.luau'), 'utf8')}-- mine\n`); assert.ok('ask' in await h.send('Game')); await h.send('Game', true)
  // Someone's own file is never written over, whatever is said.
  writeFileSync(view, 'return {}'); assert.match((await one()).trouble.join(), /did not make it/); await assert.rejects(h.send('Game', true), /did not make it/); assert.equal(readFileSync(view, 'utf8'), 'return {}'); rmSync(view)
  // Another name leaves the old file, and says so.
  await h.send('Game'); edit([{ op: 'set', id: 's', name: 'StoreGui' }]); const l = await h.look('Game'); assert.deepEqual(l.left, ['ShopView.luau']); await h.send('Game'); assert.ok(existsSync(view))
  // Two with one name, and one that is left out.
  edit([{ op: 'add', parent: null, node: { class: 'ScreenGui', name: 'Store', id: 's2' } }]); await assert.rejects(h.send('Game'), /Two screens/); h.choose('Game', { skip: ['s2'] }); assert.ok('written' in await h.send('Game'))
  // The other framework is another file of the same name.
  h.choose('Game', { way: 'Vide' }); assert.equal((await one()).state, 'changed'); assert.deepEqual((await one()).ask, []); await h.send('Game'); assert.match(readFileSync(join(out, 'StoreView.luau'), 'utf8'), /Packages\.Vide/)
  h.choose('Game', { package: 'os.exit()' }); await assert.rejects(h.send('Game'), /not a way to a module/)
  assert.equal(new Settings(join(dir, 'settings.json')).now.views[join(dir, 'files', 'Game')]!.folder, out, 'it is remembered')
})
test('the sum is of what is in the file', () => { const a = signed(runtime()); assert.match(a, /^--!nocheck\n-- Made by Roblox UI Editor[^\n]*\n-- Check: [0-9a-f]{16}\n/); assert.notEqual(signed(`${runtime()}x`).match(/Check: (\w+)/)![1], a.match(/Check: (\w+)/)![1]) })
test('a slider gives its value too, and a popup says when it opens', () => {
  const d = parse({ version: 1, screens: [{ class: 'ScreenGui', name: 'MixGui', id: 'm', children: [
    { class: 'Frame', name: 'Vol', id: 'v', interaction: { does: 'Slider', value: 40 }, code: { event: 'onMusic' }, children: [{ class: 'Frame', name: 'Fill', id: 'f' }] },
    { class: 'TextButton', name: 'Go', id: 'g', interaction: { does: 'Open', target: 'p' } }, { class: 'Frame', name: 'Shop', id: 'p', props: { Visible: false }, code: { props: { Visible: 'shopOpen' } } }] }] })
  for (const way of ['React', 'Vide'] as const) { const v = toView(d, 'm', way); assert.deepEqual(v.trouble, []); assert.deepEqual([...names(v.code)].sort(), [['music', true], ['onMusic', true], ['onShopOpenChange', true], ['shopOpen', true]]) }
})
