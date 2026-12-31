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
import { GUIDE } from '../src/server/instructions.ts'
import { DEVICES } from '../src/core/devices.ts'
import { review, topbar } from '../src/core/review.ts'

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
  const now = (on: boolean) => [stops(open(on)), () => on, w, open(on).map(b => b.node)] as const
  s.settle(...now(false)); s.at = 'Shop'; s.settle(...now(true)); assert.equal(s.at, 'Buy', 'the first that does not close it')
  assert.deepEqual(walk(open(true), 'Buy', 'Left', 'Up', 'Right'), ['Buy', 'Close', 'Close'])
  s.at = 'Close'; s.settle(...now(false)); assert.equal(s.at, 'Shop')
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

const phone = DEVICES.find(d => d.id === 'iphone_16_pro')!, held = { kind: phone.kind, w: phone.w, h: phone.h, insets: phone.land, input: 'Touch' as const }
const on = (...n: Node[]) => n.map(s => layoutScreen(s, held.w, held.h, held.insets, measure)), look = (...n: Node[]) => review(on(...n), held, () => ({ w: 100, h: 100 }))
test('counters and bars do not belong under the thumbs either', () => {
  const hud = (y: number, props = {}) => gui('Hud', [at('Frame', 'Coins', 20, y, 100, 40, { children: [at('TextLabel', 'N', 0, 0, 100, 40, { props: { Text: '120' } })] })], { ScreenInsets: 'CoreUISafeInsets', ...props })
  assert.match(look(hud(280)).join('|'), /^Coins #Coins: it is where the thumbstick is/); assert.deepEqual(look(hud(100)), [])
  assert.deepEqual(look(hud(280, { DisplayOrder: 10 })), [], 'a window may lie over them')
  assert.deepEqual(look(gui('Hud', [at('Frame', 'Group', 0, 200, 300, 144, { props: { BackgroundTransparency: 1 } })], { ScreenInsets: 'CoreUISafeInsets' })), [], 'an empty frame is not seen')
})
test('the top bar: what sticks out of it, and what could go in it', () => {
  const top = (h: number) => gui('Top', [at('Frame', 'Pill', 10, 12, 120, h)], { ScreenInsets: 'TopbarSafeInsets' }), hud = gui('Hud', [at('Frame', 'Coins', 600, 8, 120, 40), at('Frame', 'Quest', 520, 60, 200, 90)], { ScreenInsets: 'CoreUISafeInsets' })
  assert.deepEqual(look(top(44)), []); assert.match(look(top(80)).join('|'), /^Pill #Pill: it sticks out of the top bar, which has 586 × 58 here/)
  assert.match(topbar(on(hud), held)!, /free here, 586 × 58 .* Coins #Coins could go/); assert.equal(topbar(on(top(44), hud), held), null); assert.equal(topbar(on(hud), { ...held, kind: 'Computer' }), null)
})
test('the top bar the guide shows can be used as it is', () => {
  const said = /ScreenGui of its own: (\{"op".*?\}\]\}\]\}\})\. /.exec(GUIDE.layout)![1]!, d = edits(parse({ version: 1, screens: [] }), [JSON.parse(said), { op: 'add', in: 'Row', node: { class: 'Frame', name: 'Coins', props: { Size: [0, 110, 0, 40] } } }]).doc
  const b = layoutScreen(resolve(d, held)[0]!, held.w, held.h, held.insets, measure).children[0]!.children[0]!; assert.deepEqual([b.x, b.y, b.w, b.h], [62 + 750 - 12 - 110, 14, 110, 40])
})

test('a button that shrinks its own tap area is pointed out, through resolve; one with a Face is not', () => {
  const shrink = { class: 'UIScale', when: { ':Press': { Scale: 0.95 } } }, button = { class: 'TextButton', props: { Text: 'Buy', Size: [0, 120, 0, 50], Position: [0, 300, 0, 100] } }
  const seen = (kids: object[]) => look(...resolve(edits(parse({ version: 1, screens: [] }), [{ op: 'add', node: { class: 'ScreenGui', name: 'S', children: [{ ...button, name: 'Buy', children: kids }] } } as any]).doc, held)).filter(s => s.includes('UIScale'))
  assert.equal(seen([shrink]).length, 1)
  assert.equal(seen([{ class: 'UIScale', when: { ':Hover': { Scale: 1.06 } } }]).length, 0)
  assert.equal(seen([{ class: 'Frame', name: 'Face', props: { Size: [1, 0, 1, 0] }, children: [shrink] }]).length, 0)
})
test('a shrink that a style gives is pointed out too', () => {
  const d = edits(parse({ version: 1, screens: [] }), [{ op: 'add', to: 'styles', node: { class: 'TextButton', name: 'Soft', children: [{ class: 'UIScale', when: { ':Press': { Scale: 0.95 } } }] } }, { op: 'add', node: { class: 'ScreenGui', name: 'S', children: [{ class: 'TextButton', name: 'Buy', styles: ['Soft'], props: { Text: 'Buy', Size: [0, 120, 0, 50], Position: [0, 300, 0, 100] } }] } }] as any).doc
  assert.match(look(...resolve(d, held)).join('|'), /Buy .*UIScale shrinks it/)
})

test('what is in the top bar lines up with Roblox’s own buttons', () => {
  const bar = (y: number): Node => ({ class: 'ScreenGui', id: 'tb', name: 'TopBar', props: { ScreenInsets: 'TopbarSafeInsets' }, children: [{ class: 'TextButton', id: 'gear', name: 'Gear', props: { Size: [0, 44, 0, 44], Position: [0, 0, 0, y], Text: '' } }] })
  assert.ok(look(bar(7)).some(p => p.includes('5 px higher than Roblox')), look(bar(7)).join()); assert.ok(!look(bar(12)).some(p => p.includes('than Roblox')))
})

test('a list with ScrollingEnabled off has no bars', () => {
  const list = (on: boolean): Node => ({ class: 'ScreenGui', id: 'g', children: [{ class: 'ScrollingFrame', id: 'l', props: { Size: [0, 100, 0, 100], CanvasSize: [0, 0, 0, 400], ScrollingEnabled: on } }] })
  assert.deepEqual([true, false].map(x => on(list(x))[0]!.children[0]!.canvas!.v), [true, false])
})
