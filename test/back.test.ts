import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { viewChanges, wrote } from '../src/core/back.ts'
import { apply, index, parse, type Doc } from '../src/core/edits.ts'
import type { Found, Sent } from '../src/core/studio.ts'
import { toView, WAYS, type Way } from '../src/core/views.ts'

const shop = (): Doc => parse({ version: 1, tokens: [{ name: 'Gold', kind: 'Color3', value: '#ffcc00' }], screens: [{ class: 'ScreenGui', name: 'ShopGui', id: 's', children: [
  { class: 'TextLabel', name: 'Title', id: 't', props: { Text: 'Shop', TextSize: 30, TextColor3: { token: 'Gold' } }, code: { props: { Text: 'title' } } },
  { class: 'TextButton', name: 'Buy', id: 'b', props: { Text: 'Buy', Size: [0, 100, 0, 40], BackgroundColor3: '#112233' }, when: { ':Hover': { BackgroundColor3: '#445566' } }, code: { event: 'onBuy' }, children: [{ class: 'UICorner', id: 'bc' }] },
  { class: 'Frame', name: 'Row', id: 'row', code: { list: { name: 'items' } }, children: [{ class: 'UIListLayout', id: 'l' }, ...[0, 1].map(i => ({ class: 'Frame', name: `Card${i}`, id: `c${i}`, props: { LayoutOrder: i, Size: [0, 90, 0, 90] }, children: [{ class: 'TextLabel', name: 'Price', id: `p${i}`, props: { Text: `${i}0`, TextSize: 14 } }] }))] }] }] })
const start = (way: Way, doc = shop()) => { const code = toView(doc, 's', way).code, sent: Sent = { doc, base: { s: wrote(doc, 's', code) } }; return { doc, code, sent } }
/** What is found, in words, and the file with all of it brought in. */
const back = (s: ReturnType<typeof start>, code: string, cur = s.doc) => { const found = viewChanges(cur, s.sent, 's', code), can = found.filter(f => !f.no); return { found, can: can.map(f => `${f.who.split(' › ').slice(-2).join(' › ')}: ${f.what}`), not: found.filter(f => f.no).map(f => `${f.who.split(' › ').at(-1)}: ${f.what}: ${f.no}`), doc: can.reduce((d: Doc, f: Found) => apply(d, f.edits), cur) } }
const swap = (s: string, ...all: [string | RegExp, string][]) => all.reduce((s, [a, b]) => { const out = s.replace(a, () => b); assert.notEqual(out, s, `${a} is not in it`); return out }, s)
const node = (d: Doc, id: string) => index(d).get(id)?.node
const LABEL: Record<Way, (text: string) => string> = { React: t => `React.createElement('TextLabel', { Name = 'Note', Text = ${t}, Size = UDim2.fromOffset(20, 10 * 2) })`, Vide: t => `create("TextLabel")({ Name = 'Note', Text = ${t}, Size = UDim2.fromOffset(20, 10 * 2) })`.replace(')({', ') {').replace('})', '}').replace('fromOffset(20, 10 * 2 ', 'fromOffset(20, 10 * 2) '), Fusion: t => `create(scope, 'TextLabel') { Name = 'Note', Text = ${t}, Size = UDim2.fromOffset(20, 10 * 2) }`, Facet: t => `Host.TextLabel { Name = 'Note', Text = ${t}, Size = UDim2.fromOffset(20, 10 * 2) }` }
/** An element by its name, from its first word to the comma after it. */
function piece(code: string, name: string): string { const at = code.indexOf(`Name = "${name}"`), from = code.lastIndexOf('\n', code.lastIndexOf('{\n', at)) + 1, tab = /^\t*/.exec(code.slice(from))![0]; return code.slice(from, code.slice(from).search(new RegExp(`\\n${tab}[})]+(, .*\\))?,\\n`)) + from + code.slice(from).slice(code.slice(from).search(new RegExp(`\\n${tab}[})]+(, .*\\))?,\\n`))).indexOf(',\n') + 2) }

