// Projects: two agents that never touch each other's files, and what goes along when a file or a project moves.

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { encode } from '../src/server/png.ts'
import { standIn } from './stand-in.ts'

const free = () => new Promise<number>(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as AddressInfo).port; s.close(() => ok(p)) }) })
const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise(ok => setTimeout(ok, 20)); assert.ok(f(), 'it came in time') }

test('agents stay in their projects', { timeout: 60_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'rbxui-projects-')), files = join(dir, 'files'), roblox = await standIn(), port = await free(), at = `http://127.0.0.1:${port}`
  const boot = async () => { const p = spawn(process.execPath, ['src/server/main.ts'], { env: { ...process.env, ROBLOX_API_KEY: 'k'.repeat(60), OPENAI_API_KEY: '', GEMINI_API_KEY: '', RBXUI_PORT: String(port), RBXUI_FILES: files, RBXUI_SETTINGS: join(dir, 'settings.json'), RBXUI_ROBLOX_API: `http://127.0.0.1:${roblox.port}` }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise<void>((ok, no) => { p.stdout.on('data', d => { if (String(d).includes('is at')) ok() }); p.on('exit', c => no(new Error(`stopped with ${c}`))) }); return p }
  let p = await boot(); const halt = async () => { const over = new Promise(ok => p.on('exit', ok)); p.kill(); await over }
  const ends: (() => void)[] = []; t.after(async () => { ends.forEach(f => f()); await halt(); roblox.close(); rmSync(dir, { recursive: true, force: true }) })
  const post = async (what: string, body: object) => { const r = await fetch(`${at}/api/${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json() as any; if (!r.ok) throw new Error(j.error); return j }
  const get = async (what: string) => (await fetch(`${at}/api/${what}`)).json() as any
  const agent = async (name: string) => { const c = new Client({ name, version: '1' }); await c.connect(new StreamableHTTPClientTransport(new URL(`${at}/mcp`))); return async (tool: string, args: object = {}) => { const r = await c.callTool({ name: tool, arguments: args as any }) as any, said = r.content.filter((x: any) => x.type === 'text').map((x: any) => x.text).join('\n'); if (r.isError) throw new Error(said); return said as string } }
  /** A browser tab, as far as the server can tell. */
  const tab = async (id: string) => { const ac = new AbortController(), heard: any[] = [], ev = await fetch(`${at}/api/events?tab=${id}`, { signal: ac.signal }); ends.push(() => ac.abort()); void (async () => { let s = ''; for await (const d of ev.body as any) { s += Buffer.from(d).toString(); let i; while ((i = s.indexOf('\n\n')) >= 0) { const m = s.slice(0, i); s = s.slice(i + 2); if (m.startsWith('data: ')) heard.push(JSON.parse(m.slice(6))) } } })().catch(() => {}); return heard }
  const label = (name: string) => ({ edits: [{ op: 'add', in: 'Screen', node: { class: 'TextLabel', name } }] })

  // The same file name in two games, and calls without a name, turn by turn.
  const one = await agent('claude-code'), two = await agent('codex')
  assert.match(await one('new_file', { name: 'HUD', project: 'Station' }), /Made “Station\/HUD”/); assert.match(await two('new_file', { name: 'Hat Game/HUD' }), /Made “Hat Game\/HUD”/)
  assert.match(await one('apply_edits', label('Oxygen')), /Station\/HUD/); assert.match(await two('apply_edits', label('Hats')), /Hat Game\/HUD/); assert.match(await one('apply_edits', { file: 'HUD', ...label('Power') }), /Station\/HUD/)
  const a = await one('get_document'), b = await two('get_document'); assert.match(a, /Oxygen/); assert.match(a, /Power/); assert.doesNotMatch(a, /Hats/); assert.match(b, /Hats/); assert.doesNotMatch(b, /Oxygen/)
  // Naming another project's file is not enough to change it, only to read it; opening it is.
  await assert.rejects(one('apply_edits', { file: 'Hat Game/HUD', ...label('X') }), /not in the project “Station”.*Nothing was changed/); assert.match(await one('get_document', { file: 'Hat Game/HUD' }), /Hats/)
  await two('new_file', { name: 'Shop' }); await assert.rejects(one('apply_edits', { file: 'Shop', ...label('X') }), /There is “Hat Game\/Shop”/)
  assert.match(await one('list_files'), /"you_work_in":"Station"/)

  // What the person looks at is what an agent means only in its own project, and a tab is not taken to another.
  const heard = await tab('t1'); await post('showing', { name: 'Hat Game/HUD', tab: 't1' })
  assert.match(await one('get_document'), /Station\/HUD/); assert.match(await two('get_document'), /Hat Game\/HUD/, 'chosen by the person after Shop was made')
  await one('new_file', { name: 'Map' }); await until(() => heard.some(m => m.type === 'elsewhere' && m.name === 'Station/Map')); assert.ok(!heard.some(m => m.type === 'open'))
  await two('open_file', { file: 'Shop' }); await until(() => heard.some(m => m.type === 'open' && m.name === 'Hat Game/Shop'))
  const three = await agent('new'); assert.match(await three('get_document'), /Hat Game\/Shop/, 'a new agent starts with what the tab shows')

  // Images are a project's own. They come along with a copy and with a file that moves.
  const S = 32, px = new Uint8Array(S * S * 4).fill(200), png = join(dir, 'a.png'); writeFileSync(png, encode({ w: S, h: S, px })); const ref = /local:\/\/[a-z0-9]{12}/.exec(await one('import_image', { path: png, name: 'Badge' }))![0]
  await one('open_file', { file: 'HUD' }); await one('apply_edits', { edits: [{ op: 'add', in: 'Screen', node: { class: 'ImageLabel', name: 'Badge', props: { Image: ref } } }] })
  assert.match(await one('list_images'), /Badge/); assert.doesNotMatch(await two('list_images'), /Badge/)
  await two('apply_edits', { edits: [{ op: 'copy', from: 'Station/HUD', id: 'Badge', in: 'Screen' }] }); assert.match(await two('list_images'), /Badge/)
  // Pasting in the page is an edit like any other.
  await post('newproject', { name: 'Third' }); await post('create', { name: 'Third/A' }); assert.equal((await get('images?project=Third')).images.length, 0); await post('edit', { name: 'Third/A', edits: [{ op: 'add', parent: null, index: 1, node: { class: 'ScreenGui', name: 'Pasted', id: 'pasted01', children: [{ class: 'ImageLabel', name: 'B', id: 'pasted02', props: { Image: ref } }] } }] }); assert.deepEqual((await get('images?project=Third')).images.map((x: any) => x.name), ['Badge']); await post('trashproject', { name: 'Third' })
  await post('move', { name: 'Station/HUD', to: null }); assert.ok(existsSync(join(files, 'HUD.rbxui.json'))); assert.deepEqual((await get('images')).images.map((x: any) => x.name), ['Badge']); assert.match(await one('apply_edits', label('Later')), /Done in “HUD”/, 'the agent goes along with its file')
  assert.match(await one('move_file', { project: 'Station' }), /now “Station\/HUD”/); assert.ok((await post('undo', { name: 'Station/HUD' })).canRedo, 'undo goes along too')

  // One place for all of a project, and none for the other.
  assert.equal((await post('syncto', { name: 'Station/HUD', place: '123' })).place.name, 'Hat Game'); const st = await get('sync?name=Station/Map'); assert.equal(st.place.place, '123'); assert.equal(st.project, 'Station'); assert.equal((await get('sync?name=Hat%20Game/HUD')).place, null)
  assert.ok('done' in await post('syncplace', { name: 'Station/Map' })); assert.equal((await get('sync?name=Station/Map')).place.same, true); assert.equal((await get('sync?name=Station/HUD')).place.same, false)

  // A file brings its place to a project that has none; one that has a place keeps it, and says so.
  await post('create', { name: 'Loose' }); await post('syncto', { name: 'Loose', place: '123' }); await post('create', { name: 'Plain' }); await post('newproject', { name: 'Fresh' })
  assert.equal((await post('move', { name: 'Plain', to: 'Fresh' })).note, undefined); assert.equal((await get('sync?name=Fresh/Plain')).place, null)
  assert.match((await post('move', { name: 'Loose', to: 'Fresh' })).note, /^Fresh now syncs to its place, “Hat Game”/); for (const f of ['Loose', 'Plain']) assert.equal((await get(`sync?name=Fresh/${f}`)).place.place, '123')
  await post('move', { name: 'Fresh/Loose', to: null }); assert.equal((await get('sync?name=Loose')).place.place, '123'); assert.equal((await post('move', { name: 'Loose', to: 'Fresh' })).note, undefined, 'the same place')
  { const at = join(files, 'Fresh', 'project.json'), p = JSON.parse(readFileSync(at, 'utf8')); writeFileSync(at, JSON.stringify({ place: { ...p.place, place: '456', name: 'Other' } })) }
  await post('create', { name: 'Late' }); await post('syncto', { name: 'Late', place: '123' }); assert.match((await post('move', { name: 'Late', to: 'Fresh' })).note, /now syncs to “Other”, the place of Fresh, and not to “Hat Game”/); assert.equal((await get('sync?name=Fresh/Late')).place.place, '456')
  await post('move', { name: 'Fresh/Late', to: 'Hat Game' }); assert.equal((await get('sync?name=Hat%20Game/Late')).place, null, 'the place stays with the project'); await post('trashproject', { name: 'Fresh' }); await post('trash', { name: 'Hat Game/Late' })

  // A cover: a file or an image of the project. It follows a rename, and neither it nor the place takes the other away.
  const cover = async () => (await get('browse')).projects.find((x: any) => x.name === 'Station').cover, badge = ref.slice(8)
  assert.equal(await cover(), null); await post('cover', { name: 'Station', image: badge }); assert.deepEqual(await cover(), { image: badge, w: S, h: S }); await post('cover', { name: 'Station', file: 'Station/Map' }); await post('rename', { name: 'Station/Map', to: 'Chart' }); assert.deepEqual(await cover(), { file: 'Station/Chart' })
  assert.equal((await get('sync?name=Station/HUD')).place.place, '123'); await post('syncto', { name: 'Station/HUD', place: '123' }); assert.deepEqual(await cover(), { file: 'Station/Chart' })
  for (const bad of [{ file: 'Hat Game/HUD' }, { file: 'Station/Nope' }, { image: 'aaaaaaaaaaaa' }]) await assert.rejects(post('cover', { name: 'Station', ...bad })); assert.deepEqual(await cover(), { file: 'Station/Chart' })
  await post('duplicate', { name: 'Station/Chart' }); const extra = (await get('browse')).files.map((f: any) => f.name).find((n: string) => /^Station\/Chart ./.test(n)); await post('cover', { name: 'Station', file: extra }); await post('trash', { name: extra }); assert.equal(await cover(), null); await post('cover', { name: 'Station', file: 'Station/Chart' }); await post('cover', { name: 'Station' }); assert.equal(await cover(), null)
  await post('rename', { name: 'Station/Chart', to: 'Map' })

  // Another name for the project, with an agent in it.
  await post('renameproject', { name: 'Station', to: 'Deep Station' }); assert.match(await one('apply_edits', label('After')), /Deep Station\/HUD/); assert.match(await one('list_images'), /Badge/); assert.equal((await get('sync?name=Deep%20Station/Map')).place.same, true); assert.ok(!existsSync(join(files, 'Station')))
  for (const bad of ['Images', '../x', 'a/b', '.x', 'deep station', '']) await assert.rejects(post('newproject', { name: bad })); await assert.rejects(post('edit', { name: '../files/HUD', edits: [] })); await assert.rejects(post('create', { name: 'Nowhere/HUD' }), /no project/); await assert.rejects(post('undo', { name: 'deep station/HUD' }), /no file|no project/i)

  // After a restart it is not guessed where an agent was.
  await halt(); p = await boot(); await assert.rejects(one('apply_edits', label('Lost')), /restarted.*Nothing was changed/); await one('open_file', { file: 'Deep Station/HUD' }); assert.match(await one('apply_edits', label('Found')), /Deep Station\/HUD/)

  await post('trashproject', { name: 'Hat Game' }); assert.deepEqual(readdirSync(join(files, 'Trash')).sort(), ['Chart copy.rbxui.json', 'Fresh', 'Hat Game', 'Late.rbxui.json', 'Third']); assert.ok(existsSync(join(files, 'Trash', 'Hat Game', 'Images', 'images.json'))); await assert.rejects(two('open_file', { file: 'Hat Game/HUD' }), /no file/)
  assert.deepEqual((await get('browse')).projects.map((x: any) => [x.name, x.files, x.place]), [['Deep Station', 2, 'Hat Game']]); assert.ok(!readFileSync(join(files, 'Deep Station', 'project.json'), 'utf8').includes('kkk'))
})
