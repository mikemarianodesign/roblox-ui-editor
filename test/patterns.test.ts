// Menus that collapse, and shortcuts for a gamepad with their hints: as edits, while playing, and in the script.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edits, outline } from '../src/core/agent.ts'
import { componentize, inside } from '../src/core/components.ts'
import { apply, index, parse, type Doc } from '../src/core/edits.ts'
import { toRbxmx } from '../src/core/export.ts'
import { modals, stops, trouble } from '../src/core/input.ts'
import { layoutScreen } from '../src/core/layout.ts'
import { all, Player, shows } from '../src/core/live.ts'
import { glyph, type Node } from '../src/core/model.ts'
import { resolve, type View } from '../src/core/resolve.ts'

const none = { left: 0, top: 0, right: 0, bottom: 0 }, WIDE: View = { w: 1200, h: 700, insets: none }, TALL: View = { w: 400, h: 800, insets: none, input: 'Touch' }
const btn = (name: string, y: number, more: Partial<Node> = {}): Node => ({ class: 'TextButton', id: name, name, ...more, props: { Text: name, Size: [0, 100, 0, 44], Position: [0, 0, 0, y], BackgroundColor3: '#335fff', ...more.props } })
const base = (): Doc => parse({ version: 1, screens: [
  { class: 'ScreenGui', id: 'HUD', name: 'HUD', children: [{ class: 'Frame', id: 'Menu', name: 'Menu', props: { AnchorPoint: [0, 0.5], Position: [0, 12, 0.5, 0], Size: [0, 100, 0, 150] }, children: [btn('ShopBtn', 0, { interaction: { does: 'OpenClose', target: 'Shop' } }), btn('Pets', 50)] }, btn('Other', 400, { props: { Position: [0, 300, 0, 400] } })] },
  { class: 'ScreenGui', id: 'ShopGui', name: 'ShopGui', props: { DisplayOrder: 10 }, children: [{ class: 'Frame', id: 'Shop', name: 'Shop', props: { Visible: false, Position: [0, 200, 0, 100], Size: [0, 400, 0, 300] }, children: [btn('Close', 0, { interaction: { does: 'Close', target: 'Shop' } }), btn('Buy', 50)] }] }] })
const playing = (d: Doc, v: () => View) => new Player(live => resolve(d, v(), undefined, live)), at = (t: Node[], id: string) => [...all(t)].find(x => x.n.id === id)!.n

