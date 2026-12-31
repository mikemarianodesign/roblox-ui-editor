// What a player uses: PreferredInput queries, touch controls, and a gamepad's way through a screen.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edits } from '../src/core/agent.ts'
import { apply, parse, type Doc } from '../src/core/edits.ts'
import { toLuau, toRbxmx } from '../src/core/export.ts'
import { first, next, popups, reveal, Selection, stops, touchControls, trouble, type Way } from '../src/core/input.ts'
import { layoutScreen, type Box } from '../src/core/layout.ts'
import { get, type Node } from '../src/core/model.ts'
import { resolve, type View } from '../src/core/resolve.ts'
import { packed } from '../src/core/sheet.ts'

const none = { left: 0, top: 0, right: 0, bottom: 0 }, V: View = { w: 750, h: 400, insets: none }, measure = () => ({ width: 10, ascent: 8, descent: 2 }) as never
const at = (cls: string, id: string, x: number, y: number, w: number, h: number, more: Partial<Node> = {}): Node => ({ class: cls, id, name: id, ...more, props: { Position: [0, x, 0, y], Size: [0, w, 0, h], ...(cls.startsWith('Text') ? { Text: '' } : {}), ...more.props } })
const gui = (id: string, children: Node[], props = {}): Node => ({ class: 'ScreenGui', id, name: id, props: { ScreenInsets: 'None', ...props }, children })
const laid = (...n: Node[]): Box[] => n.map(s => layoutScreen(s, V.w, V.h, none, measure))
const walk = (r: Box[], from: string, ...ways: Way[]) => { const s = stops(r), out = []; for (const w of ways) out.push(from = next(s, from, w)); return out }

