import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { toRbxmx } from '../src/core/export.ts'
import { deflateRawSync } from 'node:zlib'
import { find } from '../src/core/agent.ts'
import { nameEvent, nameProp, repeat } from '../src/core/code.ts'
import { apply, parse, type Doc, type Edit } from '../src/core/edits.ts'
import { PACKAGE, runtime, starter, toView, WAYS, type Way } from '../src/core/views.ts'
import { tree, unzip } from '../src/server/packages.ts'
import { folder, mapped } from '../src/server/places.ts'
import { Library } from '../src/server/library.ts'
import { Settings } from '../src/server/settings.ts'
import { Store } from '../src/server/store.ts'
import { Handoff, names, showsWith, signed } from '../src/server/views.ts'
import { Sync } from '../src/server/sync.ts'
import { Work } from '../src/server/work.ts'

const shop = (): Doc => parse({ version: 1, screens: [{ class: 'ScreenGui', name: 'ShopGui', id: 's', children: [
  { class: 'TextLabel', name: 'Title', id: 't', props: { Text: 'Shop' }, code: { props: { Text: 'title' } } }, { class: 'TextButton', name: 'Buy', id: 'b', props: { Text: 'Buy' }, code: { event: 'onBuy' } },
  { class: 'Frame', name: 'Row', id: 'row', code: { list: { name: 'items' } }, children: [{ class: 'UIListLayout', id: 'l' }, ...[0, 1].map(i => ({ class: 'Frame', name: `Card${i}`, id: `c${i}`, props: { LayoutOrder: i }, children: [{ class: 'TextLabel', name: 'Price', id: `p${i}`, props: { Text: `${i}0` } }] }))] }] }] })
const examples = (): Doc => parse(JSON.parse(readFileSync(new URL('../examples/Loadout.json', import.meta.url), 'utf8')))

