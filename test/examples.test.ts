import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { find } from '../src/core/agent.ts'
import { index, parse } from '../src/core/edits.ts'
import { EXAMPLES } from '../src/core/examples.ts'
import { toRbxmx } from '../src/core/export.ts'
import { resolved, used } from '../src/core/images.ts'
import { isButton } from '../src/core/model.ts'
import { doc, FOLDER, pictures, preview, start } from '../src/server/examples.ts'
import { Library } from '../src/server/library.ts'
import { Settings } from '../src/server/settings.ts'
import { Store } from '../src/server/store.ts'
import type { Open } from '../src/server/studio.ts'
import { Sync } from '../src/server/sync.ts'
import { Work } from '../src/server/work.ts'

test('each example opens with its images, exports, and says nothing of whoever made it', t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-examples-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const store = new Store(dir), library = new Library(dir, () => {})
  for (const e of EXAMPLES) {
    const d = parse(doc(e.name)), b = find(d, e.press); assert.ok(isButton(b) && b.interaction, `${e.name}: ${e.press} does something`); assert.ok(e.hint)
    const ids = new Set([...index(d).keys()]); for (const { node: n } of index(d).values()) if (n.interaction?.target) assert.ok(ids.has(n.interaction.target), `${e.name}: the target of ${n.name}`)
    assert.ok(preview(e.name).length < 200_000)
    const s = start(e.name, store, library), own = used(s.doc); assert.equal(s.name, e.name); assert.ok(own.length > 5); for (const id of own) assert.ok(library.has(id))
    assert.deepEqual(own, used(d), 'the images keep their ids, so the same one is not there twice')
    const out = resolved(s.doc, () => undefined); assert.equal(out.without.length, own.length); assert.ok(!toRbxmx(out.doc as never).includes('local://'))
  }
  assert.equal(start('Pets', store, library).name, 'Pets 2'); assert.equal(library.list().length, pictures().length, 'every image that comes along is used')
  assert.ok(library.list().every(p => !Object.keys(p.uploads).length)); assert.doesNotMatch(readFileSync(join(FOLDER, 'Images', 'images.json'), 'utf8'), /uploads|user:/)
  assert.throws(() => start('../package', store, library), /no such example/); assert.throws(() => preview('../README'), /no such example/)
})

test('an example goes to Studio without its images only when asked to', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-examples-')), store = new Store(dir), library = new Library(dir, () => {}), sent: string[] = []; t.after(() => { store.flush(); rmSync(dir, { recursive: true, force: true }) })
  const was = process.env.ROBLOX_API_KEY; process.env.ROBLOX_API_KEY = ''; t.after(() => { if (was === undefined) delete process.env.ROBLOX_API_KEY; else process.env.ROBLOX_API_KEY = was })
  const studio = { list: async () => [{ id: '1', name: 'Place', playing: false } as Open], run: async (_: string, code: string) => { sent.push(code); return JSON.stringify(code.includes('ANYWAY') ? { ok: false, replace: ['HUD'], lost: [] } : { screens: [] }) } }
  const sync = new Sync(new Work(store, library, new Settings(join(dir, 'settings.json'))), studio); start('Pets', store, library)
  await assert.rejects(sync.send('Pets', false), /not on Roblox yet: /); assert.equal(sent.filter(s => s.includes('ANYWAY')).length, 0)
  const r = await sync.send('Pets', false, undefined, true); assert.ok('trouble' in r && r.trouble.replace[0] === 'HUD'); const code = sent.at(-1)!; assert.ok(code.includes('PetsGui') && !code.includes('local://'))
})
