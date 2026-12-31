// Interactions: in a file, played in the editor, exported with their script, and as an agent gives them.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { doc as fixture } from './fixtures/interactions.ts'
import { edits, outline } from '../src/core/agent.ts'
import { componentize, detach, expand, inside, slim } from '../src/core/components.ts'
import { apply, fresh, index, parse, type Doc } from '../src/core/edits.ts'
import { toLuau, toRbxmx } from '../src/core/export.ts'
import { all, ease, peeked, Player, shows, workedOn } from '../src/core/live.ts'
import { get, type Node } from '../src/core/model.ts'
import { resolve } from '../src/core/resolve.ts'
import { compile, type Piece } from '../src/core/sheet.ts'
import { placeScript } from '../src/core/sync.ts'

const doc = () => parse(structuredClone(fixture)), V = { w: 1920, h: 1080, insets: { left: 0, right: 0, top: 0, bottom: 0 } }
const at = (trees: Node[], id: string) => [...all(trees)].find(x => x.n.id === id)!.n
const code = (p: Piece) => p.children.find(c => c.source !== undefined)?.source, table = (s: string, name: string) => new RegExp(`local ${name} = \\{([\\s\\S]*?)\\n?\\}\\n`).exec(s)![1]!
const play = (d: Doc) => new Player(live => resolve(d, V, undefined, live))
const bad = (f: () => unknown, m: RegExp) => assert.throws(f, (e: Error) => { assert.match(e.message, m); return true })