test('what was written says nothing changed, however it is laid out', () => {
  for (const way of WAYS) {
    const s = start(way); assert.deepEqual(back(s, s.code).found, [], way)
    const loose = s.code.replace(/^\t+/gm, '  ').replace(/,\n(\s*[})])/g, '\n$1').replace(/"([\w ]+)"/g, "'$1'").replace(/\n/g, '\r\n').replace(/Color3\.fromRGB\((\d+),(\d+),(\d+)\)/g, 'Color3.fromRGB( $1, $2, $3 )'); assert.deepEqual(back(s, loose).found, [], way)
  }
})
test('values come back: of elements, styles, tokens, samples and every item of a list', () => {
  for (const way of WAYS) {
    const s = start(way), code = swap(s.code, ['Size = UDim2.new(0,100,0,40)', 'Size = UDim2.new(0.5, 0, 0, 44)'], ['"Shop"', "'Store'"], ['TextSize = 14', 'TextSize = 7 * 2 + 4'], ['Color3.fromRGB(68,85,102)', 'Color3.fromHex("#abcdef")'], ['Color3.fromRGB(255,204,0)', 'Color3.new(1, 0, 0)'], ['price = "10"', 'price = "15"'], ['key = "Card1"', 'key = "Shield"']), r = back(s, code)
    assert.deepEqual(r.not, [], way); assert.deepEqual(r.can.sort(), ['Buy: BackgroundColor3 (:Hover)', 'SAMPLES › items › Card1: key'.split(' › ').slice(-2).join(' › '), 'ShopGui › Buy: Size', 'ShopGui › Title: Text', 'Tokens: Gold', 'items › Shield: price', 'items: each item › Price: TextSize'].sort(), way)
    assert.deepEqual([node(r.doc, 'b')!.props!.Size, node(r.doc, 't')!.props!.Text, node(r.doc, 'p0')!.props!.TextSize, node(r.doc, 'p1')!.props!.TextSize, node(r.doc, 'b')!.when![':Hover']!.BackgroundColor3, r.doc.tokens![0]!.value, node(r.doc, 'p1')!.props!.Text, node(r.doc, 'c1')!.name], [[.5, 0, 0, 44], 'Store', 18, 18, '#abcdef', '#ff0000', '15', 'Shield'])
    assert.equal(node(r.doc, 't')!.code!.props!.Text, 'title', 'it is still given by code')
    for (const f of r.found) f.take.forEach(t => t()); let sd = s.sent.doc; for (const f of r.found) sd = apply(sd, f.edits); s.sent.doc = sd; assert.deepEqual(back(s, code, r.doc).found, [], `${way}: nothing is left`)
  }
})
test('elements that were added, deleted and moved, where they are in the code', () => {
  for (const way of WAYS) {
    const s = start(way), title = piece(s.code, 'Title'), price = piece(s.code, 'Row').slice(0, 0), code = swap(s.code, [title, `${LABEL[way]('"Hi"')},\n`]), r = back(s, code); assert.equal(price, ''); assert.deepEqual([r.can, r.not], [['ShopGui › Note: Added TextLabel', 'ShopGui › Title: Deleted TextLabel'], []], way)
    assert.deepEqual(r.doc.screens[0]!.children!.map(c => c.name), ['Note', 'Buy', 'Row']); assert.deepEqual(r.doc.screens[0]!.children![0]!.props, { Text: 'Hi', Size: [0, 20, 0, 20] })
    const buy = piece(s.code, 'Buy'), m = back(s, s.code.replace(title, '').replace(buy, () => buy + title)); assert.deepEqual([m.can, m.not], [['ShopGui: Order of children'], []], way); assert.deepEqual(m.doc.screens[0]!.children!.map(c => c.name), ['Buy', 'Title', 'Row'])
    // In what each item is made from, it goes into all of them.
    const each = back(s, swap(s.code, [piece(s.code, 'Price'), `${piece(s.code, 'Price')}${LABEL[way]('"New"')},\n`])); assert.deepEqual([each.can, each.not], [['items: each item › Note: Added TextLabel'], []], way); const kids = ['c0', 'c1'].map(id => node(each.doc, id)!.children!); assert.deepEqual(kids.map(k => k.map(c => c.name)), [['Price', 'Note'], ['Price', 'Note']]); assert.notEqual(kids[0]![1]!.id, kids[1]![1]!.id)
  }
})
test('code is named and stays out, and does not pass for something else', () => {
  for (const way of WAYS) {
    const s = start(way), title = piece(s.code, 'Title'), bare = title.trim().replace(/,$/, ''), wrap = (x: string) => way === 'React' ? `if props.title then ${x} else nil,\n` : `function() return if props.title then ${x} else nil end,\n`
    let r = back(s, swap(s.code, [title, wrap(bare.replace('TextSize = 30', 'TextSize = 32'))])); assert.deepEqual(r.can, ['ShopGui › Title: TextSize'], way); assert.equal(r.not.length, 1); assert.match(r.not[0]!, /^Title: Code: Code decides whether it is there: .*props\.title then/)
    r = back(s, swap(s.code, ['Size = UDim2.new(0,100,0,40)', 'Size = Theme.size(1, 2)'], ['"Buy",\n', '"Buy",\nAutoLocalize = true,\n'])); assert.deepEqual(r.can, [], way); assert.match(r.not.join('\n'), /Buy: Size: Code works this out now: Theme\.size\(1, 2\)/); assert.match(r.not.join('\n'), /AutoLocalize: The editor does not/)
    // Made somewhere else in the file, it is not gone.
    r = back(s, swap(s.code, [title, 'header,\n'], [/\nlocal function ShopView/, `\nlocal header = ${bare}\nlocal function ShopView`])); assert.deepEqual(r.can, [], way); assert.match(r.not.join('\n'), /Title: Deleted TextLabel: It was moved into code of its own/)
    r = back(s, swap(s.code, [title, `${title}${LABEL[way]('props.note')},\n`], [/$/, '-- mine\n'])); assert.deepEqual(r.can, ['ShopGui › Note: Added TextLabel'], way); assert.match(r.not.join('\n'), /Note: Text: Code works this out now: props\.note/); assert.match(r.not.join('\n'), /Comments.*-- mine/)
    r = back(s, swap(s.code, [title, `${wrap(LABEL[way]('"x"'))}${title}`])); assert.deepEqual(r.can, [], way); assert.match(r.not.join('\n'), /Note: Added TextLabel: Code decides/)
    for (const bad of ['return {}', s.code.slice(0, -400), `${s.code}"`]) { const f = back(s, bad).found; assert.equal(f.length, 1); assert.match(f[0]!.no!, /cannot be read/) }
  }
})
test('what was changed in the design too is said', () => {
  const s = start('React'), code = swap(s.code, ['"Shop"', '"Store"']), r = back(s, code, apply(s.doc, [{ op: 'set', id: 't', props: { Text: 'Market' } }])); assert.equal(r.found[0]!.here, 'Market')
  assert.deepEqual(back(s, code, apply(s.doc, [{ op: 'set', id: 't', props: { Text: 'Store' } }])).found, [])
})
test('the examples are read back as they were written', () => {
  for (const f of ['Loadout', 'Pets', 'Quest complete']) { const d = parse(JSON.parse(readFileSync(new URL(`../examples/${f}.json`, import.meta.url), 'utf8'))); for (const s of d.screens) for (const way of WAYS) { const { code } = toView(d, s.id!, way); assert.deepEqual(viewChanges(d, { doc: d, base: { [s.id!]: wrote(d, s.id!, code) } }, s.id!, code), [], `${f} ${s.name} ${way}`) } }
})