test('a query can go by what the player uses', () => {
  let d: Doc = parse({ version: 1, screens: [gui('S', [at('TextLabel', 'Hint', 0, 0, 40, 20)])] })
  d = edits(d, [{ op: 'query', name: 'Pad', PreferredInput: 'Gamepad' }, { op: 'set', id: 'Hint', when: '@Pad', props: { Text: 'A' } }]).doc
  const text = (v: View) => get(resolve(d, v)[0]!.children![0]!, 'Text'); assert.equal(text({ ...V, input: 'Gamepad' }), 'A'); assert.equal(text({ ...V, input: 'Touch' }), ''); assert.equal(text(V), '')
  assert.match(toLuau(d), /Query\("Pad",\{\s*(\["PreferredInput"\]|PreferredInput)\s*=\s*Enum\.PreferredInput\.Gamepad/)
  assert.equal(atob(packed([['PreferredInput', 'Enum.PreferredInput', 'Gamepad']])), '\x01\0\0\0\x0e\0\0\0PreferredInput\x15\x0e\0\0\0PreferredInput\x01\0\0\0', 'as Studio saves it')
  assert.ok(toRbxmx(d).includes(packed([['PreferredInput', 'Enum.PreferredInput', 'Gamepad']])))
  assert.throws(() => apply(d, [{ op: 'query', name: 'Pad', to: { PreferredInput: 'Joystick' } }]), /PreferredInput is KeyboardAndMouse, Gamepad/)
  assert.equal(apply(d, [{ op: 'query', name: 'Pad', to: { PreferredInput: null, MaxSize: [1e5, 500] } }]).queries![0]!.PreferredInput, undefined)
})
test('touch controls are where Studio has them', () => {
  // An iPhone 17 Pro, held sideways: its ScreenGui area is 749 × 323.
  const c = touchControls({ w: 749 + 124, h: 402, insets: { left: 62, right: 62, top: 0, bottom: 21 } })
  assert.deepEqual(c.jump, { x: 62 + 654, y: 58 + 233, w: 70, h: 70 }); assert.deepEqual(c.ring, { x: 62 + 29, y: 58 + 230, w: 74, h: 74 }); assert.ok(Math.abs(c.area.y - 58 - 107.667) < 0.01)
  assert.equal(touchControls({ w: 1180, h: 820, insets: none }).jump.w, 120)
})
test('a gamepad goes from button to button as in Studio', () => {
  const list = at('ScrollingFrame', 'Scr', 200, 20, 200, 150, { props: { CanvasSize: [0, 0, 0, 500] }, children: [1, 2, 3, 4, 5, 6].map(i => at('TextButton', `S${i}`, 10, (i - 1) * 80 + 5, 100, 60)) })
  const r = laid(gui('S', [at('TextButton', 'A', 20, 20, 80, 40), at('TextButton', 'Dead', 20, 80, 80, 40, { props: { Interactable: false } }), at('TextBox', 'Box', 20, 140, 80, 40), at('TextButton', 'B', 20, 200, 80, 40), list, at('ScrollingFrame', 'Empty', 450, 20, 150, 150)]))
  assert.deepEqual(walk(r, 'A', 'Down', 'Down', 'Down', 'Up', 'Up', 'Up', 'Right', 'Down', 'Down', 'Down', 'Down', 'Down', 'Down', 'Right', 'Down', 'Right'), ['Box', 'B', 'B', 'Box', 'A', 'A', 'Scr', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'Empty', 'Box', 'Scr'])
  const s = stops(r), box = r[0]!.children.find(b => b.node.id === 'Scr')!; assert.deepEqual(reveal(box, s.find(x => x.id === 'S3')!), [0, 75]); assert.deepEqual(reveal(box, s.find(x => x.id === 'S1')!), [0, 0])
})
test('a button over another hides it from a gamepad, a Frame does not', () => {
  const row = [at('TextButton', 'A', 20, 20, 80, 40), at('TextButton', 'Under', 200, 20, 80, 40), at('TextButton', 'Beyond', 400, 20, 80, 40)], over = (cls: string) => laid(gui('S', row), gui('T', [at(cls, 'Cover', 150, 0, 150, 100, { props: { Active: true, Selectable: false } })]))
  assert.deepEqual(walk(over('Frame'), 'A', 'Right'), ['Under']); assert.deepEqual(walk(over('TextButton'), 'A', 'Right'), ['Beyond'])
})
test('a popup takes the selection, keeps it and gives it back', () => {
  const open = (on: boolean) => laid(...[gui('Hud', [at('TextButton', 'Other', 300, 20, 80, 40), at('TextButton', 'Shop', 20, 20, 80, 40, { interaction: { does: 'Open', target: 'Win' } })]), gui('W', on ? [at('Frame', 'Win', 100, 100, 300, 200, { children: [at('TextButton', 'Buy', 20, 100, 80, 40), at('TextButton', 'Close', 200, 10, 40, 40, { interaction: { does: 'Close', target: 'Win' } })] })] : [])])
  const s = new Selection(), w = popups(open(true).map(b => b.node)); assert.deepEqual([...w], ['Win'])
  s.settle(stops(open(false)), () => false, w); s.at = 'Shop'; s.settle(stops(open(true)), () => true, w); assert.equal(s.at, 'Close', 'the highest one')
  assert.deepEqual(walk(open(true), 'Buy', 'Left', 'Up', 'Right'), ['Buy', 'Close', 'Close'])
  s.at = 'Close'; s.settle(stops(open(false)), () => false, w); assert.equal(s.at, 'Shop')
  assert.equal(first(stops(open(false))), 'Shop')
})
test('the check knows of thumbs and gamepads', () => {
  const c = touchControls(V), r = laid(gui('S', [at('TextButton', 'Low', c.jump.x, c.jump.y, 50, 50), at('TextButton', 'Fine', 300, 100, 80, 40)]))
  assert.deepEqual(trouble(r, V, 'Touch').map(x => x.split(':')[0]), ['Low #Low']); assert.deepEqual(trouble(r, V, 'KeyboardAndMouse'), [])
  const b = laid(gui('S', [at('TextButton', 'Back', 0, 0, 750, 400), at('TextButton', 'Ok', 100, 80, 80, 40)])); assert.match(trouble(b, V, 'Gamepad').join(), /Back #Back: a gamepad selects it, though it fills the screen/)
})
test('what is behind an open popup is not missed', () => {
  const pop = laid(gui('Hud', [at('TextButton', 'Shop', 20, 20, 80, 40, { interaction: { does: 'Open', target: 'Win' } }), at('Frame', 'Win', 200, 100, 300, 200, { children: [at('TextButton', 'X', 20, 20, 80, 40)] })]))
  assert.deepEqual(trouble(pop, V, 'Gamepad'), [])
})
test('the script of a popup is told that it is one', () => {
  const d = parse({ version: 1, screens: [gui('Hud', [at('TextButton', 'Shop', 0, 0, 50, 50, { interaction: { does: 'Open', target: 'Win' } }), at('Frame', 'Win', 0, 0, 50, 50, { props: { Visible: false }, children: [at('TextButton', 'X', 0, 0, 20, 20, { interaction: { does: 'Close', target: 'Win' } })] })])] })
  assert.match(toLuau(d), /popup = true, closes = true/)
})
