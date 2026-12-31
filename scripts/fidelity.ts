// Draws the test screens in Chrome and says how far they are from what Studio did (scripts/capture.ts).
import { spawn } from 'node:child_process'
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'vite'
import { fontUrl, type FontFace, type Node } from '../src/core/model.ts'
import { Fonts } from '../src/server/fonts.ts'
import { scenes } from '../spike/scenes.ts'

const CONTENT = '/Applications/RobloxStudio.app/Contents/Resources/content'
const fonts = new Fonts(() => CONTENT)
const real = JSON.parse(readFileSync('spike/out/studio.json', 'utf8')), [w, h] = real.viewport
rmSync('spike/out/error.txt', { force: true })
let finish!: () => void
const done = new Promise<void>(ok => { finish = ok })
const vite = await createServer({ logLevel: 'error', server: { port: 47690, host: '127.0.0.1' }, plugins: [{
  name: 'rig', configureServer(s) {
    s.middlewares.use((q, r, next) => {
      const url = decodeURIComponent(q.url!.split('?')[0]!), m = /^\/(rbxfonts|rbxcontent)\/(.+)/.exec(url)
      if (url === '/api/font') return void fonts.asset(new URL(q.url!, 'http://x').searchParams.get('id') ?? '').then(f => r.end(f.data), () => { r.statusCode = 400; r.end() })
      if (m) { const f = normalize(join(CONTENT, m[1] === 'rbxfonts' ? 'fonts' : '', m[2]!)); if (f.startsWith(CONTENT) && existsSync(f)) return void createReadStream(f).pipe(r); r.statusCode = 404; return void r.end() }
      if (q.method === 'POST' && /^\/out\/[\w.]+$/.test(url)) { const b: Buffer[] = []; q.on('data', d => b.push(d)); q.on('end', () => { if (url === '/out/done') finish(); else writeFileSync('spike' + url, Buffer.concat(b)); r.end() }); return }
      next()
    })
  } }] })
await vite.listen()
const profile = mkdtempSync(join(tmpdir(), 'rbxui-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', `http://127.0.0.1:47690/spike/index.html?v=${w}x${h}`], { stdio: 'ignore' })
await Promise.race([done, new Promise((_, no) => setTimeout(() => no(new Error('Chrome did not finish')), 40000))]).finally(() => { chrome.kill(); void vite.close() })
if (existsSync('spike/out/error.txt')) { console.error(readFileSync('spike/out/error.txt', 'utf8')); process.exit(1) }

const [ox, oy] = real.scenes.Layout.children[0].rect
const web = JSON.parse(readFileSync('spike/out/web.json', 'utf8'))
let n = 0, off = 0, t = 0, toff = 0
const round = (a: number[]) => a.map(x => Math.round(x * 100) / 100)
const walk = (r: any, m: any, path: string) => {
  if (r.rect && m.rect) {
    n++; r.rect[0] -= ox; r.rect[1] -= oy; const d = Math.max(...r.rect.map((x: number, i: number) => Math.abs(x - m.rect[i])))
    if (d > 1.01) { off++; console.log(`  ${path}: Studio ${round(r.rect)}  web ${round(m.rect)}`) }
  }
  if (r.bounds) { t++; const d = Math.max(...r.bounds.map((x: number, i: number) => Math.abs(x - m.bounds[i]))); if (d > 1.51) { toff++; console.log(`  ${path} text: Studio ${round(r.bounds)}  web ${round(m.bounds)} at ${m.size} ${JSON.stringify(m.lines)}`) } }
  const kids = r.children.filter((c: any) => c.rect)
  for (const c of kids) { const o = m.children.find((x: any) => x.name === c.name); if (o) walk(c, o, `${path}/${c.name}`); else console.log(`  ${path}/${c.name} missing`) }
}
for (const s of Object.keys(real.scenes)) { console.log(s); walk(real.scenes[s], web[s], s) }
console.log(`\nrectangles within 1px: ${n - off}/${n}   text sizes within 1.5px: ${t - toff}/${t}`)
// What was exported against what Studio holds.
let props = 0; const lost: string[] = []
const same = (a: any, b: any): boolean => typeof a === 'number' ? Math.abs(a - b) < 1e-3 : Array.isArray(a) ? a.every((x, i) => same(x, b[i])) : typeof a === 'string' ? a.toLowerCase() === String(b).toLowerCase() : a === b
const compare = (n: Node, r: any, path: string) => {
  for (const [k, v] of Object.entries(n.props ?? {})) {
    if (k === 'Enabled') continue
    props++
    const f = v as FontFace, ok = k === 'FontFace' ? r.props[k].family === fontUrl(f.family) && r.props[k].weight === (f.weight ?? 400) : same(v, r.props[k])
    if (!ok) lost.push(`${path}.${k}: ${JSON.stringify(v)} became ${JSON.stringify(r.props[k])}`)
  }
  n.children?.forEach((c, i) => compare(c, r.children[i], `${path}/${c.name}`))
}
for (const s of scenes) compare(s, real.scenes[s.name!], s.name!)
console.log(`properties that arrived as written: ${props - lost.length}/${props}`); lost.slice(0, 10).forEach(l => console.log('  ' + l))
rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
process.exit(0)
