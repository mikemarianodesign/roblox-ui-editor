import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { edits } from '../src/core/agent.ts'
import { componentize, expand } from '../src/core/components.ts'
import { apply, blank, type Doc, type Edit } from '../src/core/edits.ts'
import { toLuau, toRbxmx } from '../src/core/export.ts'
import { resolved, used } from '../src/core/images.ts'
import { Player } from '../src/core/live.ts'
import { CLASSES, valid, type Node } from '../src/core/model.ts'
import { resolve } from '../src/core/resolve.ts'
import { along, emitter, particles, preset, PRESETS, pulse, tone, waits } from '../src/core/particles.ts'

const PIC = 'local://aaaaaaaaaaaa', box = { x: 100, y: 100, w: 200, h: 100 }
const still = (props = {}): Node => ({ class: 'ParticleEmitter2D', id: 'e', props: { Lifetime: [1, 1], Speed: [100, 100], SpreadAngle: 0, Rotation: [0, 0], RotSpeed: [0, 0], Size: [[0, 10], [1, 10]], EmissionMode: 'Point', EmissionSpread: [0, 0], Enabled: false, ...props } })
const shop = (): Doc => ({ ...blank(), screens: [{ class: 'ScreenGui', id: 'gui', name: 'Shop', children: [
  { class: 'TextButton', id: 'buy', name: 'Buy', props: { Size: [0, 100, 0, 50] }, interaction: { does: 'Open', target: 'win' } },
  { class: 'Frame', id: 'win', name: 'Window', props: { Visible: false, Size: [0, 200, 0, 200] }, children: [{ class: 'TextButton', id: 'claim', name: 'Claim', props: { Size: [0, 100, 0, 50] }, interaction: { does: 'Close', target: 'win' } }] }] }] })

