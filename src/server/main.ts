// The whole tool, on this computer only: the page, the files, and the fonts and images of the Studio installed here.

import { spawn } from 'node:child_process'
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { createServer as http, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { content } from './find.ts'
import { preview, start as example } from './examples.ts'
import { Fonts } from './fonts.ts'
import { refusal } from './guard.ts'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { Library } from './library.ts'
import { makerStatus, stopAll } from './maker.ts'
import { Jobs, Page } from './page.ts'
import { keyInfo } from './roblox.ts'
import { Settings } from './settings.ts'
import { Store } from './store.ts'
import { Sync } from './sync.ts'
import { tools } from './tools.ts'
import { Work } from './work.ts'

const PORT = Number(process.env.RBXUI_PORT ?? 47620), root = fileURLToPath(new URL('../..', import.meta.url))
const store = new Store(), settings = new Settings(), page = new Page(`http://localhost:${PORT}`), jobs = new Jobs(), fonts = new Fonts(content)
const library = new Library(store.folder, () => page.tell({ type: 'images' })), work = new Work(store, library, settings), sync = new Sync(work)
store.listen(e => page.tell(e))
let agentAt = 0, agentName = ''

/** What the settings show. A key is never sent back, only what it is. */
async function choices(again = false) {
  const { openaiKey, robloxKey, robloxKeyFile, ...rest } = settings.now, [roblox, maker] = await Promise.all([keyInfo(settings, again), makerStatus(settings, again)])
  return { ...rest, has: { roblox: !!(robloxKey || robloxKeyFile), openai: !!openaiKey }, keyFile: robloxKeyFile, roblox, maker, agentAt }
}
async function library_() { void work.recheck().catch(() => {}); const k = await keyInfo(settings); return { images: library.list(), owner: k.owner ?? null } }

const TYPES: Record<string, string> = { '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf' }
function studioFile(url: string, res: ServerResponse) {
  const [, kind, rest] = /^\/(rbxfonts|rbxcontent)\/(.+)/.exec(url)!, from = content(); if (!from) return void res.writeHead(404).end()
  const base = join(from, kind === 'rbxfonts' ? 'fonts' : ''), f = normalize(join(base, rest!)), type = TYPES[extname(f).toLowerCase()]
  if (!f.startsWith(base + (base.endsWith(sep) ? '' : sep)) && !f.startsWith(normalize(base))) return void res.writeHead(404).end()
  if (!type || f.includes('\0') || !existsSync(f)) return void res.writeHead(404).end()
  res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=86400' }); createReadStream(f).on('error', () => res.destroy()).pipe(res)
}

/** The image behind an asset id. Roblox will not answer a browser, so it is asked from here; only the id is sent. */
const fetched = new Map<string, Promise<Buffer>>()
function picture(id: string): Promise<Buffer> {
  const have = fetched.get(id); if (have) return have
  const p = (async () => {
    for (let i = 0; i < 5; i++) {
      const r = await fetch(`https://thumbnails.roblox.com/v1/assets?assetIds=${id}&size=700x700&format=Png&isCircular=false`, { signal: AbortSignal.timeout(8000) }), d = (await r.json() as any).data?.[0]
      if (d?.state === 'Completed') { const u = new URL(d.imageUrl); if (!/(^|\.)rbxcdn\.com$/.test(u.hostname)) throw new Error('Unexpected address'); return Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(8000) })).arrayBuffer()) }
      if (d?.state !== 'Pending') break
      await new Promise(ok => setTimeout(ok, 700))
    }
    throw new Error(`Roblox has no image for ${id}`)
  })()
  fetched.set(id, p); p.catch(() => fetched.delete(id)); return p
}

