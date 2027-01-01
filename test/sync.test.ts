import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Doc } from '../src/core/edits.ts'
import { compile } from '../src/core/sheet.ts'
import { parts, placeScript } from '../src/core/sync.ts'
import { standIn } from './stand-in.ts'

const doc = (): Doc => ({ version: 1, styles: [{ class: 'Frame', id: 'st', name: 'Card', props: { BackgroundColor3: '#102030' } }], screens: [{ class: 'ScreenGui', id: 's', name: 'Hud', children: [{ class: 'Frame', id: 'a', name: 'Row', styles: ['st'] }, { class: 'Frame', id: 'b', name: 'Row', children: [{ class: 'TextLabel', id: 't', name: 'T', props: { Text: ']] "quoted" \n' } }] }] }] })

test('every instance is known by where it is, twins too', () => {
  const p = parts(compile(doc())[0]!)
  assert.deepEqual(p[''], ['s']); assert.deepEqual(p['Row'], ['a', 'Card']); assert.deepEqual(p['Row\t2'], ['b']); assert.deepEqual(p['Row\t2\nT'], ['t']); assert.deepEqual(p['Styles'], ['=Styles'])
})
test('the script saves without publishing unless told to, and says so once', () => {
  const s = placeScript({ doc: doc(), key: 'k', rev: 2, last: 1, publish: false, anyway: false, sent: 's' })
  assert.match(s, /^local KEY,REV,LAST,PUBLISH,ANYWAY="k",2,1,false,false\n/); assert.equal(s.match(/SavePlaceAsync/g)!.length, 1); assert.ok(s.indexOf('return bad') < s.indexOf('SavePlaceAsync')); assert.throws(() => placeScript({ doc: { version: 1, screens: [] }, key: 'k', rev: 1, last: 0, publish: false, anyway: false, sent: 's' }), /no screen/)
})
test('a file goes to its place, and only its own', { timeout: 60_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-sync-')), roblox = await standIn(); process.env.RBXUI_ROBLOX_API = `http://127.0.0.1:${roblox.port}`; process.env.ROBLOX_API_KEY = 'k'.repeat(60)
  t.after(() => { store.flush(); roblox.close(); rmSync(dir, { recursive: true, force: true }) })
  const [{ Sync }, { Work }, { Store }, { Library }, { Settings }] = await Promise.all([import('../src/server/sync.ts'), import('../src/server/work.ts'), import('../src/server/store.ts'), import('../src/server/library.ts'), import('../src/server/settings.ts')])
  const store = new Store(dir), settings = new Settings(join(dir, 'settings.json')), work = new Work(store, new Library(dir, () => {}), settings), make = () => new Sync(work); let sync = make()
  store.create('Game', doc()); const go = { publish: false, anyway: false }, rev = () => Number(/^local [^=]*="[^"]*",(\d+)/.exec(roblox.scripts.at(-1)!)![1])
  await assert.rejects(sync.place('Game', go), /Choose a place/); await assert.rejects(sync.choose('Game', 'hello'), /place ID/); await assert.rejects(sync.choose('Game', '404'), /no place 404/)
  let st = await sync.choose('Game', 'https://create.roblox.com/dashboard/creations/experiences/5/places/123/configure'); assert.deepEqual([st.place!.place, st.place!.universe, st.place!.name, st.place!.same], ['123', '5', 'Hat Game', false])

  roblox.next.push({ ok: false, stale: false, replace: ['Hud'], lost: [] })
  assert.deepEqual(await sync.place('Game', go), { trouble: { stale: false, replace: ['Hud'], lost: [] } }); assert.equal((await sync.state('Game')).place!.same, false, 'nothing was saved')
  const r = await sync.place('Game', { publish: false, anyway: true }); assert.ok('done' in r && r.done.updated[0] === 'Hud'); assert.equal(rev(), 1); assert.match(roblox.scripts.at(-1)!, /,true\n/)
  assert.equal((await sync.state('Game')).place!.same, true); sync = make(); assert.equal((await sync.state('Game')).place!.same, true, 'kept over a restart')
  store.edit('Game', [{ op: 'set', id: 'a', props: { Visible: false } }]); assert.equal((await sync.state('Game')).place!.same, false)
  roblox.next.push('An active Team Create session'); await assert.rejects(sync.place('Game', go), /Team Create/)
  const two = [sync.place('Game', go), sync.place('Game', go)]; await assert.rejects(two[1]!, /already/); await two[0]; assert.equal(rev(), 2, 'the one that failed does not count')
  const checks = () => roblox.scripts.at(-1)!.includes('m.rev==3'), changed = async () => !(await sync.state('Game')).place!.same
  store.edit('Game', [{ op: 'set', id: 'a', props: { Rotation: 5 } }]); roblox.next.push('unknown exception', { names: {}, version: 4 }); await assert.rejects(sync.place('Game', go), /unknown exception/); assert.ok(checks()); assert.ok(await changed(), 'not saved')
  roblox.next.push('unknown exception', 'unknown exception'); await assert.rejects(sync.place('Game', go), /may have been saved all the same/)
  roblox.next.push('unknown exception', { names: ['Hud'], version: 5 }); const late = await sync.place('Game', go); assert.ok('done' in late && late.done.updated[0] === 'Hud' && checks()); assert.ok(!await changed(), 'saved after all')
  store.edit('Game', [{ op: 'set', id: 'a', props: { Rotation: 0 } }]); roblox.next.push('unknown exception', { names: ['Hud'], version: 6 }); await assert.rejects(sync.place('Game', { publish: true, anyway: false }), /did not say whether it was published/); assert.equal((await sync.state('Game')).place!.published, false)

  store.duplicate('Game'); assert.deepEqual(await sync.state('Game copy').then(s => s.place), null, 'a copy has its own')
  store.rename('Game', 'Best'); sync.renamed('Game', 'Best'); assert.equal((await sync.state('Best')).place!.place, '123'); assert.ok(!readFileSync(join(dir, 'Sync.json'), 'utf8').includes('"Game"'))
  store.edit('Best', [{ op: 'add', parent: 's', node: { class: 'ImageLabel', id: 'i', name: 'I', props: { Image: 'local://aaaaaaaaaaaa' } } }]); const n = roblox.scripts.length; await assert.rejects(sync.place('Best', go), /not on Roblox yet/); assert.equal(roblox.scripts.length, n)
  roblox.scopes = [{ name: 'asset', operations: ['read', 'write'] }]; const { keyInfo } = await import('../src/server/roblox.ts'); await keyInfo(settings, true); await assert.rejects(sync.place('Best', go), /luau-execution-sessions/)
})
test('undoing what was brought in from Studio lists it again, and redoing does not', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-back-')); t.after(() => { store.flush(); rmSync(dir, { recursive: true, force: true }) })
  const [{ Sync }, { Work }, { Store }, { Library }, { Settings }] = await Promise.all([import('../src/server/sync.ts'), import('../src/server/work.ts'), import('../src/server/store.ts'), import('../src/server/library.ts'), import('../src/server/settings.ts')])
  const store = new Store(dir), d: Doc = { version: 1, screens: [{ class: 'ScreenGui', id: 's', name: 'Hud', children: [{ class: 'TextLabel', id: 't', name: 'T', props: { Text: 'x' } }] }] }; let sent = '', text = 'x', name = 'T', script: string | undefined, took = false
  const tree = () => ({ c: 'ScreenGui', n: 'Hud', p: {}, t: [], k: [{ c: 'TextLabel', n: name, i: 't', p: { Text: text }, t: [], k: [] }] })
  const sync = new Sync(new Work(store, new Library(dir, () => {}), new Settings(join(dir, 'settings.json'))), { list: async () => [{ id: '1', name: 'Test', playing: false }], run: async (_, code) => { const m = /^local SENT,WAS="([0-9a-f]+)"/m.exec(code); if (m) { sent = m[1]!; took = code.includes('if s then s.Parent=nil end'); return JSON.stringify({ ok: true, added: [], updated: ['Hud'], left: [], kept: 0, version: 0, trees: { s: tree() } }) } return JSON.stringify({ screens: sent ? [{ id: 's', name: 'Hud', sent, tree: tree() }] : [], built: {}, script }) } })
  const found = async () => (await sync.look('Game')).changes.map(c => c.what), undo = () => { store.undo('Game'); sync.followed('Game') }, redo = () => { store.redo('Game'); sync.followed('Game') }
  store.create('Game', d); assert.ok('done' in await sync.send('Game', false)); assert.deepEqual(await found(), [])
  text = 'y'; assert.equal((await sync.bring('Game', 'all')).brought.length, 1); name = 'Title'; await sync.bring('Game', 'all'); assert.deepEqual(await found(), [])
  undo(); assert.deepEqual(await found(), ['Name']); undo(); assert.deepEqual((await found()).sort(), ['Name', 'Text']); assert.ok('trouble' in await sync.send('Game', false), 'it asks first')
  redo(); assert.deepEqual(await found(), ['Name']); redo(); assert.deepEqual(await found(), [])
  undo(); store.edit('Game', [{ op: 'set', id: 't', props: { Rotation: 5 } }]); assert.deepEqual(await found(), ['Name'])
  // A script there shows the same screens as views.
  const { signed } = await import('../src/server/views.ts'), { starter } = await import('../src/core/views.ts'), by = (...names: string[]) => signed(starter('Vide', names.map(name => ({ name, gui: 'Hud', start: 'on' })), 'ReplicatedStorage.Views', 'ReplicatedStorage.Packages.Vide')), views = async () => (await sync.look('Game')).views
  assert.equal(await views(), undefined); script = by('HudView'); assert.deepEqual(await views(), { way: 'Vide', goes: true }); const r = await sync.send('Game', true); assert.ok('done' in r && r.views === 'Vide' && took)
  script += '-- mine'; assert.deepEqual(await views(), { way: 'Vide', goes: false }, 'changed by hand'); const s = await sync.send('Game', true); assert.ok('done' in s && !s.views && !took)
  script = by('HudView', 'OtherView'); assert.equal((await views())!.goes, false, 'it shows more than this file has'); script = by('OtherView'); assert.equal(await views(), undefined)
})
