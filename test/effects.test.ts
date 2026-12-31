import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { edits, find } from '../src/core/agent.ts'
import { EFFECTS, effectsIn, hueOf, layered, recolored, resized, scaleOf } from '../src/core/effects.ts'
import { toRbxmx } from '../src/core/export.ts'
import type { Doc } from '../src/core/edits.ts'
import { get, type ColorSeq, type NumberSeq } from '../src/core/model.ts'
import { Player } from '../src/core/live.ts'
import { particles, pulse } from '../src/core/particles.ts'
import { resolve } from '../src/core/resolve.ts'

const V = { w: 1200, h: 700, insets: { left: 0, right: 0, top: 0, bottom: 0 } }

const doc = (): Doc => ({ version: 1, screens: [{ class: 'ScreenGui', id: 'gui00001', name: 'Shop', children: [
  { class: 'TextButton', id: 'buy00001', name: 'Buy', props: { Size: [0, 180, 0, 180] }, interaction: { does: 'Open', target: 'win00001' } }, { class: 'Frame', id: 'win00001', name: 'Win', props: { Visible: false, Size: [0, 360, 0, 360] } }] }] })
const art = (n: string) => `local://${n}`

test('every effect is sound, has its textures, and stays light enough for a phone', () => {
  for (const e of EFFECTS) {
    const { doc: d } = edits(doc(), [{ op: 'particles', in: 'Win', preset: e.name }], undefined, art); assert.equal(find(d, 'Win').children!.length, e.parts.length)
    for (const p of e.parts) assert.ok(existsSync(new URL(`../src/particles/${p.texture}.png`, import.meta.url)), p.texture)
    const nodes = layered(e, art, { on: 'Open' }).map((n, i) => ({ ...n, id: `n${i}` })); let most = 0
    for (let t = 0; t < 4; t += 0.1) most = Math.max(most, nodes.reduce((s, n) => s + particles(n, { x: 0, y: 0, w: 180, h: 180 }, 1, { now: 9 + t, since: 9, bursts: n.burst ? [{ at: 9 + (n.burst.delay ?? 0), count: n.burst.count }] : [] }).length, 0))
    assert.ok(most > 20 && most <= 160, `${e.name} has ${most} at once`)
  }
})
test('an effect fits its element, and can be sized and colored as a whole', () => {
  const { doc: d } = edits(doc(), [{ op: 'particles', in: 'Win', preset: 'Jackpot', color: '#a45cff' }], undefined, art), [g] = effectsIn(find(d, 'Win').children!)
  assert.equal(g!.name, 'Jackpot'); assert.equal(scaleOf(g!), 2); const color = (n: object) => get<ColorSeq>(n as never, 'Color'), hue = hueOf(g!.nodes.filter(n => n.props!.Color).map(color)); assert.ok(hue > 240 && hue < 300, `${hue}`)
  const half = resized(g!.nodes, 0.5).map(x => ({ ...g!.nodes.find(n => n.id === x.id)!, props: x.props })); assert.equal(scaleOf({ ...g!, nodes: half }), 1)
  const flash = g!.nodes.find(n => n.name === 'Jackpot: Flash')!, back = recolored(g!).find(x => x.id === flash.id)!; assert.deepEqual(back.props.Color, EFFECTS.find(e => e.name === 'Jackpot')!.parts[0]!.props.Color); assert.ok((flash.props!.Size as NumberSeq).at(-1)![1] > 500)
})
test('its parts wait for their moment, in the export too', () => {
  const { doc: d } = edits(doc(), [{ op: 'particles', in: 'Buy', preset: 'Legendary reveal' }], undefined, art), flash = find(d, 'Buy/Legendary reveal: Flash'); assert.deepEqual(flash.burst, { on: 'Press', count: 1, delay: 0.2 })
  const xml = toRbxmx(d); assert.match(xml, /delay = 0\.2/); assert.match(xml, /task\.wait\(info\.delay\)/); assert.ok(!('burst' in find(d, 'Buy/Legendary reveal: Rays')))
  assert.equal(particles(flash, { x: 0, y: 0, w: 1, h: 1 }, 1, { now: pulse(1) - 0.01, since: 0, bursts: [{ at: 0, count: 1 }] }).length, 0)
})
test('what an effect cannot be is refused', () => {
  const no = (s: object, why: RegExp) => assert.throws(() => edits(doc(), [{ op: 'particles', in: 'Win', preset: 'Jackpot', ...s }], undefined, art), why)
  no({ on: 'Always' }, /burst/); no({ count: 5 }, /emitters/); no({ color: 'red' }, /color is like/); no({ preset: 'Coins', scale: 2 }, /for the effects/); no({ name: 'A: b' }, /colon/)
  assert.throws(() => edits(doc(), [{ op: 'particles', in: 'Win', preset: 'Jackpot' }, { op: 'particles', in: 'Win', preset: 'Jackpot' }], undefined, art), /already has/)
})

test('a picture after a press waits for the last part of what it set off', () => {
  const d = edits(doc(), [{ op: 'particles', in: 'Buy', preset: 'Thunder strike', on: 'Press' }], undefined, art).doc, p = new Player(live => resolve(d, V, undefined, live))
  p.press('buy00001', 100); const at = p.height(100)!; assert.ok(at > 100.6 && at < 101, `${at}`); assert.equal(p.height(200), null)
  const late = edits(doc(), [{ op: 'particles', in: 'Buy', preset: 'Thunder strike', on: 'Press', delay: 1 }], undefined, art).doc, q = new Player(live => resolve(late, V, undefined, live)); q.press('buy00001', 100); assert.ok(q.height(100)! > 101.6)
})
