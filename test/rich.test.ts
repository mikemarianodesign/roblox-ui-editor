import assert from 'node:assert/strict'
import test from 'node:test'
import { layout } from '../src/core/layout.ts'
import { parse } from '../src/core/rich.ts'
import { apply, type Doc } from '../src/core/edits.ts'
import { settle } from '../src/core/resolve.ts'
import { compile, type Piece } from '../src/core/sheet.ts'
import { child, type Node } from '../src/core/model.ts'

const text = (s: string) => parse(s)?.map(r => r.text).join('') ?? null
test('rich text is read as Studio reads it', () => {
  // Each of these is what a label's ContentText was in Studio; null means it showed the tags.
  const said: [string, string | null][] = [['<font color="red">x</font>', null], ['<font color="#f00">x</font>', 'x'], ['<font color="rgb(1, 2, 3)">x</font>', 'x'], ['<font size="12.5">x</font>', null], ['<font size=12>x</font>', null], ['<font face="Nope">x</font>', null], ['<font weight="BOLD">x</font>', 'x'], ['<font weight="750">x</font>', null], ['<zz foo="1">x</zz>', 'x'], ['<zz>x', null], ['<br>x</br>', '\nx'], ['<br/>x', '\nx'], ['<Br/>x', 'x'], ['< b>x</b>', null], ['<b >x</b >', 'x'], ['<b>x</B>', null], ['<b><i>x</b></i>', null], ['<stroke joins="zz">x</stroke>', null], ['a &amp;lt; b', 'a &lt; b'], ['&#65;&#x41;', 'AA'], ['&nbsp;', '&nbsp;'], ['a & b <b>c</b>', 'a & b c'], ['a < b <b>c</b>', null], ['a > b <b>c</b>', 'a > b c'], ['<!-- <b> -->x', 'x'], ['<!-- x', null], ['<![CDATA[x]]>', ''], ['<?x?>y', 'y'], ["<font color='#ff0000'>x</font>", 'x'], ['<b>x</b><', null]]
  for (const [s, want] of said) assert.equal(text(s), want, s)
  const [a, b] = parse('<b>x<font size="30" color="#0f0" transparency="0.5"><u>y</u></font></b>')!
  assert.deepEqual(a!.look, { font: { weight: 700 } }); assert.deepEqual({ ...b!.look }, { font: { weight: 700 }, size: 30, color: '#00ff00', transparency: 0.5, under: true })
})
test('runs of different sizes share lines', () => {
  const at = (props: any) => layout({ class: 'ScreenGui', name: 's', children: [{ class: 'TextLabel', name: 't', props: { RichText: true, TextSize: 10, FontFace: { family: 'BuilderSans' }, Size: [0, 100, 0, 50], ...props } }] }, 900, 500, (t, _, size) => t.length * size).children[0]!.text!
  const m = at({ Text: 'ab <font size="20">cd</font><br/>e' }); assert.deepEqual(m.lines.map(l => [l.text, l.width, l.size]), [['ab cd', 70, 20], ['e', 10, 10]]); assert.equal(m.height, 30)
  assert.deepEqual(at({ Text: 'ab <b>cd</b> ef', TextWrapped: true, Size: [0, 55, 0, 50] }).lines.map(l => l.text), ['ab cd', 'ef'])
  const cut = at({ Text: 'ab cd efghi', TextTruncate: 'AtEnd', Size: [0, 90, 0, 50] }); assert.equal(cut.lines[0]!.text, 'ab cd...'); assert.ok(cut.cut)
  assert.equal(at({ Text: '<b>x', RichText: false }).lines[0]!.text, '<b>x')
})
test('CornerRadius is all four corners', () => {
  const corner = (d: Doc) => child(d.screens[0]!.children![0]!, 'UICorner')!.props
  let d = apply({ format: 1, screens: [] } as any, [{ op: 'add', parent: null, node: { class: 'ScreenGui', id: 's', name: 'S', children: [{ class: 'Frame', id: 'f', name: 'F', children: [{ class: 'UICorner', id: 'c', props: { CornerRadius: [0, 8] } }, { class: 'UIShadow', id: 'x' }, { class: 'UIShadow', id: 'y', children: [{ class: 'UIGradient', id: 'g' }] }] }] } }])
  d = apply(d, [{ op: 'set', id: 'c', props: { TopLeftRadius: [0, 20] } }]); assert.deepEqual(corner(d), { CornerRadius: [0, 8], TopLeftRadius: [0, 20] })
  const out = (p: Piece): Piece | undefined => p.class === 'UICorner' ? p : p.children.map(out).find(Boolean)
  assert.deepEqual(out(compile(d)[0]!)!.props, { TopLeftRadius: [0, 20], TopRightRadius: [0, 8], BottomRightRadius: [0, 8], BottomLeftRadius: [0, 8] }, 'the export does not hang on the order')
  assert.deepEqual(corner(apply(d, [{ op: 'set', id: 'c', props: { CornerRadius: [0, 4] } }])), { CornerRadius: [0, 4] })
  d = apply(d, [{ op: 'set', id: 'c', when: ':Hover', props: { CornerRadius: [0, 4] } } as any])
  const n: Node = { ...d.screens[0]!, children: [{ ...d.screens[0]!.children![0]!, class: 'TextButton' }] }
  assert.deepEqual(child(settle(d, n, [], { state: 'Hover', on: null }).children![0]!, 'UICorner')!.props, { CornerRadius: [0, 4] })
  assert.throws(() => apply(d, [{ op: 'add', parent: 's', node: { class: 'UIShadow' } }]), /does nothing in a ScreenGui/)
})
