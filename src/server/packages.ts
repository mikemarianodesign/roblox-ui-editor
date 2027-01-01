// React, Vide, Fusion and Facet, for a game that does not have them yet. They come from Wally, or Facet from GitHub as it
// is not on Wally, each at the version in packages.json, and only if it is, byte for byte, what was there when it was tried.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import type { Way } from '../core/views.ts'

interface Pack { version: string; sha256: string; /** What it needs, by the name it asks for it with. */ links: Record<string, string> }
const PACKS = JSON.parse(readFileSync(new URL('./packages.json', import.meta.url), 'utf8')) as Record<string, Pack>
/** What a game needs of each, by what it is called in its Packages. */
export const NEEDS: Record<Way, Record<string, string>> = { React: { React: 'jsdotlua/react', ReactRoblox: 'jsdotlua/react-roblox' }, Vide: { Vide: 'centau/vide' }, Fusion: { Fusion: 'elttob/fusion' }, Facet: { Facet: 'josha/Facet' } }
/** Not on Wally: it has its own folder, next to the others or not, with the Compose it is made with inside. */
const REPOS: Partial<Record<Way, { id: string; to: string }[]>> = { Facet: [{ id: 'josha/Facet', to: 'Facet' }, { id: 'voidmeld/compose', to: 'Facet/vendor/compose/src' }] }
export const fromWally = (way: Way) => !REPOS[way]
export const versionOf = (way: Way) => PACKS[NEEDS[way][way]!]!.version
/** As wally.toml has them. */
export const lines = (way: Way) => REPOS[way] ? [] : Object.entries(NEEDS[way]).map(([k, id]) => `${k} = "${id}@${PACKS[id]!.version}"`)
const kept = () => process.env.RBXUI_PACKAGES ?? (process.platform === 'darwin' ? join(homedir(), 'Library', 'Caches', 'Roblox UI Editor', 'Packages') : join(process.env.LOCALAPPDATA ?? process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'roblox-ui-editor', 'packages'))

