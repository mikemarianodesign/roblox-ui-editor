import assert from 'node:assert/strict'
import { test } from 'node:test'
import { centered } from '../src/core/anchor.ts'
import { apply, index, type Doc, type Edit } from '../src/core/edits.ts'

const doc = (): Doc => ({ version: 1, queries: [{ name: 'Short', MaxSize: [100000, 500] }], screens: [{ class: 'ScreenGui', id: 's', name: 'S', children: [
  { class: 'TextButton', id: 'b', name: 'B', props: { Size: [0, 200, 0.5, 40], Position: [1, -210, 0, 10] }, when: { '@Short': { Size: [0, 100, 0, 20] } } }, { class: 'TextButton', id: 'r', name: 'R', props: { AnchorPoint: [1, 0], Size: [0, 100, 0, 50], Position: [1, 0, 0, 0] } }, { class: 'TextButton', id: 'a', name: 'A', props: { Size: [1, 0, 1, 0] }, children: [{ class: 'UIAspectRatioConstraint', id: 'ar' }] }] }] })
const go = (d: Doc, ...e: Edit[]) => { const c = centered(d, e); return { d: apply(d, c.edits), skipped: c.skipped } }, at = (d: Doc, id: string) => index(d).get(id)!.node

test('a first hover or press state centers the AnchorPoint and nothing moves', () => {
  let { d } = go(doc(), { op: 'add', parent: 'b', node: { class: 'UIScale', id: 'u', when: { ':Press': { Scale: 0.95 } } } }); assert.deepEqual(at(d, 'b').props, { Size: [0, 200, 0.5, 40], Position: [1, -110, 0.25, 30], AnchorPoint: [0.5, 0.5] }); assert.deepEqual(at(d, 'b').when, { '@Short': { Size: [0, 100, 0, 20], Position: [1, -160, 0, 20] } })
  d = go(doc(), { op: 'set', id: 'r', when: ':Hover', props: { Position: [1, 0, 0, -4] } }).d; assert.deepEqual([at(d, 'r').props!.Position, at(d, 'r').when], [[1, -50, 0, 25], { ':Hover': { Position: [1, -50, 0, 21] } }])
})
test('one that was chosen, or that depends on the screen, is left', () => {
  const p: Edit = { op: 'set', id: 'b', when: ':Press', props: { BackgroundTransparency: 0.2 } }
  assert.equal(at(go(doc(), p, { op: 'set', id: 'b', props: { AnchorPoint: [0, 1] } }).d, 'b').props!.Position!.toString(), '1,-210,0,10')
  const once = go(doc(), p).d, back = apply(once, [{ op: 'set', id: 'b', props: { AnchorPoint: [0, 0] } }]); assert.deepEqual(at(go(back, { op: 'set', id: 'b', when: ':Hover', props: { BackgroundTransparency: 0.1 } }).d, 'b').props!.AnchorPoint, [0, 0], 'only the first time')
  const r = go(doc(), { op: 'set', id: 'a', when: ':Press', props: { BackgroundTransparency: 0.2 } }); assert.deepEqual([r.skipped, at(r.d, 'a').props!.AnchorPoint], [['A'], undefined])
})
test('from a style, and for each instance of a component', () => {
  const d: Doc = { ...doc(), styles: [{ class: 'TextButton', id: 'st', name: 'Main', when: { ':Hover': { TextSize: 30 } } }], components: [{ class: 'TextButton', id: 'c', name: 'C', props: { Size: [0, 60, 0, 20], AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0] } }] }
  d.screens[0]!.children!.push({ class: 'TextButton', id: 'i', name: 'I', component: 'c', props: { AnchorPoint: [0, 0], Position: [0, 5, 0, 5] } })
  assert.deepEqual(at(go(d, { op: 'set', id: 'r', styles: ['st'] }).d, 'r').props!.AnchorPoint, [0.5, 0.5]); assert.deepEqual(at(go(d, { op: 'set', id: 'c', when: ':Press', props: { TextSize: 5 } }).d, 'i').props, { AnchorPoint: [0.5, 0.5], Position: [0, 35, 0, 15] })
})