test('a slider puts its parts where its value is, in each instance', () => {
  const t = resolve(doc(), V); assert.deepEqual(get(at(t, 'r1/vf'), 'Size'), [0.5, 0, 1, 0]); assert.deepEqual(get(at(t, 'r2/vh'), 'Position'), [0.2, 0, 0.5, 0]); assert.equal(get(at(t, 'r2/vv'), 'Text'), '20%')
})
test('what is selected follows what shows', () => {
  const d = doc(), green = (t: Node[], id: string) => get(at(t, id), 'BackgroundColor3') === '#22aa55', t = resolve(d, V)
  assert.ok(green(t, 'pets')); assert.ok(!green(t, 'eggs')); assert.ok(green(t, 'music')); assert.ok(!green(t, 'shopbtn')); assert.deepEqual(get(at(t, 'dot'), 'Position'), [1, -22, 0, 2])
  assert.ok(green(resolve(apply(d, [{ op: 'set', id: 'shop', props: { Enabled: true } }]), V), 'shopbtn'))
})
test('playing: windows, tabs, switches and sliders', () => {
  const p = play(doc()); p.frame(0); p.press('shopbtn', 1)
  let f = p.frame(1); assert.equal(get(at(f.trees, 'shop'), 'Enabled'), true); assert.ok(f.moving); assert.equal(at(f.trees, 'win').children![0]!.props!.Scale, 0.8)
  f = p.frame(1.25); assert.ok(at(f.trees, 'win').children![0]!.props!.Scale as number > 1, 'Back goes past the end')
  f = p.frame(2); assert.ok(!f.moving); assert.ok(!at(f.trees, 'win').children!.some(c => c.id === 'win~open'))
  p.press('eggs', 3); f = p.frame(4); assert.equal(get(at(f.trees, 'petspage'), 'Visible'), false); assert.equal(get(at(f.trees, 'eggspage'), 'Visible'), true)
  // Closing: it is there until it has gone, and can turn round.
  p.press('close', 5); assert.equal(get(at(p.frame(5.2).trees, 'shop'), 'Enabled'), true); p.press('shopbtn', 5.2); assert.equal(get(at(p.frame(9).trees, 'shop'), 'Enabled'), true)
  p.press('close', 10); assert.equal(get(at(p.frame(11).trees, 'shop'), 'Enabled'), false)
  p.press('music', 12); p.frame(12); assert.equal(get(at(p.frame(13).trees, 'dot'), 'Position')[0 as never], 0)
  p.slide('r1/vt', 0.734); assert.equal(get(at(p.frame(14).trees, 'r1/vv'), 'Text'), '73%'); p.slide('r1/vt', 9); assert.equal(p.live.value.get('r1/vt'), 100); assert.equal(get(at(p.frame(15).trees, 'r2/vv'), 'Text'), '20%')
})
test('a transition takes its time while playing', () => {
  const p = play(doc()); p.frame(0); p.press('music', 1); p.frame(1); const mid = get(at(p.frame(1.05).trees, 'dot'), 'Position') as number[]; assert.ok(mid[0]! > 0 && mid[0]! < 1, String(mid)); const f = p.frame(1.3); assert.deepEqual(get(at(f.trees, 'dot'), 'Position'), [0, 2, 0, 2]); assert.ok(!f.moving)
  for (const s of ['Linear', 'Sine', 'Quad', 'Back', 'Bounce', 'Elastic', 'Exponential', 'Circular']) for (const d of ['In', 'Out', 'InOut']) { assert.ok(Math.abs(ease(0, s, d)) < 0.002, `${s} ${d} starts at 0`); assert.ok(Math.abs(ease(1, s, d) - 1) < 0.002, `${s} ${d} ends at 1`) }
})
test('targets go along with copies, components and detaching', () => {
  let d = doc(); const copy = fresh(d.screens[1]!), get_ = (n: Node, name: string) => inside(n).find(c => c.name === name)!
  assert.equal(get_(copy, 'Close').interaction!.target, copy.id); assert.equal(get_(copy, 'Eggs').interaction!.target, get_(copy, 'EggsPage').id)
  // The settings panel as a component: the button outside still opens it, and what is inside closes its own instance.
  d = apply(d, componentize(d, 'panel', 'Settings', 'one')); const p = expand(d, d.screens[2]!); const inst = p.children![0]!
  assert.equal(get_(inst, 'Done').interaction!.target, inst.id); assert.equal(index(d).get('setbtn')!.node.interaction!.target, inst.id)
  const slider = inside(inst).filter(n => n.interaction?.does === 'Slider'); assert.equal(slider.length, 2); for (const s of slider) assert.ok(inside(inst).some(n => n.id === s.interaction!.fill), s.interaction!.fill)
  d = apply(d, detach(d, inst.id!)); const q = expand(d, d.screens[2]!).children![0]!; assert.equal(get_(q, 'Done').interaction!.target, q.id); assert.equal(index(d).get('setbtn')!.node.interaction!.target, q.id)
  for (const s of inside(q).filter(n => n.interaction?.does === 'Slider')) assert.ok(inside(q).some(n => n.id === s.interaction!.handle))
})
test('an interaction goes with its target, and wrong ones are refused', () => {
  const d = doc(); assert.equal(index(apply(d, [{ op: 'delete', id: 'shop' }])).get('shopbtn')!.node.interaction, undefined)
  bad(() => apply(d, [{ op: 'set', id: 'win', interaction: { does: 'Open', target: 'shop' } }]), /for a TextButton or an ImageButton/)
  bad(() => apply(d, [{ op: 'set', id: 'pets', interaction: { does: 'Tab', target: 'shop' } }]), /cannot use/)
  bad(() => apply(d, [{ op: 'set', id: 'music', interaction: { does: 'Switch', value: 3 } }]), /true or false/)
  bad(() => apply(d, [{ op: 'set', id: 'win', motion: { from: 'Up' as never, time: 1 } }]), /a motion is/)
})
test('the script lists what does what, by where it is', () => {
  const [hud, shop, set] = compile(doc()).map(code) as [string, string, string]
  assert.match(table(hud, 'BUTTONS'), /at = \{ "ShopBtn" \}, does = "OpenClose", screen = "Shop"/); assert.match(table(shop, 'TABS'), /"Eggs"[^\n]*"EggsPage"/); assert.match(table(set, 'SLIDERS'), /\{ "Row", 2 \}, "Track" \}, value = 20/); assert.match(table(shop, 'WINDOWS'), /from = "Scale", time = 0\.4, style = "Back"/)
  assert.ok(shop.includes('IsSelected')); assert.ok(!toRbxmx({ version: 1, screens: [{ class: 'ScreenGui', id: 'a', name: 'A' }] }).includes('LocalScript'), 'none where nothing does anything')
  // One screen alone still knows of the others.
  const d = doc(), alone = (i: number) => compile(slim(d, [d.screens[i]!])).map(code)[0]!; assert.match(table(alone(0), 'BUTTONS'), /screen = "Settings", to = \{ "Panel" \}/); assert.match(table(alone(2), 'WINDOWS'), /at = \{ "Panel" \}/)
})
test('selected is a tag, in rules and at the start', () => {
  const x = toRbxmx(doc()); assert.match(x, /\.IsSelected</); assert.match(x, /TextButton\.IsSelected &gt;&gt; \./)
  const [, shop] = compile(doc()), tag = (p: Piece, name: string): string[] | undefined => p.name === name ? p.tags : p.children.map(c => tag(c, name)).find(Boolean); assert.ok(tag(shop!, 'Pets')!.includes('IsSelected')); assert.ok(!tag(shop!, 'Eggs')!.includes('IsSelected'))
})
test('Luau starts the script itself, and a sync makes a real one', () => {
  const d = doc(), one = slim(d, [d.screens[2]!]); assert.match(toLuau(one), /task\.defer\(run,root\)/); assert.ok(!toLuau(one).includes('.Source')); assert.match(toLuau(one, true), /s\.Source=source/); assert.match(toRbxmx(one), /class="LocalScript"[\s\S]*run\(script\.Parent\)/)
  assert.ok(placeScript.length > 0)
})
test('an agent names what it means, also before it is there', () => {
  const r = edits({ version: 1, screens: [] }, [
    { op: 'add', node: { class: 'ScreenGui', name: 'HUD', children: [{ class: 'TextButton', name: 'Open', interaction: { does: 'OpenClose', target: 'Shop' } }] } },
    { op: 'add', node: { class: 'ScreenGui', name: 'Shop', props: { Enabled: false }, children: [{ class: 'Frame', name: 'Row', children: [{ class: 'Frame', name: 'Track', interaction: { does: 'Slider' } as never, children: [{ class: 'Frame', name: 'Fill' }, { class: 'Frame', name: 'Knob' }] }, { class: 'TextLabel', name: 'Value' }] }] } },
    { op: 'component', id: 'Row', name: 'Row' }, { op: 'add', in: 'Shop', node: { component: 'Row', name: 'Row2' } as never }, { op: 'set', id: 'Row2/Track', interaction: { does: 'Slider', value: 20 } },
  ]), d = r.doc
  assert.equal(expand(d, d.screens[0]!).children![0]!.interaction!.target, d.screens[1]!.id)
  const rows = expand(d, d.screens[1]!).children!, track = (n: Node) => inside(n).find(c => c.name === 'Track')!; for (const row of rows) { const a = track(row).interaction!; for (const k of ['fill', 'handle', 'label'] as const) assert.ok(inside(row).some(n => n.id === a[k]), `${row.name} ${k} ${a[k]}`) }
  assert.equal(track(rows[1]!).interaction!.value, 20); assert.equal(track(rows[0]!).interaction!.value, undefined); assert.match(outline(d.screens, undefined, d), /interaction \{"does":"OpenClose"/)
  bad(() => edits(d, [{ op: 'set', id: 'Open', interaction: { does: 'Open', target: 'Nowhere' } }]), /Edit 1 \(set\).*Nowhere/); bad(() => edits(d, [{ op: 'set', id: 'Open', interaction: { does: 'Tab' } }]), /needs a target/)
  const c = edits(d, [{ op: 'convert', id: 'Open', to: 'ImageButton' }]).doc; assert.equal(c.screens[0]!.children![0]!.interaction!.target, d.screens[1]!.id)
})

test('what is worked on shows although it starts closed', () => {
  const f = (id: string, props = {}, children: Node[] = [], more = {}): Node => ({ class: 'Frame', id, name: id, props, children, ...more }), tab = (id: string, target: string): Node => ({ class: 'TextButton', id, name: id, interaction: { does: 'Tab', target } })
  const gui = (kids: Node[]): Node[] => [{ class: 'ScreenGui', id: 'hud', children: [f('bar', {}, [f('hint', { Visible: false })])] }, { class: 'ScreenGui', id: 'win', props: { Enabled: false }, children: kids }]
  const pages = [tab('t1', 'p1'), tab('t2', 'p2'), f('p1', {}, [f('a')]), f('p2', { Visible: false }, [f('b')])], roots = gui(pages), on = (r: Node[], id: string): boolean => { const go = (n: Node, ok: boolean): boolean | undefined => { ok &&= shows(n); if (n.id === id) return ok; for (const c of n.children ?? []) { const x = go(c, ok); if (x !== undefined) return x } }; return r.map(x => go(x, true)).find(x => x !== undefined)! }
  assert.equal(peeked(roots, ['bar']), roots); assert.equal(on(roots, 'a'), false)
  const a = peeked(roots, ['a']); assert.equal(on(a, 'a'), true); assert.equal(on(a, 'b'), false); assert.equal(on(a, 'hint'), false)
  const b = peeked(roots, ['b']); assert.equal(on(b, 'b'), true); assert.equal(on(b, 'a'), false, 'the other page makes way')
  // Built in one go: the window, not each of its pages. The hint is less of the change.
  const hud: Node[] = [{ class: 'ScreenGui', id: 'hud', children: [f('bar')] }]
  assert.equal(workedOn(hud, roots, roots), 'win'); assert.equal(workedOn(roots, roots, roots), undefined)
  const later = gui([tab('t1', 'p1'), tab('t2', 'p2'), f('p1', {}, [f('a')]), f('p2', { Visible: false }, [f('b', { Rotation: 5 })])]); assert.equal(workedOn(roots, later, later), 'p2')
  assert.equal(workedOn(hud, [{ class: 'ScreenGui', id: 'hud', children: [f('bar', { Rotation: 3 })] }], hud), undefined)
})
test('a window that only a script opens has its motion too', () => {
  const button: Node = { class: 'TextButton', name: 'Go', interaction: { does: 'Open', target: 'Shop' } }, one = (n: Node) => { const d = edits({ version: 1, screens: [] }, [{ op: 'add', node: { class: 'ScreenGui', name: 'S', children: [n, { class: 'Frame', name: 'Shop', props: { Visible: false }, children: [{ class: 'TextButton', name: 'X' }, { class: 'TextButton', name: 'Buy' }] }, button] } as never }, { op: 'set', id: 'X', interaction: { does: 'Close', target: 'Shop' } }]).doc; return toLuau(d) }
  const list = (s: string) => s.slice(s.indexOf('local WINDOWS'), s.indexOf('local BUTTONS'))
  const w = list(one({ class: 'Frame', name: 'Won', props: { Visible: false }, children: [{ class: 'Frame', name: 'Panel', motion: { from: 'Scale', time: 0.2 } }] })); assert.match(w, /at = \{ "Won" \}, motion = \{ \{ at = \{ "Won", "Panel" \}/); assert.match(w, /at = \{ "Shop" \}, popup = true, closes = true, last = \{ \{ "Shop", "X" \} \}/)
  assert.match(list(one({ class: 'Frame', name: 'Bar', children: [{ class: 'Frame', name: 'Tip', motion: { from: 'Fade', time: 0.2 } }] })), /at = \{ "Bar", "Tip" \}, motion/)
})

test('Pop comes from nothing, and can go another way', () => {
  const d = parse({ version: 1, screens: [{ class: 'ScreenGui', id: 'g', name: 'G', children: [{ class: 'TextButton', id: 'b', interaction: { does: 'OpenClose', target: 'w' } }, { class: 'Frame', id: 'w', name: 'W', props: { Visible: false }, motion: { from: 'Pop', time: 1, style: 'Linear', delay: 0.5, close: { from: 'Scale', time: 1, style: 'Linear', direction: 'In' } } }] }] } as never)
  const p = play(d), k = (t: number) => at(p.frame(t).trees, 'w').children?.find(c => c.class === 'UIScale')?.props?.Scale as number ?? 1, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.02, `${a} is not ${b}`)
  p.frame(0); p.press('b', 1); near(k(1.2), 0); near(k(2), 0.5); near(k(2.6), 1); p.press('b', 3); near(k(3.5), 0.9)
  assert.match(toLuau(d), /Pop = 0\.001/)
})