/** The files in a .zip. */
export function unzip(b: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>(), bad = () => new Error('That .zip cannot be read'); let end = b.length - 22; while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--; if (end < 0) throw bad()
  for (let n = b.readUInt16LE(end + 10), at = b.readUInt32LE(end + 16); n > 0; n--) {
    if (b.readUInt32LE(at) !== 0x02014b50) throw bad(); const how = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), long = b.readUInt16LE(at + 28), from = b.readUInt32LE(at + 42), name = b.toString('utf8', at + 46, at + 46 + long)
    at += 46 + long + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32); if (name.endsWith('/')) continue
    if (name.startsWith('/') || /[\\:\0]/.test(name) || name.split('/').includes('..')) throw bad()
    const start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28), data = b.subarray(start, start + size); if (how !== 0 && how !== 8) throw bad(); out.set(name, how ? inflateRawSync(data) : data)
  }
  return out
}
async function one(id: string): Promise<Map<string, Buffer>> {
  const p = PACKS[id]!, path = join(kept(), `${p.sha256}.zip`), same = (b: Buffer) => createHash('sha256').update(b).digest('hex') === p.sha256
  if (existsSync(path)) { const b = readFileSync(path); if (same(b)) return unzip(b) }
  let b: Buffer; try { const r = await fetch(`${process.env.RBXUI_WALLY ?? 'https://api.wally.run'}/v1/package-contents/${id}/${p.version}`, { headers: { 'Wally-Version': '0.3.2' }, signal: AbortSignal.timeout(30_000) }); if (!r.ok) throw new Error(String(r.status)); b = Buffer.from(await r.arrayBuffer()) } catch { throw new Error(`${id} could not be downloaded from Wally. Nothing was written. Try again when you are online`) }
  if (!same(b)) throw new Error(`${id} on Wally is not the one that was tried with this editor, so it was not used. Nothing was written`)
  mkdirSync(dirname(path), { recursive: true }); writeFileSync(path + '.tmp', b); renameSync(path + '.tmp', path); return unzip(b)
}
/** The source of a library on GitHub. What is kept is only that: all of Facet, with its pictures, is 50 MB. */
async function repo(id: string): Promise<Map<string, Buffer>> {
  const p = PACKS[id]!, path = join(kept(), `${p.sha256}.json`), sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex'), same = (m: Map<string, Buffer>) => sha([...m.keys()].sort().map(k => `${k}\0${sha(m.get(k)!)}\n`).join('')) === p.sha256
  if (existsSync(path)) try { const m = new Map(Object.entries(JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>).map(([k, v]) => [k, Buffer.from(v)] as const)); if (same(m)) return m } catch { /* it is downloaded again */ }
  let b: Buffer; try { const r = await fetch(`${process.env.RBXUI_GITHUB ?? 'https://codeload.github.com'}/${id}/zip/refs/tags/v${p.version}`, { signal: AbortSignal.timeout(300_000) }); if (!r.ok) throw new Error(String(r.status)); b = Buffer.from(await r.arrayBuffer()) } catch { throw new Error(`${id} could not be downloaded from GitHub. Nothing was written. Try again when you are online`) }
  const m = new Map([...unzip(b)].map(([f, b]) => [f.slice(f.indexOf('/') + 1), b] as const).filter(([f]) => f === 'LICENSE' || /^src\/.*\.luau$/.test(f)))
  if (!same(m)) throw new Error(`${id} on GitHub is not the one that was tried with this editor, so it was not used. Nothing was written`)
  mkdirSync(dirname(path), { recursive: true }); writeFileSync(path + '.tmp', JSON.stringify(Object.fromEntries([...m].map(([k, v]) => [k, v.toString('utf8')])))); renameSync(path + '.tmp', path); return m
}
const spot = (id: string) => `${id.replace('/', '_')}@${PACKS[id]!.version}`, leaf = (id: string) => id.split('/')[1]!
/** All files of a framework and of what it needs, laid out as Wally does it: by their place in Packages. */
export async function files(way: Way): Promise<Map<string, Buffer>> {
  const own = REPOS[way]; if (own) { const all = await Promise.all(own.map(async r => [r.to, await repo(r.id)] as const)); return new Map(all.flatMap(([to, m]) => [...m].map(([f, b]) => [f === 'LICENSE' ? `${to.replace(/\/src$/, '')}/LICENSE` : `${to}${f.slice(3)}`, b] as const))) }
  const ids = new Set(Object.values(NEEDS[way])); for (const id of ids) for (const d of Object.values(PACKS[id]!.links)) ids.add(d)
  const out = new Map<string, Buffer>(), all = await Promise.all([...ids].map(async id => [id, await one(id)] as const))
  for (const [k, id] of Object.entries(NEEDS[way])) out.set(`${k}.lua`, Buffer.from(`return require(script.Parent._Index["${spot(id)}"]["${leaf(id)}"])\n`))
  for (const [id, fs] of all) { for (const [k, d] of Object.entries(PACKS[id]!.links)) out.set(`_Index/${spot(id)}/${k}.lua`, Buffer.from(`return require(script.Parent.Parent["${spot(d)}"]["${leaf(d)}"])\n`)); for (const [f, b] of fs) out.set(`_Index/${spot(id)}/${leaf(id)}/${f}`, b) }
  return out
}

/** An instance that Rojo would make of a file or a folder: a module, or a Folder if it has no source. */
export interface Made { n: string; s?: string; k: Made[]; /** Text, for a license. */ v?: string }
/** The same as instances, as they are in a place. */
export function tree(all: Map<string, Buffer>): Made[] {
  const LUA = /\.luau?$/, top: Made = { n: '', k: [] }, into = (m: Made, n: string) => m.k.find(x => x.n === n) ?? (m.k.push({ n, k: [] }), m.k.at(-1)!), homes = new Map<string, string>()
  for (const [f, b] of all) if (/^_Index\/[^/]+\/[^/]+\/default\.project\.json$/.test(f)) homes.set(posix.dirname(f), posix.join(posix.dirname(f), JSON.parse(b.toString()).tree.$path))
  for (const [f, b] of all) {
    const home = [...homes].find(([h]) => f.startsWith(`${h}/`))
    if (home && /^LICENSE(\.\w+)?$/.test(f.slice(home[0].length + 1))) { const [, pack] = f.split('/'); into(into(top, '_Index'), pack!).k.push({ n: 'LICENSE', v: b.toString(), k: [] }); continue }
    if (!home && f.endsWith('/LICENSE') && !f.startsWith('_Index/')) { let m = top; for (const p of f.split('/').slice(0, -1)) m = into(m, p); m.k.push({ n: 'LICENSE', v: b.toString(), k: [] }); continue }
    if (!LUA.test(f) || home && !f.startsWith(`${home[1]}/`)) continue
    const path = (home ? home[0] + f.slice(home[1].length) : f).split('/'), name = path.pop()!.replace(LUA, ''); let m = top; for (const p of path) m = into(m, p)
    if (name === 'init') m.s = b.toString(); else into(m, name).s = b.toString()
  }
  return top.k
}