test('a view says what it takes, and keeps the design as samples', () => {
  for (const way of WAYS) {
    const v = toView(shop(), 's', way); assert.equal(v.name, 'ShopView'); assert.deepEqual(v.trouble, []); const n = names(v.code)
    assert.deepEqual([...n.keys()].sort(), ['Item.key', 'Item.price', 'items', 'onBuy', 'title']); assert.equal(n.get('title'), true, 'can be left out'); assert.equal(n.get('Item.price'), false)
    assert.ok(v.code.includes(`require(${PACKAGE[way]})`)); assert.match(v.code, /price = "10"/); assert.match(toView(shop(), 's', way, { package: 'ReplicatedStorage.Shared.Lib' }).code, /Shared\.Lib\)/)
  }
})
test('what an item leaves to the styles is asked for without the `use` of a formula', () => {
  const mark = (i: number) => ({ class: 'TextLabel', name: 'SoldOut', id: `m${i}`, props: { Visible: false }, when: { ':NonInteractable': { Visible: true } }, code: { props: { Visible: 'soldOut' } } })
  const d = parse({ version: 1, screens: [{ class: 'ScreenGui', name: 'ShopGui', id: 's', children: [{ class: 'Frame', name: 'Row', id: 'row', code: { list: { name: 'items' } }, children: [{ class: 'UIListLayout', id: 'l' }, ...[0, 1].map(i => ({ class: 'TextButton', name: `Card${i}`, id: `c${i}`, props: { LayoutOrder: i }, children: [mark(i)] }))] }] }] })
  const asks = (way: Way) => toView(d, 's', way).code.match(/Visible = if (\S+) == nil then nil/)?.[1]
  assert.deepEqual([asks('Vide'), asks('Fusion'), asks('Facet')], ['item().soldOut', 'Fusion.peek(item).soldOut', 'item:peek().soldOut'])
})
test('the example makes a view in each, and the same runtime serves them', () => {
  const was = examples(), d = apply(was, repeat(was, find(was, 'Slots').id!)), id = (d.screens.find(s => s.name === 'LoadoutGui') ?? d.screens[0]!).id!
  for (const way of WAYS) { const v = toView(d, id, way); assert.ok(!v.trouble.length, v.trouble.join()); assert.match(v.code, /onSelect/) }
  assert.match(runtime(), /function Runtime\.screen/)
})
test('a list in a tab or window that was closed is measured again when it shows, in views and in a normal export', () => {
  const d = parse({ version: 1, screens: [{ class: 'ScreenGui', name: 'Shop', id: 's', children: [
    ...['Road', 'Trail'].map(n => ({ class: 'TextButton', name: n, id: `${n}tab`, interaction: { does: 'Tab', target: `${n}page` } })),
    ...['Road', 'Trail'].map((n, i) => ({ class: 'ScrollingFrame', name: `${n}Page`, id: `${n}page`, props: { AutomaticCanvasSize: 'Y', Visible: !i } }))] }] })
  const page = (s: string) => /WINDOWS = \{[\s\S]*?TrailPage/.test(s)
  const rbx = toRbxmx(d); assert.ok(page(rbx), 'the page is one of the windows')
  for (const s of [rbx, runtime()]) { assert.match(s, /local function window\(info\)[\s\S]{0,120}\n\t\tmeasure\(w\)\n/); assert.match(s, /list\.AutomaticCanvasSize = Enum\.AutomaticSize\.None\n\s+list\.AutomaticCanvasSize = way\n\s+list\.CanvasPosition = at/) }
})
test('views go into the folder, and what may cost someone something is asked about', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-views-')), store = new Store(join(dir, 'files')), settings = new Settings(join(dir, 'settings.json')), work = new Work(store, new Library(join(dir, 'files'), () => {}), settings), h = new Handoff(work, { list: async () => [], run: async () => '{}' }), out = join(dir, 'game', 'Generated')
  t.after(() => { store.flush(); rmSync(dir, { recursive: true, force: true }) })
  store.create('Game', shop()); const edit = (e: Edit[]) => store.edit('Game', e), view = join(out, 'ShopView.luau'), one = async () => (await h.look('Game')).views[0]!
  assert.match((await h.look('Game')).problem!, /not open in Studio/); h.choose('Game', { to: 'folder' }); assert.match((await h.look('Game')).problem!, /Choose the folder/); await assert.rejects(h.send('Game'), /Choose the folder/)
  h.choose('Game', { folder: 'game/Generated' }); assert.match((await h.look('Game')).problem!, /whole path/); h.choose('Game', { folder: out }); assert.match((await h.look('Game')).problem!, /no folder/); mkdirSync(join(dir, 'game'))
  assert.match((await h.look('Game')).notes.join(), /in no Rojo project/); assert.equal((await one()).state, 'new'); assert.ok(!existsSync(out), 'looking writes nothing')
  assert.deepEqual(await h.send('Game'), { written: ['Runtime.luau', 'ShopView.luau'], where: out }); assert.deepEqual(readdirSync(out).sort(), ['Runtime.luau', 'ShopView.luau'])
  assert.deepEqual(await h.send('Game'), { written: [], where: out }); assert.equal((await one()).state, 'same')
  // Git on Windows may have changed the ends of the lines.
  writeFileSync(view, readFileSync(view, 'utf8').replace(/\n/g, '\r\n')); assert.equal((await one()).state, 'same')
  // A new name is fine; one that is gone is not.
  edit(nameProp(store.read('Game').doc, 'b', 'Text', 'buyText')); let w = await one(); assert.deepEqual([w.state, w.ask, w.fresh], ['changed', [], ['buyText']]); assert.ok('written' in await h.send('Game'))
  edit(nameEvent(store.read('Game').doc, 'b', 'onEquip')); w = await one(); assert.match(w.ask.join(), /no longer has onBuy/); const r = await h.send('Game'); assert.ok('ask' in r && r.ask[0]!.name === 'ShopView'); assert.match(readFileSync(view, 'utf8'), /onBuy/, 'nothing was written')
  assert.ok('written' in await h.send('Game', { anyway: true })); assert.doesNotMatch(readFileSync(view, 'utf8'), /onBuy/)
  // A field that each item has to have now.
  edit([{ op: 'set', id: 'p0', props: { TextColor3: '#ff0000' } }]); w = await one(); assert.match(w.ask.join(), /Each item now needs/); await h.send('Game', { anyway: true })
  // By hand, here or on another computer.
  writeFileSync(view, `${readFileSync(view, 'utf8')}-- mine\n`); assert.match((await one()).ask.join(), /by hand/); assert.ok('ask' in await h.send('Game')); assert.match(readFileSync(view, 'utf8'), /-- mine/); await h.send('Game', { anyway: true }); assert.doesNotMatch(readFileSync(view, 'utf8'), /-- mine/)
  writeFileSync(join(out, 'Runtime.luau'), `${readFileSync(join(out, 'Runtime.luau'), 'utf8')}-- mine\n`); assert.ok('ask' in await h.send('Game')); await h.send('Game', { anyway: true })
  // Someone's own file is never written over, whatever is said.
  writeFileSync(view, 'return {}'); assert.match((await one()).trouble.join(), /did not make it/); await assert.rejects(h.send('Game', { anyway: true }), /did not make it/); assert.equal(readFileSync(view, 'utf8'), 'return {}'); rmSync(view)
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
  for (const way of WAYS) { const v = toView(d, 'm', way); assert.deepEqual(v.trouble, []); assert.deepEqual([...names(v.code)].sort(), [['music', true], ['onMusic', true], ['onShopOpenChange', true], ['shopOpen', true]]) }
})

