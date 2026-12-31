// Images by Gemini, against a stand-in for Google.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { make, makerStatus } from '../src/server/maker.ts'
import { decode, encode } from '../src/server/png.ts'
import { Settings } from '../src/server/settings.ts'

const KEY = 'AQ.stand-in_key-that-is-not-real-0123456789'
const dot = () => { const w = 64, px = Buffer.alloc(w * w * 4); for (let y = 16; y < 48; y++) for (let x = 16; x < 48; x++) px.set([255, 80, 20, 255], (y * w + x) * 4); return encode({ w, h: w, px } as never) }

test('Gemini makes an image, and its errors say what to do', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-gemini-')), asked: { path: string; key: string; body: any }[] = []; let answer: [number, object] = [200, {}]
  const google = createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { asked.push({ path: q.url!, key: String(q.headers['x-goog-api-key']), body: JSON.parse(b) }); r.writeHead(answer[0], { 'content-type': 'application/json' }).end(JSON.stringify(answer[1])) }) })
  await new Promise<void>(o => google.listen(0, '127.0.0.1', o)); t.after(() => { google.close(); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(process.env, { RBXUI_GEMINI_API: `http://127.0.0.1:${(google.address() as AddressInfo).port}`, RBXUI_CODEX: join(dir, 'none'), OPENAI_API_KEY: '', GEMINI_API_KEY: '' })
  const s = new Settings(join(dir, 'settings.json')); assert.equal((await makerStatus(s)).using, null)
  assert.throws(() => s.set({ geminiKey: 'sk-0123456789012345678901234567890123' }), /not a Gemini API key/)
  s.set({ geminiKey: KEY }); assert.equal((await makerStatus(s)).using, 'gemini', 'the only one there is')
  s.set({ openaiKey: 'sk-01234567890123456789' }); assert.equal((await makerStatus(s)).using, 'openai'); s.set({ images: 'gemini' }); assert.equal((await makerStatus(s)).using, 'gemini', 'the one that was chosen')

  const ok: [number, object] = [200, { steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: 'Here' }, { type: 'image', mime_type: 'image/png', data: dot().toString('base64') }] }] }]
  answer = ok; const r = await make(s, { prompt: 'An orange gem', clear: true, size: 512 }), got = decode(r.png)!
  assert.equal(r.by, 'gemini'); assert.equal(r.note, undefined); assert.ok(got.w < 64, 'trimmed')
  const q = asked[0]!; assert.equal(q.path, '/v1beta/interactions'); assert.equal(q.key, KEY); assert.equal(q.body.store, false); assert.equal(q.body.response_format.background, 'transparent'); assert.equal(q.body.response_format.aspect_ratio, '1:1'); assert.ok(!JSON.stringify(q.body).includes(KEY))

  const like = join(dir, 'like.png'); writeFileSync(like, dot()); await make(s, { prompt: 'A wide frame', slice: true, shape: 'landscape', like: [like], draft: true, clear: true })
  const f = asked[1]!.body; assert.equal(f.response_format.background, 'transparent', 'a frame needs no backdrop to cut away'); assert.doesNotMatch(f.input[1].text, /magenta|#00FF00/); assert.equal(f.response_format.aspect_ratio, '3:2'); assert.equal(f.input[0].type, 'image'); assert.equal(f.generation_config.thinking_level, 'minimal')

  answer = [400, { error: { message: 'API key not valid. Please pass a valid API key.' } }]; await assert.rejects(make(s, { prompt: 'An orange gem' }), /turned the key down/)
  answer = [429, { error: { message: 'You exceeded your current quota' } }]; await assert.rejects(make(s, { prompt: 'An orange gem' }), /limit for this key.*billing/)
  answer = [429, { error: { message: 'Rate limit exceeded (limit: 0 requests per day on Free Tier)' } }]; await assert.rejects(make(s, { prompt: 'An orange gem' }), /free tier, which makes no images/)
  answer = [200, { steps: [{ type: 'model_output', content: [{ type: 'text', text: 'I can’t make that' }] }] }]; await assert.rejects(make(s, { prompt: 'An orange gem' }), /no image: I can’t make that/)
})

test('the editor never gives the Gemini key back', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-gemini-')), port = 41000 + Math.floor(Math.random() * 8000), at = `http://127.0.0.1:${port}/api/settings`
  const p = spawn(process.execPath, ['src/server/main.ts'], { env: { ...process.env, ROBLOX_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', RBXUI_CODEX: join(dir, 'none'), RBXUI_PORT: String(port), RBXUI_FILES: join(dir, 'files'), RBXUI_SETTINGS: join(dir, 'settings.json') }, stdio: 'ignore' })
  t.after(() => { p.kill(); rmSync(dir, { recursive: true, force: true }) })
  for (let i = 0; ; i++) try { await fetch(at); break } catch (e) { if (i > 60) throw e; await new Promise(o => setTimeout(o, 100)) }
  const set = await (await fetch(at, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ geminiKey: KEY }) })).text(), got = await (await fetch(at)).text()
  for (const s of [set, got]) { assert.ok(!s.includes(KEY)); assert.equal(JSON.parse(s).has.gemini, true) }
})
