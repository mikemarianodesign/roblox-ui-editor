// Questions for the person: on every tab, and once for each place.

import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Page } from '../src/server/page.ts'
import { Settings } from '../src/server/settings.ts'
import { known } from '../src/server/views.ts'

const tab = (page: Page, phone: boolean, id: string) => {
  const got: any[] = [], res = Object.assign(new EventEmitter(), { write: (s: string) => { got.push(JSON.parse(s.slice(6))) } }); page.join(res as any, phone, id)
  return { got, close: () => res.emit('close'), asked: () => got.filter(m => m.type === 'job').map(m => m.id as string), dropped: () => got.filter(m => m.type === 'drop').map(m => m.id as string) }
}

test('a question shows on every tab, and the first answer counts', async () => {
  const page = new Page('here'); await assert.rejects(page.question('approvesync', {}, 5), /Ask the person to open here/)
  const mac = tab(page, false, 'a'), phone = tab(page, true, 'b'), said = page.question('approvesync', { file: 'Shop' }, 5), id = mac.asked()[0]!
  assert.deepEqual(phone.asked(), [id]); const late = tab(page, false, 'c'); assert.deepEqual(late.asked(), [id]); assert.deepEqual(late.got[0], { type: 'asking', ids: [id] })
  page.answer({ id, tab: 'c', error: 'This tab does not know how to do that' })
  page.answer({ id, tab: 'b', value: true }); assert.equal(await said, true)
  for (const t of [mac, phone, late]) assert.deepEqual(t.dropped(), [id])
  assert.throws(() => page.answer({ id, value: false }), /Nobody is waiting/)
  const no = page.question('approve', {}, 5); page.answer({ id: mac.asked()[1]!, value: false }); assert.equal(await no, false)
})

test('a question outlives a reload, and only one tab draws', async () => {
  const page = new Page('here'), one = tab(page, false, 'a'), said = page.question('approvesync', {}, 5), id = one.asked()[0]!
  one.close(); const two = tab(page, false, 'b'); assert.deepEqual(two.asked(), [id]); page.answer({ id, value: true }); assert.equal(await said, true)
  const three = tab(page, true, 'c'), shot = page.ask('shot', {}, 5); assert.equal(three.asked().length, 0); page.answer({ id: two.asked()[1]!, value: 1 }); assert.equal(await shot, 1)
  const bad = page.question('approve', {}, 5), last = three.asked()[0]!; page.answer({ id: last, tab: 'b', error: 'x' }); page.answer({ id: last, tab: 'c', error: 'x' }); await assert.rejects(bad, /^Error: x$/)
})

test('a yes is kept for a place that can be known again', t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-asking-')), path = join(dir, 'settings.json'); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const at = (o: { name: string; place?: string }) => known({ id: 's1', playing: false, ...o })
  assert.deepEqual([at({ name: 'Hats', place: '12' }), at({ name: 'Shop.rbxlx' }), at({ name: 'Place2' })], [{ key: 'place:12', kept: true }, { key: 'file:Shop.rbxlx', kept: true }, { key: 'open:s1', kept: false }])
  const s = new Settings(path); assert.equal(s.let('a'), false); s.remember('a', 'Shop.rbxlx', true); s.remember('b', 'Place2', false)
  assert.deepEqual([s.let('a'), s.let('b'), s.let('toString')], [true, true, false]); assert.deepEqual(s.letIn, ['Shop.rbxlx', 'Place2'])
  const again = new Settings(path); assert.deepEqual([again.let('a'), again.let('b')], [true, false])
  s.set({ syncs: false }); assert.equal(s.let('b'), true, 'another setting changes nothing here'); s.set({ places: {} }); assert.deepEqual([s.let('a'), s.let('b'), new Settings(path).let('a')], [false, false, false])
})