/** A .zip with these files in it, one of them packed. */
function zip(files: Record<string, string>): Buffer {
  const head: Buffer[] = [], body: Buffer[] = []; let at = 0
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), pack = raw.length > 20, data = pack ? deflateRawSync(raw) : raw, n = Buffer.from(name), l = Buffer.alloc(30), c = Buffer.alloc(46)
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(pack ? 8 : 0, 10); c.writeUInt32LE(data.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42)
    body.push(l, n, data); head.push(c, n); at += 30 + n.length + data.length
  }
  const h = Buffer.concat(head), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(h.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...body, h, e])
}
test('what comes from Wally is unpacked, and becomes what Rojo would make of it', () => {
  const long = `return "${'x'.repeat(200)}"`, got = unzip(zip({ 'src/init.lua': 'return {}', 'src/Sub/a.b.luau': long })); assert.equal(got.get('src/Sub/a.b.luau')!.toString(), long); assert.throws(() => unzip(zip({ '../x.lua': '' })), /cannot be read/); assert.throws(() => unzip(Buffer.from('no')), /cannot be read/)
  const b = (s: string) => Buffer.from(s), P = '_Index/me_lib@1.0.0/lib', t = tree(new Map([['Lib.lua', b('L')], [`${P}/default.project.json`, b('{"name":"lib","tree":{"$path":"./src"}}')], [`${P}/LICENSE`, b('MIT')], [`${P}/src/init.lua`, b('I')], [`${P}/src/Sub/a.b.luau`, b('A')], [`${P}/test/x.lua`, b('no')]]))
  assert.deepEqual(t, [{ n: 'Lib', k: [], s: 'L' }, { n: '_Index', k: [{ n: 'me_lib@1.0.0', k: [{ n: 'LICENSE', v: 'MIT', k: [] }, { n: 'lib', k: [{ n: 'Sub', k: [{ n: 'a.b', k: [], s: 'A' }] }], s: 'I' }] }] }])
})
test('a project gets Packages, and is otherwise as it was written', () => {
  const was = '{\n  "name": "g",\n  "tree": {\n    "$className": "DataModel",\n\n    "ReplicatedStorage": {\n      "Shared": { "$path": "src" }\n    }\n  }\n}', now = mapped(was, 'Packages')!
  assert.equal(now, was.replace('      "Shared"', '      "Packages": { "$path": "Packages" },\n      "Shared"')); assert.equal(mapped(now, 'Packages'), undefined)
  for (const s of ['{\n  "tree": {\n    "$className": "DataModel"\n  }\n}', '{\n  "tree": {\n    "ReplicatedStorage": {}\n  }\n}']) assert.deepEqual(JSON.parse(mapped(s, 'P')!).tree.ReplicatedStorage, { P: { $path: 'P' } }); assert.equal(mapped('// no', 'P'), undefined)
})
test('a Rojo project is told what it lacks, and nothing is written without a download', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-rojo-')), game = join(dir, 'game'), views = join(game, 'src', 'shared', 'Views'), file = join(game, 'default.project.json'), look = (way: Way = 'React', lib = PACKAGE[way]) => folder(views, way, lib); t.after(() => { rmSync(dir, { recursive: true, force: true }); delete process.env.RBXUI_WALLY; delete process.env.RBXUI_PACKAGES })
  process.env.RBXUI_WALLY = 'http://127.0.0.1:9'; process.env.RBXUI_PACKAGES = join(dir, 'kept'); mkdirSync(join(game, 'src', 'shared'), { recursive: true }); mkdirSync(join(game, 'src', 'client'))
  const json = { name: 'g', tree: { $className: 'DataModel', ReplicatedStorage: { Shared: { $path: 'src/shared' } }, StarterPlayer: { StarterPlayerScripts: { Client: { $path: 'src/client' } } } } }; writeFileSync(file, JSON.stringify(json, null, 2)); const was = readFileSync(file, 'utf8')
  let s = look(); assert.deepEqual([s.base, s.has, s.also, s.starter.at], ['ReplicatedStorage.Shared.Views', 'missing', 'default.project.json', join('src', 'client', 'Screens.client.luau')])
  await assert.rejects(s.put({ files: [['A.luau', 'x']], packages: 'React', starter: 'y' }), /could not be downloaded/); assert.equal(readFileSync(file, 'utf8'), was); assert.ok(!existsSync(views) && !existsSync(join(game, 'Packages')))
  writeFileSync(join(game, 'wally.toml'), '[dependencies]\nReact = "a/b@1"\n'); s = look(); assert.equal(s.has, 'no'); assert.match(s.note!, /wally install/); assert.equal(look('Vide').also, 'wally.toml and default.project.json')
  json.tree.ReplicatedStorage = { ...json.tree.ReplicatedStorage, Packages: { $path: 'Packages' } } as any; writeFileSync(file, JSON.stringify(json)); mkdirSync(join(game, 'Packages')); writeFileSync(join(game, 'Packages', 'React.lua'), ''); s = look(); assert.equal(s.has, 'there'); assert.equal(s.starter.at, undefined, 'nothing to show it with'); writeFileSync(join(game, 'Packages', 'ReactRoblox.lua'), ''); assert.ok(look().starter.at)
  await look().put({ files: [['A.luau', 'x']], starter: 'mine' }); await look().put({ files: [], starter: 'other' }); assert.equal(readFileSync(join(game, 'src', 'client', 'Screens.client.luau'), 'utf8'), 'mine', 'made once'); assert.equal(look('React', 'ReplicatedStorage.Lib.Other').has, 'no')
})
test('an open place gets the framework, the views and the script, but no screen twice', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-place-')), store = new Store(dir), work = new Work(store, new Library(dir, () => {}), new Settings(join(dir, 'settings.json'))); t.after(() => { store.flush(); rmSync(dir, { recursive: true, force: true }) })
  let there: object = { views: {}, has: { React: true, ReactRoblox: true }, guis: [], mounts: true }, open = [{ id: '1', name: 'A', playing: false }], sent: string[] = []
  const h = new Handoff(work, { list: async () => open, run: async (id, code) => { assert.equal(id, '1'); if (code.includes('local views,has')) return JSON.stringify(there); sent.push(code); return '{"ok":true}' } }); store.create('Game', shop())
  let l = await h.look('Game'); assert.deepEqual([l.to, l.studio, l.adds, l.starter], ['studio', 'A', undefined, { at: 'StarterPlayerScripts.Screens', make: false, alone: true }], 'a game with its own React has its own way to show things')
  assert.deepEqual(await h.send('Game'), { written: ['Runtime.luau', 'ShopView.luau'], where: 'ReplicatedStorage.Views of “A”' }); const last = await h.send('Game', { starter: true }); assert.ok('starter' in last && last.starter); assert.match(sent.join(''), /createPortal/)
  there = { views: {}, has: { React: true, ReactRoblox: true }, guis: [{ name: 'ShopGui', ours: true, used: false }], mounts: false }; l = await h.look('Game'); assert.deepEqual([l.starter, l.replace], [{ at: 'StarterPlayerScripts.Screens', make: true, alone: false }, { names: ['ShopGui'], make: true }])
  sent = []; const kept = await h.send('Game'); assert.ok('written' in kept && !kept.starter && !kept.replaced, 'nothing leaves StarterGui unasked'); const swapped = await h.send('Game', { replace: true }); assert.ok('written' in swapped && swapped.starter && swapped.replaced?.[0] === 'ShopGui')
  there = { ...there, guis: [{ name: 'ShopGui', ours: true, used: true }] }; assert.equal((await h.look('Game')).replace?.make, false)
  there = { views: {}, has: {}, guis: [{ name: 'ShopGui', ours: false, used: false }] }; l = await h.look('Game'); assert.equal(l.adds, 'React 17.2.1'); assert.equal(l.starter, undefined); assert.match(l.notes.join(), /also in StarterGui/)
  there = { views: {}, has: { Vide: true }, guis: [], starter: 'ReactRoblox.createRoot() ShopView' }; h.choose('Game', { way: 'Vide' }); assert.match((await h.look('Game')).notes.join(), /shows them with React/); there = { ...there, starter: 'vide.mount' }; assert.match((await h.look('Game')).notes.join(), /does not show ShopView/)
  // Its own script, as it was made, makes way for another.
  const own = signed(starter('React', [{ name: 'ShopView', gui: 'ShopGui', start: 'on' }], 'ReplicatedStorage.Views', 'ReplicatedStorage.Packages.React')); there = { ...there, starter: own }; l = await h.look('Game'); assert.deepEqual([l.starter, l.notes], [{ at: 'StarterPlayerScripts.Screens', again: true, make: true, alone: true }, []])
  sent = []; assert.ok('starter' in await h.send('Game')); assert.match(sent.join(''), /again[^a-z]+true/); there = { ...there, starter: `${own}-- mine` }; l = await h.look('Game'); assert.equal(l.starter, undefined); assert.match(l.notes.join(), /changed by hand/)
  // One that was turned off is not in use: it stays as it is, and is no reason to ask.
  there = { ...there, starter: signed(starter('React', [], 'ReplicatedStorage.Views', 'ReplicatedStorage.Packages.React')), off: true }; l = await h.look('Game'); assert.deepEqual([l.starter, l.notes], [undefined, []]); sent = []; const quiet = await h.send('Game'); assert.ok('written' in quiet && !quiet.starter); assert.doesNotMatch(sent.join(''), /vide\.mount/)
  open.push({ id: '2', name: 'B', playing: true }); assert.match((await h.look('Game')).problem!, /Say which/); assert.match((await h.look('Game', 'B')).problem!, /playing/); sent = []; await assert.rejects(h.send('Game'), /Say which/); assert.equal(sent.length, 0)
})

