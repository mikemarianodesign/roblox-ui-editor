// The real server with a stand-in for Roblox and for Codex: an agent's whole day, and nothing leaves this computer.

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { encode } from '../src/server/png.ts'

const free = () => new Promise<number>(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as AddressInfo).port; s.close(() => ok(p)) }) })

test('an agent makes a screen, a picture, an upload and an export', { timeout: 60_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-test-')), uploads: string[] = [], KEY = 'k'.repeat(60); let moderation = 'Reviewing'
  const px = new Uint8Array(64 * 64 * 4); for (let y = 16; y < 48; y++) for (let x = 16; x < 48; x++) px.set([255, 200, 0, 255], (y * 64 + x) * 4); writeFileSync(join(dir, 'art.png'), encode({ w: 64, h: 64, px }))
  const codex = join(dir, 'codex'); writeFileSync(codex, `#!/bin/sh\nif [ "$1" = login ]; then echo "Logged in using ChatGPT"; else cp "${dir}/art.png" picture.png; fi\n`); chmodSync(codex, 0o755)
  const roblox = createServer((q, s) => {
    const b: Buffer[] = []; q.on('data', d => b.push(d)).on('end', () => {
      const send = (v: object, code = 200) => s.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(v))
      if (q.url!.endsWith('/introspect')) return send({ name: 'test key', authorizedUserId: 77, enabled: true, expired: false, scopes: [{ name: 'asset', operations: ['read', 'write'] }] })
      assert.equal(q.headers['x-api-key'], KEY)
      if (q.method === 'POST') { uploads.push(Buffer.concat(b).toString('latin1')); return uploads.length === 1 ? send({ message: 'slow down' }, 429) : send({ operationId: 'op1', done: false }) }
      send({ done: true, response: { assetId: '4242', moderationResult: { moderationState: moderation } } })
    })
  }); await new Promise<void>(ok => roblox.listen(0, '127.0.0.1', ok))
  const port = await free(), at = `http://127.0.0.1:${port}`
  const p = spawn(process.execPath, ['src/server/main.ts'], { env: { ...process.env, ROBLOX_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', RBXUI_PORT: String(port), RBXUI_FILES: join(dir, 'files'), RBXUI_SETTINGS: join(dir, 'settings.json'), RBXUI_CODEX: codex, RBXUI_ROBLOX_API: `http://127.0.0.1:${(roblox.address() as AddressInfo).port}` }, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(async () => { const over = new Promise(ok => p.on('exit', ok)); p.kill(); roblox.close(); roblox.closeAllConnections(); await over; rmSync(dir, { recursive: true, force: true }) })
  await new Promise<void>((ok, no) => { p.stdout.on('data', d => { if (String(d).includes('is at')) ok() }); p.on('exit', c => no(new Error(`stopped with ${c}`))) })
  const post = async (what: string, body: object) => { const r = await fetch(`${at}/api/${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json() as any; if (!r.ok) throw new Error(j.error); return j }

  const c = new Client({ name: 'test', version: '1' }); await c.connect(new StreamableHTTPClientTransport(new URL(`${at}/mcp`)))
  const call = async (name: string, args: object = {}) => { const r = await c.callTool({ name, arguments: args as any }) as any, said = r.content.filter((x: any) => x.type === 'text').map((x: any) => x.text).join('\n'); if (r.isError) throw new Error(said); return said as string }
  assert.ok((await c.listTools()).tools.length >= 15); assert.match(c.getInstructions()!, /FIRST call guide/); assert.match(await call('guide'), /real Roblox instances[\s\S]*local:\/\//); assert.match(await call('guide', { topic: 'sharing' }), /^Sharing/)

  await call('new_file', { name: 'Shop', empty: true })
  await call('apply_edits', { note: 'Coins', edits: [{ op: 'add', node: { class: 'ScreenGui', name: 'Hud' } }, { op: 'add', in: 'Hud', node: { class: 'ImageLabel', name: 'Coin', props: { Size: [0, 48, 0, 48] } } }] })
  await assert.rejects(call('apply_edits', { edits: [{ op: 'set', id: 'Coin', props: { Image: 'local://ffffffffffff' } }] }), /There is no image/)
  await assert.rejects(call('apply_edits', { edits: [{ op: 'set', id: 'Coin', props: { Colour: '#ffffff' } }] }), /has no Colour/)
  const made = await call('generate_image', { name: 'Gold coin', prompt: 'A chunky gold coin', use_in: 'Coin' }), ref = /local:\/\/[a-z0-9]{12}/.exec(made)![0]
  assert.match(made, /36 × 36/, 'cut out and trimmed'); assert.match(await call('get_document'), new RegExp(ref))

  // A frame comes with the part of it that stretches, and is set up where it is used.
  const F = 120, f = new Uint8Array(F * F * 4); for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) { const e = Math.min(x, y, F - 1 - x, F - 1 - y), corner = Math.min(x, F - 1 - x) < 30 && Math.min(y, F - 1 - y) < 30; f.set(e < 10 ? [255, 0, 255, 255] : e < 16 || corner ? [240, 190, 40, 255] : [70, 20, 20, 255], (y * F + x) * 4) }
  writeFileSync(join(dir, 'art.png'), encode({ w: F, h: F, px: f }))
  await call('apply_edits', { edits: [{ op: 'add', in: 'Hud', node: { class: 'ImageLabel', name: 'Panel' } }] })
  const panel = await call('generate_image', { name: 'Gold frame', prompt: 'A gold frame', nine_slice: true, use_in: 'Panel' }); assert.match(panel, /104 × 104/, 'the backdrop is gone'); assert.match(panel, /"SliceCenter":\[23,23,81,81\]/)
  assert.match(await call('get_document'), /SliceCenter/); await call('apply_edits', { edits: [{ op: 'delete', id: 'Panel' }] })

  assert.match(await call('list_images'), /Gold coin/); assert.match(await call('get_properties', { class: 'Frame' }), /ClipsDescendants/); assert.match(await call('get_properties'), /ScreenGui/); await call('list_fonts')

  // Without a key, and then without a browser to ask in, nothing goes up.
  await assert.rejects(call('upload_images'), /No key yet/)
  await assert.rejects(post('settings', { robloxKey: 'not a key' }), /not a Roblox API key/)
  const set = await post('settings', { robloxKey: KEY }); assert.equal(set.roblox.owner, 'user:77'); assert.ok(!JSON.stringify(set).includes(KEY)); assert.equal(statSync(join(dir, 'settings.json')).mode & 0o777, 0o600)
  await assert.rejects(call('upload_images'), /open http/); await assert.rejects(call('export'), /not on Roblox yet: Gold coin/); assert.equal(uploads.length, 0)

  // A tab that answers as a person would.
  let yes = false; const asked: any[] = [], ac = new AbortController(), ev = await fetch(`${at}/api/events`, { signal: ac.signal }); t.after(() => ac.abort())
  void (async () => { let s = ''; for await (const d of ev.body as any) { s += Buffer.from(d).toString(); let i; while ((i = s.indexOf('\n\n')) >= 0) { const m = s.slice(0, i); s = s.slice(i + 2); if (!m.startsWith('data: ')) continue; const j = JSON.parse(m.slice(6)); if (j.type === 'job') { asked.push(j); await post('answer', { id: j.id, value: j.kind === 'approve' ? yes : [{ png: 'aGk=', problems: ['x'], note: 'n' }] }) } } } })().catch(() => {})
  await assert.rejects(call('upload_images'), /said no/); assert.equal(uploads.length, 0)
  yes = true; assert.match(await call('upload_images'), /Gold coin: rbxassetid:\/\/4242/)
  assert.equal(uploads.length, 2, 'the one that was turned away for being too many was sent again'); assert.match(uploads[1]!, /"displayName":"Gold coin"/); assert.match(uploads[1]!, /"userId":"77"/)
  assert.match(await call('upload_images'), /already has all/)
  assert.match(await call('get_screenshot', { devices: ['iphone_7:portrait'] }), /Problems:\n- x/); assert.equal(asked.at(-1).devices[0].upright, true)
  // A second file: the coin copied into it, looked at though it is off, and the file renamed.
  await call('new_file', { name: 'Two' }); assert.match(await call('apply_edits', { edits: [{ op: 'copy', from: 'Shop', id: 'Coin', in: 'Screen' }, { op: 'set', id: 'Coin', props: { Visible: false } }] }), /Added: Coin/)
  assert.match(await call('get_screenshot'), /Hidden here: Screen\/Coin/); await call('get_screenshot', { element: 'Coin' }); assert.equal(asked.at(-1).doc.screens[0].children[0].props.Visible, true); assert.match(await call('get_document'), /"Visible":false/)
  await call('rename_file', { name: 'Coins' }); assert.match(await call('list_files'), /"open": ?"Coins"/); assert.match(await call('duplicate_file', { to: 'Coins old', stay: true }), /“Coins” is open/); await call('open_file', { file: 'Shop' }); assert.match(await call('open_file', { name: 'Shop' }), /Opened “Shop”/); await assert.rejects(call('open_file'), /Say which file/); await assert.rejects(call('sync', { to: 'place', without_images: true }), /only for to studio/)
  const wrote = /Wrote (.*\.rbxmx)\./.exec(await call('export'))![1]!, file = readFileSync(wrote, 'utf8'); assert.match(file, /rbxassetid:\/\/4242/); assert.ok(!file.includes('local://'))

  await post('settings', { agents: false }); await assert.rejects(call('list_files'), /turned off/)
  const evil = await fetch(`${at}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' }); assert.equal(evil.status, 403)
})
