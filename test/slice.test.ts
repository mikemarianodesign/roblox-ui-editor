// Finding where a frame can be stretched.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shown, type Picture } from '../src/core/images.ts'
import { cutout, slices, type Raster } from '../src/server/png.ts'

const GOLD = [240, 190, 40, 255], RED = [70, 20, 20, 255]
/** A frame with an edge of 6 and corner blocks of `corner`, and whatever else is drawn on it. */
function frame(w: number, h: number, corner: number, more?: (x: number, y: number) => number[] | null): Raster {
  const px = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y); px.set(more?.(x, y) ?? (dx < 6 || dy < 6 || (dx < corner && dy < corner) ? GOLD : RED), (y * w + x) * 4)
  }
  return { w, h, px }
}

test('the part between the corners is found, just inside them', () => {
  assert.deepEqual(slices(frame(200, 200, 40)), [42, 42, 158, 158])
  const wide = slices(frame(400, 200, 40))!; assert.ok(wide[0] >= 40 && wide[0] < 50 && wide[2] <= 360 && wide[2] > 350, String(wide)); assert.deepEqual([wide[1], wide[3]], [42, 158])
})
test('a little noise is not a corner', () => {
  assert.deepEqual(slices(frame(200, 200, 40, (x, y) => x > 60 && x < 140 && y > 60 && y < 140 ? [70 + (x * 7 + y * 13) % 20, 20, 20, 255] : null)), [42, 42, 158, 158])
})
test('what is hidden under a clear pixel does not count', () => {
  const hole = slices(frame(200, 200, 40, (x, y) => Math.min(x, y, 199 - x, 199 - y) >= 6 && !(Math.min(x, 199 - x) < 40 && Math.min(y, 199 - y) < 40) ? [x, y, 0, 0] : null)); assert.deepEqual(hole, [42, 42, 158, 158])
})
test('the backdrop goes, and a center of the very same color stays', () => {
  const BACK = [255, 0, 255, 255], half = [248, 95, 148, 255], at = (r: Raster, x: number, y: number) => [...r.px.slice((y * r.w + x) * 4, (y * r.w + x) * 4 + 4)]
  const r = cutout(frame(200, 200, 40, (x, y) => { const d = Math.min(x, y, 199 - x, 199 - y); return d < 10 ? BACK : d === 10 ? half : d < 24 ? GOLD : BACK }))!
  assert.equal(at(r, 3, 3)[3], 0); assert.deepEqual(at(r, 100, 100), BACK); assert.deepEqual(at(r, 100, 16), GOLD)
  const edge = at(r, 100, 10); assert.deepEqual(edge.slice(0, 3), GOLD.slice(0, 3), 'no backdrop left in the edge'); assert.ok(edge[3]! > 60 && edge[3]! < 220, String(edge[3]))
  const clear = frame(50, 50, 5, (x, y) => Math.min(x, y, 49 - x, 49 - y) < 5 ? [0, 0, 0, 0] : null); assert.equal(cutout(clear), clear)
  const thin = cutout(frame(200, 200, 40, (x, y) => { const d = Math.min(x, y, 199 - x, 199 - y); return d < 2 ? [255, 0, 255, 0] : d === 2 ? [240, 72, 245, 200] : d < 12 ? [249, 11, 250, 255] : null }))!
  assert.equal(at(thin, 100, 6)[3], 0, 'a backdrop inside a clear edge goes too'); assert.equal(at(thin, 100, 2)[3], 0); assert.deepEqual(at(thin, 20, 20), GOLD)
  assert.equal(cutout(frame(60, 60, 5, (x, y) => [(x * 37) % 256, (y * 53) % 256, (x * y) % 256, 255])), null)
})
test('a gem in the middle of an edge leaves nothing to stretch', () => {
  assert.equal(slices(frame(200, 200, 40, (x, y) => Math.hypot(x - 100, y - 4) < 8 ? [0, 200, 90, 255] : null)), null)
})
test('an image that is all picture is not a frame', () => {
  assert.equal(slices(frame(120, 120, 20, (x, y) => [(x * 37) % 256, (y * 53) % 256, (x * y) % 256, 255])), null)
})
test('a frame is used with its slices, and its corners come out about the same size', () => {
  const p: Picture = { id: 'a'.repeat(12), name: 'Frame', ext: 'png', w: 512, h: 512, bytes: 1, added: 1, uploads: {} }
  assert.deepEqual(shown(p), { Image: 'local://aaaaaaaaaaaa' })
  assert.deepEqual(shown({ ...p, slice: [100, 100, 412, 412] }), { Image: 'local://aaaaaaaaaaaa', ScaleType: 'Slice', SliceCenter: [100, 100, 412, 412], SliceScale: 0.4 })
  assert.equal(shown({ ...p, slice: [20, 20, 492, 492] }).SliceScale, 1)
})