test('a screen that the design has off still shows, but not one that covers the rest', () => {
  const gui = (name: string, children: any[]) => ({ id: name.toLowerCase(), class: 'ScreenGui', name, props: { Enabled: false }, children }), d = { version: 1, screens: [gui('Hud', [{ id: 'hudbar', class: 'Frame', name: 'Bar', props: { Size: [0, 10, 0, 10] } }]), gui('Loading', [{ id: 'cover1', class: 'Frame', name: 'Cover', props: { Size: [1, 0, 1, 0] } }])] } as any
  const [a, b] = d.screens.map((s: any) => toView(d, s.id, 'React')); assert.deepEqual([a.start, b.start], ['off', 'cover']); assert.doesNotMatch(a.code, /Enabled = false/)
  const all = [a, b].map((v: any) => ({ name: v.name, gui: v.name, start: v.start })); for (const way of WAYS) { const s = starter(way, all, 'ReplicatedStorage.Views', PACKAGE[way]); assert.equal(showsWith(s), way); assert.match(s, /Hud = true,/); assert.match(s, /Loading = false, -- covers/) }
  assert.match(starter('React', [all[1]!], 'R.V', 'R.P.React'), /Loading = true/); assert.match(starter('Vide', [{ name: 'ShopView', gui: 'Shop', start: 'closed' }], 'R.V', 'R.P.Vide'), /WaitForChild\("Shop"\)\.Enabled = true/)
})

