// The whole tool, on this computer only: the page, the files, and the fonts and pictures of the Studio installed here.

import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer as http, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { refusal } from './guard.ts'
import { Store } from './store.ts'

const PORT = Number(process.env.RBXUI_PORT ?? 47620), root = fileURLToPath(new URL('../..', import.meta.url))
const CONTENT = process.env.RBX_CONTENT ?? '/Applications/RobloxStudio.app/Contents/Resources/content'
const store = new Store()

const TYPES: Record<string, string> = { '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf' }
function studioFile(url: string, res: ServerResponse) {
  const [, kind, rest] = /^\/(rbxfonts|rbxcontent)\/(.+)/.exec(url)!, base = join(CONTENT, kind === 'rbxfonts' ? 'fonts' : ''), f = normalize(join(base, rest!)), type = TYPES[extname(f).toLowerCase()]
  if (!f.startsWith(base + (base.endsWith(sep) ? '' : sep)) && !f.startsWith(normalize(base))) return void res.writeHead(404).end()
  if (!type || f.includes('\0') || !existsSync(f)) return void res.writeHead(404).end()
  res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=86400' }); createReadStream(f).on('error', () => res.destroy()).pipe(res)
}

/** Families that Studio has on disk. The others are downloads, which only Studio can get. */
function fonts() {
  const dir = join(CONTENT, 'fonts', 'families')
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8')), local = d.faces.filter((x: any) => x.assetId.startsWith('rbxasset://'))
    return local.length ? [{ family: f.slice(0, -5), name: d.name ?? f.slice(0, -5), weights: [...new Set<number>(local.filter((x: any) => x.style === 'normal').map((x: any) => x.weight))].sort((a, b) => a - b), italic: local.some((x: any) => x.style === 'italic') }] : []
  }).sort((a, b) => a.name.localeCompare(b.name))
}

/** The picture behind an asset id. Roblox will not answer a browser, so it is asked from here; only the id is sent. */
const pictures = new Map<string, Promise<Buffer>>()
function picture(id: string): Promise<Buffer> {
  const have = pictures.get(id); if (have) return have
  const p = (async () => {
    for (let i = 0; i < 5; i++) {
      const r = await fetch(`https://thumbnails.roblox.com/v1/assets?assetIds=${id}&size=700x700&format=Png&isCircular=false`, { signal: AbortSignal.timeout(8000) }), d = (await r.json() as any).data?.[0]
      if (d?.state === 'Completed') { const u = new URL(d.imageUrl); if (!/(^|\.)rbxcdn\.com$/.test(u.hostname)) throw new Error('Unexpected address'); return Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(8000) })).arrayBuffer()) }
      if (d?.state !== 'Pending') break
      await new Promise(ok => setTimeout(ok, 700))
    }
    throw new Error(`Roblox has no picture for ${id}`)
  })()
  pictures.set(id, p); p.catch(() => pictures.delete(id)); return p
}

const body = (req: IncomingMessage) => new Promise<any>((ok, no) => {
  const b: Buffer[] = []; let n = 0
  req.on('data', (d: Buffer) => { n += d.length; if (n > 20e6) { no(new Error('That is too much at once')); req.destroy() } else b.push(d) })
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(b).toString() || '{}')) } catch { no(new Error('Not JSON')) } }); req.on('error', no)
})
const does: Record<string, (b: any) => unknown> = {
  edit: b => store.edit(b.name, b.edits), undo: b => store.undo(b.name), redo: b => store.redo(b.name),
  create: b => store.create(b.name, b.doc), duplicate: b => store.duplicate(b.name), rename: b => store.rename(b.name, b.to), trash: b => { store.trash(b.name); return {} },
}
async function api(what: string, q: URLSearchParams, req: IncomingMessage, res: ServerResponse) {
  const send = (v: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(v)) }
  try {
    if (req.method === 'GET') {
      if (what === 'files') return send({ files: store.list(), folder: store.folder })
      if (what === 'file') return send(store.read(q.get('name') ?? ''))
      if (what === 'fonts') return send(fonts())
      if (what === 'image') { const id = q.get('id') ?? ''; if (!/^\d{1,20}$/.test(id)) throw new Error('Not an asset id'); return void res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=3600' }).end(await picture(id)) }
      if (what === 'events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write(': hello\n\n')
        const stop = store.listen(e => res.write(`data: ${JSON.stringify(e)}\n\n`)), beat = setInterval(() => res.write(': beat\n\n'), 25000)
        return void req.on('close', () => { stop(); clearInterval(beat) })
      }
    } else if (req.method === 'POST' && Object.hasOwn(does, what)) return send(does[what]!(await body(req)))
    send({ error: 'Not found' }, 404)
  } catch (e) { send({ error: (e as Error).message }, 400) }
}

const vite = await createServer({ root, configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, fs: { allow: [join(root, 'src'), join(root, 'spike'), join(root, 'node_modules'), join(root, 'index.html')] } } })
const server = http((req, res) => {
  const no = refusal(req, PORT); if (no) return void res.writeHead(403).end(no)
  const url = new URL(req.url ?? '/', 'http://x')
  let path: string; try { path = decodeURIComponent(url.pathname) } catch { return void res.writeHead(400).end() }
  if (path.startsWith('/api/')) return void api(path.slice(5), url.searchParams, req, res)
  if (/^\/rbx(fonts|content)\//.test(path)) return studioFile(path, res)
  // Straight from the file: Vite would add its reloading, which this does without.
  if (path === '/' || path === '/index.html') return void res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }).end(readFileSync(join(root, 'index.html')))
  vite.middlewares(req, res)
})
server.on('error', (e: NodeJS.ErrnoException) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Is it already running? http://localhost:${PORT}` : e); process.exit(1) })
server.listen(PORT, '127.0.0.1', () => console.log(`Roblox UI Web is at http://localhost:${PORT}\nFiles are in ${store.folder}`))
if (!existsSync(CONTENT)) console.log(`Roblox Studio was not found at ${CONTENT}. Text needs its fonts; set RBX_CONTENT to its content folder.`)
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { store.flush(); process.exit(0) })