test('a menu becomes one button on narrow screens, and closes by itself', () => {
  const r = edits(base(), [{ op: 'collapse', id: 'Menu' }]), d = r.doc, button = r.made[0]!.id; let v = TALL
  assert.deepEqual(d.queries, [{ name: 'Narrow', MaxSize: [600, 100000] }])
  const on = (t: Node[]) => [shows(at(t, button)), shows(at(t, 'Menu'))]
  assert.deepEqual(on(resolve(d, WIDE)), [false, true]); assert.deepEqual(on(resolve(d, TALL)), [true, false])
  const p = playing(d, () => v); p.press(button, 1); let f = p.frame(5); assert.deepEqual(on(f.trees), [true, true]); assert.equal(p.menus().length, 1)
  p.press('ShopBtn', 6); f = p.frame(9); assert.deepEqual(on(f.trees), [true, false], 'used, so closed'); assert.ok(shows(at(f.trees, 'Shop')))
  p.press('Close', 10); p.press(button, 11); p.frame(12); v = WIDE; p.settle(); assert.deepEqual(on(p.frame(13).trees), [false, true])
  v = TALL; p.settle(); assert.deepEqual(on(p.frame(14).trees), [true, false], 'turned back, it is closed')
  assert.throws(() => edits(d, [{ op: 'collapse', id: 'Menu' }]), /already has a menu button/); assert.throws(() => edits(d, [{ op: 'collapse', id: 'Other' }]), /holds a group/)
})
test('a menu that shows because there is room does not keep the gamepad', () => {
  const d = edits(base(), [{ op: 'collapse', id: 'Menu' }]).doc, t = resolve(d, { ...WIDE, input: 'Gamepad' }), boxes = t.map(s => layoutScreen(s, 1200, 700, none, () => ({ width: 10, ascent: 8, descent: 2 }) as never))
  assert.ok(!modals(t).has('Menu')); assert.ok(modals(t).has('Shop')); assert.ok(modals(resolve(d, TALL)).has('Menu')); assert.equal(stops(boxes).find(s => s.id === 'Pets')!.window, null); assert.deepEqual(trouble(boxes, WIDE, 'Gamepad'), [])
})
test('a shortcut uses its button, only where that can be used', () => {
  const d = edits(base(), [{ op: 'hint', id: 'ShopBtn', key: 'ButtonY' }, { op: 'hint', id: 'Close', key: 'ButtonB' }, { op: 'hint', id: 'Buy', key: 'ButtonX' }, { op: 'set', id: 'Other', shortcut: 'ButtonX' }]).doc, p = playing(d, () => WIDE)
  const h = inside(index(d).get('ShopBtn')!.node).find(c => c.class === 'ImageLabel')!; assert.equal(h.props!.Image, glyph('ButtonY')); assert.equal(d.queries!.length, 1)
  assert.ok(!shows(at(resolve(d, WIDE), h.id!))); assert.ok(shows(at(resolve(d, { ...WIDE, input: 'Gamepad' }), h.id!)))
  assert.equal(p.shortcut('ButtonB'), null); assert.equal(p.shortcut('ButtonX'), 'Other'); p.press(p.shortcut('ButtonY')!, 1); assert.equal(p.top(), 'Shop')
  assert.equal(p.shortcut('ButtonX'), 'Buy', 'the popup has it now'); assert.equal(p.shortcut('ButtonY'), 'ShopBtn', 'what opened it closes it'); p.press(p.shortcut('ButtonB')!, 2); assert.equal(p.top(), null); assert.equal(p.shortcut('ButtonX'), 'Other')
  const again = edits(d, [{ op: 'hint', id: 'ShopBtn', key: 'ButtonL1' }]).doc, hs = inside(index(again).get('ShopBtn')!.node).filter(c => c.class === 'ImageLabel'); assert.equal(hs.length, 1); assert.equal(hs[0]!.props!.Image, glyph('ButtonL1'))
  assert.match(outline(d.screens, undefined, d), /shortcut ButtonY/)
})
test('shortcuts that cannot be are refused, and two of one are found', () => {
  assert.throws(() => edits(base(), [{ op: 'set', id: 'Pets', shortcut: 'ButtonA' }]), /A already uses the button that is selected/); assert.throws(() => edits(base(), [{ op: 'hint', id: 'Menu', key: 'ButtonX' }]), /for a button/); assert.throws(() => apply(base(), [{ op: 'set', id: 'Menu', shortcut: 'ButtonX' }]), /for a TextButton/)
  const d = edits(base(), [{ op: 'set', id: ['Pets', 'Other'], shortcut: 'ButtonX' }]).doc, boxes = resolve(d, WIDE).map(s => layoutScreen(s, 1200, 700, none, () => ({ width: 10, ascent: 8, descent: 2 }) as never)); assert.match(trouble(boxes, WIDE, 'Gamepad').join(), /its shortcut ButtonX is also that of/)
})
test('an instance has the hint of its component and can have another shortcut', () => {
  let d = edits(base(), [{ op: 'hint', id: 'Pets', key: 'ButtonX' }]).doc; d = apply(d, componentize(d, 'Pets', 'MenuItem', 'item')); const i = index(d).get('Pets') ?? [...index(d).values()].find(p => p.node.component === 'item')!
  d = apply(d, [{ op: 'set', id: i.node.id!, shortcut: 'ButtonL1' }]); assert.equal(playing(d, () => WIDE).shortcut('ButtonL1'), i.node.id); assert.equal(playing(d, () => WIDE).shortcut('ButtonX'), null)
})
const text = (d: Doc) => toRbxmx(d).replaceAll('&quot;', '"')
test('the script has them, on InputAction', () => {
  const s = text(edits(base(), [{ op: 'collapse', id: 'Menu' }, { op: 'hint', id: 'ShopBtn', key: 'ButtonY' }, { op: 'hint', id: 'Close', key: 'ButtonB' }]).doc)
  assert.match(s, /varies = \{ shows = true, on = \{ \{ shows = false, max = \{ 600, 100000 \} \} \} \}/); assert.match(s, /auto = true/); assert.match(s, /key = "ButtonY", toggles = \{ screen = "ShopGui", to = \{ "Shop" \} \}/); assert.match(s, /local HINTS = \{\n\t\{ at/); assert.ok(!/ContextActionService/.test(s))
  assert.ok(!/at = \{ "Shop" \}, popup = true, closes = true/.test(s), 'its own B closes the shop'); assert.match(text(base()), /popup = true, closes = true/)
  // Both crashed or misled Studio (Dec 2026).
  assert.doesNotMatch(text(base()), /GetStyledPropertyChangedSignal\(/)
  assert.doesNotMatch(text(base()), /RemoveTag\("IsOpen"\)\s+w\[key\(w\)\] = false/)
})