test('Facet has a folder of its own, which wally.toml says nothing of', t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-facet-')), views = join(dir, 'src', 'Views'), look = () => folder(views, 'Facet', PACKAGE.Facet); t.after(() => rmSync(dir, { recursive: true, force: true })); mkdirSync(views, { recursive: true })
  writeFileSync(join(dir, 'default.project.json'), '{\n  "tree": {\n    "$className": "DataModel",\n    "ReplicatedStorage": {\n      "Shared": { "$path": "src" }\n    }\n  }\n}'); writeFileSync(join(dir, 'wally.toml'), '[dependencies]\n')
  let s = look(); assert.equal(s.has, 'missing'); assert.equal(s.also, 'default.project.json')
  writeFileSync(join(dir, 'default.project.json'), mapped(readFileSync(join(dir, 'default.project.json'), 'utf8'), 'Facet')!); mkdirSync(join(dir, 'Facet')); writeFileSync(join(dir, 'Facet', 'init.luau'), ''); s = look(); assert.equal(s.has, 'there'); assert.equal(s.also, undefined)
  const b = (s: string) => Buffer.from(s); assert.deepEqual(tree(new Map([['Facet/LICENSE', b('MIT')], ['Facet/init.luau', b('F')], ['Facet/vendor/compose/src/core/init.luau', b('C')]])).map(x => [x.n, x.s, x.k.map(k => k.n)]), [['Facet', 'F', ['LICENSE', 'vendor']]])
})
test('what is changed by hand in a view comes back into the file, and then a send costs nothing', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-back-')), at = join(dir, 'files'), store = new Store(at), work = new Work(store, new Library(at, () => {}), new Settings(join(dir, 'settings.json'))), none = { list: async () => [], run: async () => '{}' }, sync = new Sync(work, none), h = new Handoff(work, none, sync), out = join(dir, 'Views'), view = join(out, 'ShopView.luau')
  t.after(() => { store.flush(); rmSync(dir, { recursive: true, force: true }) }); store.create('Game', shop()); const title = () => find(store.read('Game').doc, 'Title').props!.Text, edit = (a: string, b: string) => { const s = readFileSync(view, 'utf8'); assert.ok(s.includes(a)); writeFileSync(view, s.replace(a, b)) }
  for (const way of WAYS) {
    store.edit('Game', [{ op: 'set', id: 't', props: { Text: 'Shop' } }]); h.choose('Game', { way, to: 'folder', folder: out }); await h.send('Game', { anyway: true }); assert.deepEqual((await h.look('Game')).changes, [])
    edit('"Shop"', '"Store"'); let l = await h.look('Game'); assert.deepEqual(l.changes.map(c => [c.what, c.from, c.to]), [['Text', 'Shop', 'Store']], way); assert.match(l.views[0]!.ask.join(), /this is lost: ShopGui › Title Text/); assert.ok('ask' in await h.send('Game')); assert.equal(title(), 'Shop')
    await assert.rejects(h.bring('Game', ['nothing']), /changed since you looked/); const r = await h.bring('Game', 'all'); assert.deepEqual([r.brought.length, r.left.length, title()], [1, 0, 'Store'])
    l = await h.look('Game'); assert.deepEqual([l.changes, l.views[0]!.ask], [[], []])
    // Taken back here, it is a change there again.
    store.undo('Game'); sync.followed('Game'); assert.equal((await h.look('Game')).changes.length, 1); store.redo('Game'); sync.followed('Game'); assert.equal((await h.look('Game')).changes.length, 0)
    assert.ok('written' in await h.send('Game')); assert.match(readFileSync(view, 'utf8'), /"Store"/)
  }
  // Code has no place in the design: it is named, and asked about.
  edit('"Store"', 'Words.title'); let l = await h.look('Game'); assert.ok(l.changes.length === 1 && l.changes[0]!.no); assert.equal((await h.bring('Game', 'all')).brought.length, 0); assert.ok('ask' in await h.send('Game')); edit('Words.title', '"Store"')
  // On a computer that does not have what was sent: it is known as long as the design is still that, and else either side may have made it.
  rmSync(join(at, 'Sent'), { recursive: true }); edit('"Store"', '"Mall"'); l = await h.look('Game'); assert.deepEqual([l.changes.length, l.unsure], [1, []]); store.edit('Game', [{ op: 'set', id: 'b', props: { Text: 'Get' } }]); l = await h.look('Game'); assert.deepEqual(l.unsure, ['ShopView']); assert.deepEqual(l.changes.map(c => [c.to, c.unsure]), [['Mall', true], ['Buy', true]]); assert.equal((await h.bring('Game', 'all')).brought.length, 0)
  await h.bring('Game', [l.changes[0]!.key]); assert.equal(title(), 'Mall'); assert.equal(find(store.read('Game').doc, 'Buy').props!.Text, 'Get')
})
