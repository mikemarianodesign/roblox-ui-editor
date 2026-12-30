import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, type Doc } from '../src/core/edits.ts'
import { compile } from '../src/core/sheet.ts'
import { based, changes, standing, type Dump, type Sent } from '../src/core/studio.ts'

const doc = (): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', id: 's', name: 'S', children: [{ class: 'Frame', id: 'a', name: 'Row', props: { ZIndex: 2 } }, { class: 'Frame', id: 'b', name: 'Row', props: { ZIndex: 3 } }, { class: 'TextLabel', id: 't', name: 'T', props: { Text: 'x' } }] }] })
const f = (n: string, z: number, k: Dump[] = []): Dump => ({ c: 'Frame', n, p: { ZIndex: z }, t: [], k }), label = (n: string, text: string): Dump => ({ c: 'TextLabel', n, p: { Text: text }, t: [], k: [] }), top = (...k: Dump[]): Dump => ({ c: 'ScreenGui', n: 'S', p: {}, t: [], k })
const sent = (d = doc()): Sent => ({ doc: d, base: { s: based(top(f('Row', 2), f('Row', 3), label('T', 'x')), compile(d)[0]!) } }), brief = (x: ReturnType<typeof changes>) => x.map(c => `${c.who} ${c.what}${c.no ? ' no' : ''}`)

test('nothing changed, nothing found; the first of two alike deleted is that one', () => {
  assert.deepEqual(changes(doc(), sent(), 's', top(f('Row', 2), f('Row', 3), label('T', 'x'))), [])
  const c = changes(doc(), sent(), 's', top(f('Row', 3), label('T', 'x'))); assert.deepEqual(c.map(x => x.edits), [[{ op: 'delete', id: 'a' }]]); assert.deepEqual(standing(sent().base.s!, top(f('Row', 3))), { '': ['s'], Row: ['b'] })
})
test('what was brought in is not found again', () => {
  const s = sent(), now = top(f('Row', 2), f('Row', 3, [label('T', 'y')]), f('New', 1)), c = changes(doc(), s, 's', now); assert.deepEqual(brief(c).sort(), ['S › New Added Frame', 'S › Row › T Text', 'S › T Parent']); const d = c.reduce((d, x) => apply(d, x.edits), doc()); c.forEach(x => x.take.forEach(t => t())); assert.deepEqual(changes(d, s, 's', now), [])
  assert.equal(d.screens[0]!.children![1]!.children![0]!.props!.Text, 'y')
})
test('changed here too, the same here, and gone here', () => {
  const now = top(f('Row', 2), f('Row', 3), label('T', 'y')), cur = (text: string) => apply(doc(), [{ op: 'set', id: 't', props: { Text: text } }])
  assert.equal(changes(cur('z'), sent(), 's', now)[0]!.here, 'z'); assert.deepEqual(changes(cur('y'), sent(), 's', now), []); assert.match(changes(apply(doc(), [{ op: 'delete', id: 't' }]), sent(), 's', now)[0]!.no!, /not in the file/)
})
