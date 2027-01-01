import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Library } from '../src/server/library.ts'
import { encode } from '../src/server/png.ts'
import { Uploads } from '../src/server/uploads.ts'

test('what one project uploaded, every project has', t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-uploads-')), path = join(dir, 'uploads.json'), png = encode({ w: 2, h: 2, px: new Uint8Array(16).fill(255) } as any), list = (p: string) => JSON.parse(readFileSync(join(dir, p, 'Images', 'images.json'), 'utf8'))[0]; t.after(() => rmSync(dir, { recursive: true, force: true }))
  const all = new Uploads(path), a = new Library(join(dir, 'a'), () => {}, all), b = new Library(join(dir, 'b'), () => {}, all), id = a.add('Sword', png).id; b.stale()
  a.uploaded(id, 'user:1', { id: '11', at: 5, state: 'Reviewing' }); assert.equal(b.stale(), true); assert.equal(b.stale(), false); assert.equal(b.add('Another name', png).uploads['user:1']!.id, '11')
  assert.deepEqual(list('b').uploads, {}, 'not in its list until it is used'); b.judged(id, 'user:1', { id: '11', at: 5, state: 'Approved' }); assert.deepEqual(list('b').uploads, {}); assert.equal(a.get(id).uploads['user:1']!.state, 'Approved')
  b.keep(id, 'user:1'); assert.equal(list('b').uploads['user:1'].id, '11'); assert.equal(b.get(id).uploads['group:2'], undefined, 'another owner has to upload it')
  // A project's own upload goes before that of another one, and a name or a slice never lands in the wrong list.
  b.uploaded(id, 'group:2', { id: '22', at: 6 }); assert.deepEqual(Object.keys(a.get(id).uploads), ['group:2', 'user:1']); a.rename(id, 'Blade'); assert.equal(list('a').uploads['group:2'], undefined); assert.equal(b.get(id).name, 'Another name')
  // The shared list can be lost, and is made again from the projects.
  writeFileSync(path, 'broken'); const again = new Uploads(path); assert.deepEqual(again.of(id), {}); new Library(join(dir, 'a'), () => {}, again); new Library(join(dir, 'b'), () => {}, again); assert.deepEqual(Object.keys(again.of(id)).sort(), ['group:2', 'user:1'])
  mkdirSync(join(dir, 'c', 'Images'), { recursive: true }); writeFileSync(join(dir, 'c', 'Images', 'images.json'), JSON.stringify([{ id: 'abcdefabcdef', name: 'x', ext: 'png', uploads: { 'user:1': { id: '1"x', at: 1 }, me: { id: '3', at: 1 } } }])); new Library(join(dir, 'c'), () => {}, again); assert.deepEqual(again.of('abcdefabcdef'), {})
})
