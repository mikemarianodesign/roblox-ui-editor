import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isSvg, svgSize } from '../src/core/svg.ts'

test('the size of an SVG, and of the bitmap made of it', () => {
  assert.deepEqual(svgSize('24', '24', '0 -960 960 960'), { w: 24, h: 24, viewBox: '0 -960 960 960', bitmap: [256, 256] })
  assert.deepEqual(svgSize(null, null, '0,0,200,100'), { w: 200, h: 100, viewBox: '0 0 200 100', bitmap: [800, 400] })
  assert.deepEqual(svgSize('100%', '100%', '0 0 4000 1000').bitmap, [1024, 256], 'no more than Roblox shows')
  assert.deepEqual([svgSize('50px', null, '0 0 10 20').h, svgSize('1in', '72pt', null).viewBox], [100, '0 0 96 96'])
  assert.deepEqual([svgSize(null, null, null).w, svgSize('0', 'auto', '0 0 0 5').h], [300, 150], 'as a browser does')
  assert.deepEqual(svgSize('4000', '1', null).bitmap, [1024, 1])
})
test('which text is an SVG', () => {
  for (const t of ['<svg width="1">', '<?xml version="1.0"?>\n<!-- made by hand -->\n<!DOCTYPE svg>\n<svg>', '\uFEFF <SVG >']) assert.ok(isSvg(t), t)
  for (const t of ['', 'svg', '<html><svg>', '<svgs>', '{"a":"<svg>"}']) assert.ok(!isSvg(t), t)
})
