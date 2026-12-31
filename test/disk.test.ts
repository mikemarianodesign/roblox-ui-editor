// Files that Git writes while the editor has them open.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Doc } from '../src/core/edits.ts'
import { Library } from '../src/server/library.ts'
import { Store } from '../src/server/store.ts'

const doc = (Text: string): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', id: 's', name: 'S', children: [{ class: 'TextLabel', id: 't', name: 'T', props: { Text } }, { class: 'Frame', id: 'f', name: 'F' }] }] })
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms)), of = (d: Doc) => d.screens[0]!.children![0]!.props!.Text, turn = [{ op: 'set' as const, id: 'f', props: { Rotation: 5 } }]
function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-disk-')), store = new Store(dir), said: string[] = [], told: string[] = [], path = join(dir, 'Game.rbxui.json'); t.after(() => { store.flush(); rmSync(dir, { recursive: true, force: true }) })
  store.create('Game', doc('mine')); store.read('Game'); store.listen(e => { told.push(e.type); if (e.type === 'said') said.push(e.text) })
  return { dir, store, said, told, path, theirs: (text: string) => { writeFileSync(`${path}.git`, text); renameSync(`${path}.git`, path) }, saved: () => JSON.parse(readFileSync(path, 'utf8')) as Doc }
}

test('an edit after a pull goes on top of what came in, and undo does not take that back', t => {
  const { store, said, theirs, saved } = setup(t); store.edit('Game', turn); store.flush(); theirs(JSON.stringify(doc('theirs')))
  const s = store.edit('Game', turn); assert.equal(of(s.doc), 'theirs'); assert.equal(s.doc.screens[0]!.children![1]!.props!.Rotation, 5); store.flush(); assert.equal(of(saved()), 'theirs'); assert.match(said[0]!, /changed on disk/)
  store.undo('Game'); assert.equal(of(store.undo('Game').doc), 'theirs')
})
test('what was not written yet is kept as a file of its own', t => {
  const { store, said, theirs, saved } = setup(t); store.edit('Game', turn); theirs(JSON.stringify(doc('theirs'))); store.flush()
  assert.equal(of(saved()), 'theirs'); assert.equal(store.read('Game (mine)').doc.screens[0]!.children![1]!.props!.Rotation, 5); assert.match(said[0]!, /Game \(mine\)/)
})
test('nothing is written over a merge conflict, and it goes on once that is solved', t => {
  const { store, theirs, path } = setup(t), bad = '{\n<<<<<<< HEAD\n "a": 1\n=======\n "a": 2\n>>>>>>> x\n}'; theirs(bad)
  assert.throws(() => store.edit('Game', turn), /merge conflict/); assert.throws(() => store.undo('Game'), /merge conflict/); store.flush(); assert.equal(readFileSync(path, 'utf8'), bad); assert.throws(() => new Store(join(path, '..')).read('Game'), /merge conflict/)
  theirs(JSON.stringify(doc('solved'))); assert.equal(of(store.edit('Game', turn).doc), 'solved')
})
test('its own writing is not taken for someone else’s', async t => {
  const { store, said } = setup(t); store.edit('Game', turn); store.flush(); store.edit('Game', turn); store.flush(); store.rename('Game', 'Best'); store.edit('Best', turn); assert.deepEqual(said, []); assert.equal(store.read('Best').canUndo, true)
})
test('it looks by itself: changes, new files and files that are gone', async t => {
  const { store, dir, told, theirs, path } = setup(t); store.watch(); await wait(300); told.length = 0; theirs(JSON.stringify(doc('theirs')))
  const until = async (f: () => boolean) => { for (let i = 0; i < 60 && !f(); i++) await wait(50); assert.ok(f(), told.join()) }; await until(() => told.includes('doc')); assert.equal(of(store.read('Game').doc), 'theirs')
  told.length = 0; writeFileSync(join(dir, 'New.rbxui.json'), JSON.stringify(doc('new'))); await until(() => told.includes('files')); unlinkSync(path); await until(() => told.includes('gone')); assert.throws(() => store.read('Game'), /no file/)
})
test('the list of images is read again too', t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-disk-')); t.after(() => rmSync(dir, { recursive: true, force: true })); const one = new Library(dir, () => {}), svg = readFileSync(new URL('../examples/Images/images.json', import.meta.url), 'utf8'), first = JSON.parse(svg)[0], index = join(dir, 'Images', 'images.json')
  one.adopt(first, Buffer.from('x')); assert.equal(one.stale(), false); writeFileSync(index, JSON.stringify([{ ...first, name: 'Theirs' }], null, 1)); assert.equal(one.stale(), true); assert.equal(one.get(first.id).name, 'Theirs')
  writeFileSync(index, '[\n<<<<<<< HEAD\n]'); assert.throws(() => one.rename(first.id, 'x'), /merge conflict/); assert.match(readFileSync(index, 'utf8'), /<<<<<<</)
})
