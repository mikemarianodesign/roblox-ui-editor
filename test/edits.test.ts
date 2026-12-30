import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply, blank, index, parse, reorder, shown, type Doc, type Edit } from '../src/core/edits.ts'
import { DEVICES } from '../src/core/devices.ts'
import { layoutScreen, wrapLines, type Box } from '../src/core/layout.ts'
import { CLASSES, DEFAULTS, valid, type Node, type Value } from '../src/core/model.ts'
import { toRbxmx } from '../src/core/export.ts'
import { Store } from '../src/server/store.ts'

const doc = (children: Node[]): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', name: 'S', id: 's', children }] })
const f = (id: string, children: Node[] = [], props: Record<string, Value> = {}): Node => ({ class: 'Frame', name: id, id, props, children })
const at = (d: Doc, id: string) => index(d).get(id)!

test('edits change a copy, and all or none are made', () => {
  const d = doc([f('a'), f('b')]), was = JSON.stringify(d)
  const n = apply(d, [{ op: 'set', id: 'a', props: { Visible: false }, name: 'A' }, { op: 'move', id: 'b', parent: 'a' }, { op: 'add', parent: 'b', node: { class: 'TextLabel' } }])
  assert.equal(JSON.stringify(d), was)
  assert.equal(at(n, 'b').parent!.id, 'a'); assert.equal(at(n, 'a').node.name, 'A'); assert.ok(at(n, 'b').node.children![0]!.id)
  assert.throws(() => apply(d, [{ op: 'delete', id: 'a' }, { op: 'set', id: 'nope', name: 'x' }]), /no element/)
  assert.throws(() => apply(d, [{ op: 'set', id: 'a', props: { Size: [1, 2] } }]), /not a UDim2/)
  assert.throws(() => apply(d, [{ op: 'set', id: 'a', props: { constructor: 1 } }]), /has no constructor/)
  assert.throws(() => apply(doc([f('a', [f('b')])]), [{ op: 'move', id: 'a', parent: 'b' }]), /inside itself/)
  assert.throws(() => apply(d, [{ op: 'add', parent: null, node: { class: 'Frame' } }]), /at the top/)
  assert.throws(() => apply(d, [{ op: 'add', parent: 'a', node: { class: 'Frame', id: 'b' } }]), /taken/)
  assert.throws(() => apply(apply(d, [{ op: 'add', parent: 'a', node: { class: 'UICorner' } }]), [{ op: 'add', parent: 'a', node: { class: 'UICorner' } }]), /already has/)
})
test('a layout is put in order by number, anything else by place', () => {
  const list: Node = { class: 'UIListLayout', id: 'l', props: { SortOrder: 'LayoutOrder' } }
  let d = doc([f('p', [list, f('a', [], { LayoutOrder: 1 }), f('b', [], { LayoutOrder: 2 }), f('c', [], { LayoutOrder: 3 })])])
  d = apply(d, reorder(d, ['c'], at(d, 'p').node, 'a'))
  assert.deepEqual(shown(at(d, 'p').node).map(n => [n.id, n.props!.LayoutOrder]), [['c', 1], ['a', 2], ['b', 3]])
  assert.equal(at(d, 'l').index, 0)
  let e = doc([f('a'), f('b'), f('c')]); e = apply(e, reorder(e, ['a'], e.screens[0]!, null))
  assert.deepEqual(e.screens[0]!.children!.map(n => n.id), ['b', 'c', 'a'])
})
test('every default is a value its property can have', () => {
  for (const [c, kinds] of Object.entries(CLASSES)) for (const [k, kind] of Object.entries(kinds)) assert.ok(valid(kind, DEFAULTS[c]![k]), `${c}.${k} = ${JSON.stringify(DEFAULTS[c]![k])}`)
})
test('scrolling frames size their canvas as Studio does', () => {
  const m = (t: string, _f: any, _s: number, w?: number) => wrapLines(t, s => s.length * 10, w)
  const box = (props: Record<string, Value>, kids: Node[]) => { const s = f('s', kids, { Size: [0, 200, 0, 100], ...props }); s.class = 'ScrollingFrame'; const b = layoutScreen({ class: 'ScreenGui', props: { ScreenInsets: 'None' }, children: [s] }, 1000, 732, DEVICES[2]!.land, m).children[0]!; return [b.canvas!.w, b.canvas!.h, ...b.children.slice(0, 1).flatMap((c: Box) => [c.x, c.y, c.w, c.h])] }
  const half = f('c', [], { Position: [0.5, 0, 0.5, 0], Size: [0.5, 0, 0.5, 0] })
  // All of these were read from Studio with spike/insets.ts.
  assert.deepEqual(box({ CanvasSize: [0, 0, 0, 0] }, [half]), [200, 100, 100, 50, 100, 50])
  assert.deepEqual(box({}, [half]), [200, 1464, 100, 732, 100, 732])
  assert.deepEqual(box({ CanvasSize: [0, 0, 0, 300], CanvasPosition: [0, 40] }, [half]), [200, 300, 100, 110, 100, 150])
  assert.deepEqual(box({ CanvasSize: [0, 0, 0, 300], VerticalScrollBarInset: 'ScrollBar' }, [half]), [188, 300, 94, 150, 94, 150])
  assert.deepEqual(box({ CanvasSize: [0, 0, 0, 0], VerticalScrollBarInset: 'Always' }, [half]), [188, 100, 94, 50, 94, 50])
  const tall = f('a', [], { Size: [1, 0, 0, 120], LayoutOrder: 1 })
  assert.deepEqual(box({ CanvasSize: [0, 0, 0, 0], AutomaticCanvasSize: 'Y' }, [{ class: 'UIListLayout', props: { Padding: [0, 10] } }, { class: 'UIPadding', props: { PaddingTop: [0, 8], PaddingBottom: [0, 8], PaddingRight: [0, 12] } }, tall, { ...tall, id: 'b' }]), [200, 266, 0, 8, 188, 120])
  assert.deepEqual(box({ CanvasSize: [0, 0, 0, 300] }, [{ class: 'UIPadding', props: { PaddingTop: [0.1, 0] } }, half]), [200, 300, 100, 165, 100, 135])
})
test('a screen keeps clear of what its ScreenInsets say', () => {
  const p = DEVICES[0]!, r = (how: string) => { const b = layoutScreen({ class: 'ScreenGui', props: { ScreenInsets: how }, children: [f('a', [], { Size: [1, 0, 1, 0] })] }, p.w, p.h, p.land, () => []); return [[b.x, b.y, b.w, b.h], b.children[0]!.bleed?.w] }
  assert.deepEqual(r('None'), [[0, 0, 874, 402], undefined]); assert.deepEqual(r('DeviceSafeInsets'), [[62, 0, 750, 402], 874])
  assert.deepEqual(r('CoreUISafeInsets'), [[62, 58, 750, 344], undefined]); assert.deepEqual(r('TopbarSafeInsets'), [[226, 0, 586, 58], undefined])
})
test('files are kept, undone, renamed and trashed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-')), s = new Store(dir)
  try {
    const a = s.create('Shop'), id = a.doc.screens[0]!.id!, add: Edit[] = [{ op: 'add', parent: id, node: f('x') }]
    assert.equal(s.create('Shop').name, 'Shop 2')
    assert.ok(s.edit('Shop', add).canUndo); assert.equal(s.undo('Shop').doc.screens[0]!.children?.length ?? 0, 0); assert.equal(s.redo('Shop').doc.screens[0]!.children!.length, 1)
    s.flush(); assert.equal(new Store(dir).read('Shop').doc.screens[0]!.children!.length, 1)
    s.rename('Shop', 'Store'); assert.throws(() => s.read('Shop'), /no file/); assert.ok(s.undo('Store').canRedo)
    assert.throws(() => s.rename('Store', 'Shop 2'), /already/); assert.throws(() => s.create('../x'), /not a name/); assert.throws(() => s.read('..'), /not a name/)
    s.trash('Store'); assert.deepEqual(s.list().map(x => x.name), ['Shop 2']); assert.equal(readdirSync(join(dir, 'Trash')).length, 1)
    assert.ok(JSON.parse(readFileSync(join(dir, 'Shop 2.rbxui.json'), 'utf8')).screens)
  } finally { rmSync(dir, { recursive: true }) }
})
test('what only the editor uses stays out of an export', () => {
  const d = blank(); d.screens[0]!.children = [{ ...f('secretid'), name: 'A', locked: true }]
  assert.ok(!/secretid|locked/.test(toRbxmx(d.screens))); assert.throws(() => parse({ version: 1, screens: [f('a')] }), /at the top/)
})
