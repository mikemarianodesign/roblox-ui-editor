import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { edits, outline } from '../src/core/agent.ts'
import { familyOf, fontName, fontWords, nearest, STORE, storeFamilies } from '../src/core/fonts.ts'
import { fontUrl } from '../src/core/model.ts'

const poppins = `rbxassetid://${STORE.find(f => f.name === 'Poppins')!.id}`
test('a font is meant by its name, however it is spaced', () => {
  assert.equal(familyOf('poppins'), poppins); assert.equal(familyOf('Fredoka One'), 'FredokaOne'); assert.equal(familyOf('Builder Sans'), 'BuilderSans')
  assert.equal(familyOf(poppins), poppins); assert.equal(familyOf('rbxasset://fonts/families/Arimo.json'), 'Arimo'); assert.equal(familyOf('Helvetica'), 'Helvetica')
  assert.equal(fontName(poppins), 'Poppins'); assert.equal(fontWords({ family: poppins, weight: 700, italic: true }), 'Poppins 700 italic'); assert.equal(fontUrl(poppins), poppins)
})
test('the store is complete, and what Studio has is not listed twice', () => {
  assert.equal(STORE.length, 92); assert.equal(storeFamilies().length, 87); assert.equal(new Set(STORE.map(f => f.id)).size, 92)
  for (const f of STORE) assert.ok(f.faces.length && f.kind && (f.twin || f.kb > 0), f.name)
  assert.equal(nearest([300, 400, 700], 600), 700); assert.equal(nearest([], 600), 400)
})
test('an agent writes and reads names, the file keeps the address', () => {
  const r = edits({ version: 1, screens: [{ class: 'ScreenGui', id: 's', name: 'S' }] }, [{ op: 'add', in: 's', node: { class: 'TextLabel', name: 'T', props: { FontFace: { family: 'poppins', weight: 700 } } } }] as any)
  const t = r.doc.screens[0]!.children![0]!; assert.deepEqual(t.props!.FontFace, { family: poppins, weight: 700 }); assert.match(outline(r.doc.screens), /"family":"Poppins"/)
})
test('a font is downloaded once and kept; what is not a font is not', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-fonts-')); let asked = 0
  const s = createServer((q, r) => { asked++; q.url!.endsWith('=7') ? r.end(Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.alloc(20)])) : q.url!.endsWith('=8') ? r.end('<html>') : (r.statusCode = 404, r.end()) }); await new Promise<void>(o => s.listen(0, '127.0.0.1', o))
  process.env.RBXUI_FONTS = dir; process.env.RBXUI_ASSETS = `http://127.0.0.1:${(s.address() as any).port}/?id=`
  try {
    const { Fonts } = await import('../src/server/fonts.ts'), f = new Fonts('/nowhere')
    const [a, b] = await Promise.all([f.asset('7'), f.asset('7')]); assert.equal(a.type, 'font/ttf'); assert.equal(b.data.length, 24); await f.asset('7'); assert.equal(asked, 1); assert.deepEqual(readdirSync(dir), ['7'])
    await assert.rejects(f.asset('8'), /not a font/); await assert.rejects(f.asset('9'), /404/); await assert.rejects(f.asset('../7'), /Not an asset/); assert.deepEqual(readdirSync(dir), ['7'])
    const before = asked; assert.equal(JSON.parse((await f.asset(poppins.slice(13))).data.toString()).name, 'Poppins'); assert.equal(asked, before)
  } finally { s.close(); rmSync(dir, { recursive: true }) }
})
