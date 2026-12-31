import assert from 'node:assert/strict'
import { test } from 'node:test'
import { added, moved, placed, without } from '../src/core/tabs.ts'

test('open files keep their order', () => {
  assert.deepEqual(added(['A', 'B'], 'C', 'A'), ['A', 'C', 'B']); assert.deepEqual(added(['A', 'B'], 'B', 'A'), ['A', 'B']); assert.deepEqual(added([], 'A', ''), ['A']); assert.deepEqual(added(['A'], '', 'A'), ['A'])
  assert.deepEqual(without(['A', 'B', 'C'], 'B'), { all: ['A', 'C'], next: 'C' }); assert.deepEqual(without(['A', 'B'], 'B'), { all: ['A'], next: 'A' }); assert.deepEqual(without(['A'], 'A'), { all: [], next: '' })
  assert.deepEqual(moved(['P/A', 'PP/A', 'B'], 'P/', 'Q/'), ['Q/A', 'PP/A', 'B']); assert.deepEqual(moved(['A', 'P/A'], 'A', 'P/A'), ['P/A'])
  assert.deepEqual(placed(['A', 'B', 'C'], 'A', 3), ['B', 'C', 'A']); assert.deepEqual(placed(['A', 'B', 'C'], 'C', 0), ['C', 'A', 'B']); assert.deepEqual(placed(['A', 'B', 'C'], 'B', 2), ['A', 'B', 'C'])
})
