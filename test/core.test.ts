import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { breaks, layout, type Box } from '../src/core/layout.ts'
import { check } from '../src/core/model.ts'
import { luaString, toLuau, toRbxmx } from '../src/core/export.ts'
import { layoutScene, scenes } from '../spike/scenes.ts'

const width = (s: string) => s.length * 10

test('every layout lands where Studio put it', () => {
  const real = JSON.parse(readFileSync('test/fixtures/studio-layout.json', 'utf8'))
  const same = (r: any, b: Box, path: string) => {
    if (r.rect) [b.x, b.y, b.w, b.h].forEach((v, i) => assert.ok(Math.abs(v - r.rect[i]) <= 1.01, `${path}: Studio ${r.rect}, ours ${[b.x, b.y, b.w, b.h]}`))
    assert.equal(b.children.length, r.children.length, path)
    for (const c of r.children) same(c, b.children.find(x => x.node.name === c.name)!, `${path}/${c.name}`)
  }
  same(real.Layout, layout(layoutScene, real.viewport[0], real.viewport[1], width), 'Layout')
})
test('text breaks at spaces, and inside a word only when it must', () => {
  const lines = (s: string, wrap: number) => breaks(s, (a, b) => width(s.slice(a, b)), wrap).map(([a, b]) => s.slice(a, b))
  assert.deepEqual(lines('one two three', 70), ['one two', 'three'])
  assert.deepEqual(lines('abcdefgh', 50), ['abcde', 'fgh'])
})
test('a wrong property is refused by name', () => {
  assert.deepEqual(scenes.flatMap(s => check(s)), [])
  assert.match(check({ class: 'Frame', name: 'A', props: { Colour: '#fff' } })[0]!, /Frame has no Colour/)
})
test('names and text cannot break out of an export', () => {
  const n = { class: 'TextLabel', name: 'a"<b>', props: { Text: '"]] end\n<x> é' } }
  assert.ok(!toRbxmx([n]).includes('<x>'))
  assert.ok(toLuau(n).includes('"\\034]] end\\010<x> \\195\\169"'))
  assert.equal(luaString('\\'), '"\\092"')
})