test('a sequence and a color are read in between', () => {
  assert.equal(along([[0, 0], [0.5, 10], [1, 0]], 0.25), 5); assert.equal(along([[0, 4], [1, 8]], 2), 8)
  assert.deepEqual(tone([[0, '#000000'], [1, '#ffffff']], 0.5).map(Math.round), [128, 128, 128])
})
test('a burst goes up from the middle, slows with Drag, falls with Acceleration, and ends', () => {
  const at = (props: object, now: number) => particles(still(props), box, 1, { now, since: 0, bursts: [{ at: -pulse(3) / 3, count: 3 }] })
  const p = at({}, 0.5); assert.equal(p.length, 3); assert.ok(p.every(x => Math.abs(x.x - 200) < 1e-6 && x.w === 10)); assert.ok(p.some(x => Math.abs(x.y - 100) < 1e-6))
  assert.ok(at({ Drag: 1 }, 0.5)[0]!.y > 101); assert.ok(at({ Acceleration: [0, 400] }, 0.5)[0]!.y > 149); assert.equal(at({}, 1.11).length, 0)
  assert.ok(at({ EmissionAngle: 90 }, 0.5)[0]!.x > 239)
})
test('it moves as it did in Studio 0.751', () => {
  const one = (props: object, now: number) => particles(still(props), box, 1, { now, since: 0, bursts: [{ at: -pulse(1), count: 1 }] })[0]!, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 4, `${a} is not near ${b}`)
  near(150 - one({ Lifetime: [4, 4], Drag: 1 }, 0.931).y, 69.6); near(one({ Lifetime: [4, 4], Speed: [0, 0], Acceleration: [0, 100] }, 1.231).y - 150, 74.2)
  near(one({ Lifetime: [4, 4], Speed: [0, 0], Acceleration: [0, 200], Drag: 1 }, 0.831).y - 150, 54.9); near(one({ Lifetime: [4, 4], Speed: [0, 0], Acceleration: [0, 200], Drag: 1 }, 1.631).y - 150, 185.2)
  const s = one({ Squash: [[0, 2], [1, 2]] }, 0.5), t = one({ Squash: [[0, -1], [1, -1]] }, 0.5); near(s.h, 30); near(s.w * 3, 10); assert.deepEqual([t.w, t.h], [20, 5])
})
test('one that is on keeps about Rate times Lifetime in the air, the same ones each time it is drawn', () => {
  const n = still({ Enabled: true, Rate: 20 }), e = { now: 50, since: -Infinity, bursts: [] }, a = particles(n, box, 1, e)
  assert.ok(Math.abs(a.length - 20) <= 1); assert.deepEqual(particles(n, box, 1, e), a); assert.ok(particles(n, box, 1, { ...e, since: 49.75 }).length <= 6)
})
test('every preset is sound and has its texture', () => {
  for (const p of PRESETS) { const n = emitter(p, PIC, p.burst ? { on: 'Press', count: p.burst } : undefined); for (const [k, v] of Object.entries(n.props!)) assert.ok(valid(CLASSES[n.class]![k]!, v), `${p.name} ${k}`); assert.ok(existsSync(new URL(`../src/particles/${p.texture}.png`, import.meta.url)), p.texture); assert.equal(n.props!.Enabled, p.burst ? false : undefined) }
  assert.throws(() => preset('Fireworks'), /Confetti/)
})
test('a burst waits for its button or its window, and Play sets it off', () => {
  const { doc } = edits(shop(), [{ op: 'particles', in: 'Buy', preset: 'Coins' }, { op: 'particles', in: 'Window', preset: 'Confetti' }, { op: 'particles', in: 'Window', preset: 'Stars', button: 'Claim' }], undefined, () => PIC)
  const [coins] = doc.screens[0]!.children![0]!.children!, [, confetti, stars] = doc.screens[0]!.children![1]!.children!
  assert.deepEqual(coins!.burst, { on: 'Press', count: 16 }); assert.deepEqual(confetti!.burst, { on: 'Open', count: 60 }); assert.deepEqual(stars!.burst, { on: 'Press', count: 18, button: 'claim' })
  assert.deepEqual(waits(doc.screens, new Set(['win'])).map(w => w.button ?? w.window), ['buy', 'win', 'claim'])
  const p = new Player(live => resolve(doc, { w: 800, h: 400, insets: { top: 0, right: 0, bottom: 0, left: 0 }, input: 'Touch' }, undefined, live)); p.press('buy', 1)
  assert.equal(p.bursts(coins!.id!).length, 1); assert.deepEqual(p.bursts(confetti!.id!), [{ at: 1, count: 60 }]); assert.equal(p.bursts(stars!.id!).length, 0)
  p.press('claim', 2); assert.equal(p.bursts(stars!.id!).length, 1)
})
test('it exports as itself, with a script only for what goes off', () => {
  const steady = edits(shop(), [{ op: 'set', id: 'Buy', interaction: null }, { op: 'set', id: 'Claim', interaction: null }, { op: 'particles', in: 'Buy', preset: 'Sparkles' }], undefined, () => 'rbxassetid://5').doc, xml = toRbxmx(steady)
  assert.match(xml, /class="ParticleEmitter2D"/); assert.match(xml, /<NumberRange name="Lifetime">0.7 1.3 ?<\/NumberRange>/); assert.match(xml, /<Content name="TextureContent"><uri>rbxassetid:\/\/5<\/uri>/); assert.doesNotMatch(xml, /BURSTS/)
  const luau = toLuau(steady); assert.match(luau, /NumberRange.new\(0.7, ?1.3\)/); assert.match(luau, /Content.fromUri\("rbxassetid:\/\/5"\)/)
  const going = toRbxmx(edits(shop(), [{ op: 'set', id: 'Buy', interaction: null }, { op: 'set', id: 'Claim', interaction: null }, { op: 'particles', in: 'Buy', preset: 'Coins' }], undefined, () => 'rbxassetid://5').doc); assert.match(going, /BURSTS\b[^\n]*(\n[^\n]*){0,3}count ?= ?16/)
  // Before anything goes off: one that is over in a second does not wait for its picture.
  assert.match(going, /for _, info in parts\.bursts or \{\} do\s+local emitter = find\(gui, info\.at\)[^]*?ContentProvider\.PreloadAsync/)
})
test('its picture is one of the images of the file', () => {
  const { doc } = edits(shop(), [{ op: 'particles', in: 'Buy', preset: 'Coins' }], undefined, () => PIC)
  assert.deepEqual([...used(doc)], ['aaaaaaaaaaaa']); assert.match(JSON.stringify(resolved(doc, () => '7')), /"TextureContent":"rbxassetid:\/\/7"/)
})
test('in a component, each instance has a burst of its own', () => {
  const { doc } = edits(shop(), [{ op: 'particles', in: 'Buy', preset: 'Coins' }], undefined, () => PIC), e = componentize(doc, 'buy', 'BuyButton') as unknown as { edits?: Edit[] } | Edit[], d = apply(doc, Array.isArray(e) ? e : e.edits!)
  const w = waits(d.screens.map(s => expand(d, s)), new Set()); assert.equal(w.length, 1); assert.ok(w[0]!.button)
})
test('what cannot be is refused, and says why', () => {
  const no = (e: Edit[], why: RegExp) => assert.throws(() => apply(shop(), e), why), one = (more = {}): Node => ({ class: 'ParticleEmitter2D', id: 'e1', props: {}, ...more })
  no([{ op: 'add', parent: 'gui', node: one() }], /element|ScreenGui/); no([{ op: 'add', parent: 'buy', node: one({ props: { Lifetime: [3, 1] } }) }], /Lifetime/); no([{ op: 'add', parent: 'buy', node: one({ burst: { on: 'Press', count: 0 } }) }], /burst|count/i)
  no([{ op: 'add', parent: 'buy', node: one({ burst: { on: 'Press', count: 5, button: 'win' } }) }], /button/i); no([{ op: 'set', id: 'buy', burst: { on: 'Press', count: 5 } }], /emitter|Particle/i)
  const gone = apply(shop(), [{ op: 'add', parent: 'win', node: one({ burst: { on: 'Press', count: 5, button: 'buy' } }) }, { op: 'delete', id: 'buy' }]); assert.equal(gone.screens[0]!.children![0]!.children!.at(-1)!.burst?.button, undefined)
})
