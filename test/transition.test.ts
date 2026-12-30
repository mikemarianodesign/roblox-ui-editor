// How long things take: by state, by property, and in the ways windows come and go. The order of timings is as measured in
// Studio: what counts is the state it goes to, and a property's own timing before the one for all.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, index, parse, type Doc } from '../src/core/edits.ts'
import { toLuau, toRbxmx } from '../src/core/export.ts'
import { Player } from '../src/core/live.ts'
import { get, type Node } from '../src/core/model.ts'
import { resolve } from '../src/core/resolve.ts'
import { doc as raw } from './fixtures/transitions.ts'

const doc = (): Doc => parse(structuredClone(raw)), view = { w: 1280, h: 720, insets: [0, 0, 0, 0] } as any
const at = (roots: Node[], id: string): Node => { for (const n of roots) { if (n.id === id) return n; const c = n.children && at(n.children, id); if (c) return c } return undefined as never }
const play = (d: Doc) => new Player(live => resolve(d, view, undefined, live)), near = (a: unknown, b: number, what = '') => assert.ok(Math.abs((a as number) - b) < 0.02, `${what} ${a} is not ${b}`)

test('the state it goes to says how long, and a property can have its own', () => {
  const p = play(doc()), turn = (t: number) => get(at(p.frame(t).trees, 'a'), 'Rotation'), gray = (t: number) => parseInt((get(at(p.frame(t).trees, 'a'), 'BackgroundColor3') as string).slice(1, 3), 16) / 255
  p.frame(0); p.press('a', 1); p.frame(1); near(gray(1.4), 0.5); near(turn(1.19), 0); near((turn(1.4) as number) / 90, 0.5); near((turn(1.6) as number) / 90, 1); near(gray(1.8), 1)
  p.press('a', 3); p.frame(3); near(gray(3.1), 0.5); near((turn(3.1) as number) / 90, 0.5); near(gray(3.2), 0); assert.ok(!p.frame(3.3).moving)
})
test('its own timing is over its style\'s, and its stroke goes along with the style', () => {
  const p = play(doc()), of = (id: string) => at(p.frame(0).trees, id); assert.deepEqual(of('b').glides, { '*': { time: 0.5, style: 'Linear' } })
  const x = toRbxmx(doc()); assert.match(x, /<string name="Selector">\.B<\/string>[\s\S]*?PropertyTransitionsSerialize/)
  const l = toLuau(doc()); assert.match(l, /Rule\("TextButton\.Pill\.IsSelected",\d+,\{[^\n]*\["\*"\]=TweenInfo\.new\(0\.8/); assert.match(l, /\["Rotation"\]=TweenInfo\.new\(0\.4,Enum\.EasingStyle\.Linear,Enum\.EasingDirection\.Out,0,false,0\.2\)/)
  const stroke = l.split('\n').join('').match(/Rule\("TextButton\.Pill\.IsSelected::UIStroke"[^)]*?\}(.*?)\)\)?,?Rule|Rule\("TextButton\.Pill\.IsSelected::UIStroke".*/)?.[0] ?? ''; assert.ok(stroke.includes('0.8') && !stroke.slice(0, 200).includes('Rotation'), stroke.slice(0, 200))
})
test('a window goes another way than it came, one part after the other', () => {
  const p = play(doc()), w = (t: number) => at(p.frame(t).trees, 'w'), k = (t: number) => (at(p.frame(t).trees, 'x').children ?? []).find(c => c.class === 'UIScale')
  p.frame(0); p.press('b', 1); p.frame(1); near((get(w(1.2), 'Position') as number[])[2], 0.5); near(get(w(1.2), 'BackgroundTransparency'), 0); near(get(k(1.3)!, 'Scale'), 0.8); near(get(k(1.5)!, 'Scale'), 0.9); near(get(at(p.frame(1.61).trees, 'w'), 'Position')[2 as never], 0); assert.ok(p.frame(1.79).moving); assert.ok(!p.frame(1.81).moving)
  p.press('b', 3); near((get(w(3.3), 'Position') as number[])[2], 0); near(get(w(3.3), 'BackgroundTransparency'), 0.5)
  // It turns round from where it is.
  p.press('b', 3.3); near(get(w(3.3), 'BackgroundTransparency'), 0.5); near((get(w(3.4), 'Position') as number[])[2], 0); near(get(w(3.5), 'BackgroundTransparency'), 0.25); near(get(w(3.9), 'BackgroundTransparency'), 0); assert.equal(get(w(4), 'Visible'), true)
  p.press('b', 5); assert.equal(get(w(5.55), 'Visible'), true); assert.equal(get(w(5.65), 'Visible'), false)
})
test('one state\'s timing is written by itself, and taken away', () => {
  let d = apply(doc(), [{ op: 'set', id: 'b', when: ':Press', transition: { time: 0.04 } }]); const t = () => index(d).get('b')!.node.transition
  assert.deepEqual(t(), { time: 0.5, style: 'Linear', when: { ':Press': { time: 0.04 } } })
  d = apply(d, [{ op: 'set', id: 'b', when: ':Press', transition: null }]); assert.deepEqual(t(), { time: 0.5, style: 'Linear' }); d = apply(d, [{ op: 'set', id: 'b', transition: null }]); assert.equal(t(), undefined)
  const bad = (transition: any, re: RegExp, when?: string) => assert.throws(() => apply(doc(), [{ op: 'set', id: 'b', transition, ...(when ? { when } : {}) }]), re)
  bad({ time: -1 }, /a transition is/); bad({ time: 1, when: { '@Short': { time: 1 } } }, /a transition is/); bad({ props: { Nope: { time: 1 } } }, /has no Nope/); bad({ time: 1 }, /for a state/, '@Short'); bad({ time: 1, speed: 2 }, /a transition is/)
  assert.throws(() => apply(doc(), [{ op: 'set', id: 'w', motion: { from: 'Fade', time: 1, close: { from: 'Up' as never, time: 1 } } }]), /a motion is/)
})