const body = (req: IncomingMessage) => new Promise<any>((ok, no) => {
  const b: Buffer[] = []; let n = 0
  req.on('data', (d: Buffer) => { n += d.length; if (n > 30e6) { no(new Error('That is too much at once')); req.destroy() } else b.push(d) })
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(b).toString() || '{}')) } catch { no(new Error('Not JSON')) } }); req.on('error', no)
})
/** Another name for a file, wherever it is known by the old one. */
function renamed(name: string, to: string) { const s = store.rename(name, to); sync.renamed(name, s.name); if (page.showing === name) page.showing = s.name; return s }
const does: Record<string, (b: any) => unknown> = {
  edit: b => store.edit(b.name, b.edits), undo: b => store.undo(b.name), redo: b => store.redo(b.name),
  create: b => store.create(b.name, b.doc), example: b => example(String(b.name), store, library), duplicate: b => store.duplicate(b.name), rename: b => renamed(b.name, b.to), trash: b => { store.trash(b.name); sync.gone(b.name); return {} },
  showing: b => { store.read(b.name); page.showing = b.name; return {} }, answer: b => page.answer(b),
  settings: async b => { settings.set(b); return choices(true) },
  import: b => library.add(String(b.name ?? ''), Buffer.from(String(b.data ?? ''), 'base64')), renameimage: b => { library.rename(b.id, String(b.name)); return {} }, trashimage: b => { library.remove(b.id); return {} },
  make: b => work.make(String(b.name), { prompt: String(b.prompt), clear: !!b.clear, slice: !!b.slice, shape: b.shape, size: b.clear || b.slice ? 512 : 1024 }), slice: b => library.slice(String(b.id)), upload: b => work.upload(b.ids),
  syncto: b => sync.choose(b.name, String(b.place ?? '')), syncplace: b => sync.place(b.name, { publish: b.publish === true, anyway: b.anyway === true }), syncpackages: b => sync.packages(b.name, b.screens),
  studios: async () => ({ studios: await sync.studios() }), studiolook: b => sync.look(b.name, b.studio), studiobring: b => sync.bring(b.name, b.keys === 'all' ? 'all' : (b.keys as unknown[]).map(String), b.studio), studiosend: b => sync.send(b.name, b.anyway === true, b.studio, b.without === true),
}
/** Agents. Each request stands alone: the files are what is remembered. */
async function agents(req: IncomingMessage, res: ServerResponse) {
  const no = (code: number, message: string) => void res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }))
  if (req.method !== 'POST') return no(405, 'POST only')
  if (!settings.now.agents) return no(403, 'Agents are turned off in Roblox UI Editor, under Settings')
  let asked: any; try { asked = await body(req) } catch (e) { return no(400, (e as Error).message) }
  // Its name comes with the first message of a session.
  const hello = (Array.isArray(asked) ? asked : [asked]).find(m => m?.method === 'initialize'), was = agentAt; agentAt = Date.now()
  if (hello) agentName = String(hello.params?.clientInfo?.title ?? hello.params?.clientInfo?.name ?? '').slice(0, 60)
  if (hello || agentAt - was > 60_000) page.tell({ type: 'agent', name: agentName })
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true }), mcp = tools(work, sync, page, jobs, renamed, () => fonts.list())
  res.on('close', () => { void transport.close(); void mcp.close() })
  try { await mcp.connect(transport as any); await transport.handleRequest(req, res, asked) } catch (e) { if (!res.headersSent) no(500, (e as Error).message) }
}
async function api(what: string, q: URLSearchParams, req: IncomingMessage, res: ServerResponse) {
  const send = (v: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(v)) }
  try {
    if (req.method === 'GET') {
      if (what === 'files') return send({ files: store.list(), folder: store.folder })
      if (what === 'file') return send(store.read(q.get('name') ?? ''))
      if (what === 'fonts') return send(fonts.list())
      if (what === 'font') { const f = await fonts.asset(q.get('id') ?? ''); return void res.writeHead(200, { 'content-type': f.type, 'cache-control': 'max-age=86400' }).end(f.data) }
      if (what === 'image') { const id = q.get('id') ?? ''; if (!/^\d{1,20}$/.test(id)) throw new Error('Not an asset id'); return void res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=3600' }).end(await picture(id)) }
      if (what === 'images') return send(await library_())
      if (what === 'sync') return send(await sync.state(q.get('name') ?? ''))
      if (what === 'settings') return send(await choices())
      if (what === 'start') return send({ studio: !!content(), system: process.platform, agents: settings.now.agents, agentAt, agentName })
      if (what === 'picture') { const id = q.get('id') ?? '', p = library.get(id); return void res.writeHead(200, { 'content-type': p.ext === 'png' ? 'image/png' : 'image/jpeg', 'cache-control': 'max-age=31536000, immutable' }).end(library.read(id)) }
      if (what === 'preview') return void res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' }).end(preview(q.get('name') ?? ''))
      if (what === 'events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write(': hello\n\n'); page.join(res, q.has('phone'))
        const beat = setInterval(() => res.write(': beat\n\n'), 25000); return void res.on('close', () => clearInterval(beat))
      }
    } else if (req.method === 'POST' && Object.hasOwn(does, what)) return send(await does[what]!(await body(req)))
    send({ error: 'Not found' }, 404)
  } catch (e) { send({ error: (e as Error).message }, 400) }
}

const vite = await createServer({ root, configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, allowedHosts: ['.ts.net'], hmr: false, ws: false, fs: { allow: [join(root, 'src'), join(root, 'spike'), join(root, 'node_modules'), join(root, 'index.html')] } } })
const server = http((req, res) => {
  const no = refusal(req, PORT); if (no) return void res.writeHead(403).end(no)
  const url = new URL(req.url ?? '/', 'http://x')
  let path: string; try { path = decodeURIComponent(url.pathname) } catch { return void res.writeHead(400).end() }
  if (path === '/mcp') return void agents(req, res)
  if (path.startsWith('/api/')) return void api(path.slice(5), url.searchParams, req, res)
  if (/^\/rbx(fonts|content)\//.test(path)) return studioFile(path, res)
  // Straight from the file: Vite would add its reloading, which this does without.
  if (path === '/' || path === '/index.html') return void res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }).end(readFileSync(join(root, 'index.html')))
  vite.middlewares(req, res)
})
/** The person's own browser, when they start it by hand (npm start). */
function show() {
  const at = `http://localhost:${PORT}`, [run, ...args] = process.platform === 'darwin' ? ['open', at] : process.platform === 'win32' ? ['explorer.exe', at] : ['xdg-open', at]
  if (process.env.RBXUI_OPEN === '1') spawn(run!, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
}
server.on('error', async (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EADDRINUSE') { console.error(e); process.exit(1) }
  const mine = await fetch(`http://localhost:${PORT}/api/start`, { signal: AbortSignal.timeout(2000) }).then(r => r.json()).then((v: any) => 'agentAt' in v, () => false)
  if (mine) { console.log(`It is already running at http://localhost:${PORT}`); show(); setTimeout(() => process.exit(0), 500) }
  else { console.error(`Another program uses port ${PORT}. Close it, or set RBXUI_PORT to another number.`); process.exit(1) }
})
server.listen(PORT, '127.0.0.1', () => { show(); console.log(`Roblox UI Editor is at http://localhost:${PORT}\nFiles are in ${store.folder}\nConnect Claude Code: claude mcp add --transport http --scope user roblox-ui-editor http://localhost:${PORT}/mcp\nConnect ChatGPT:     codex mcp add roblox-ui-editor --url http://localhost:${PORT}/mcp`) })
if (!content()) console.log('Roblox Studio was not found on this computer. Text and built-in images need it: install it from https://create.roblox.com, or set RBX_CONTENT to its content folder.')
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { store.flush(); stopAll(); process.exit(0) })
