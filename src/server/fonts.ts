// Studio's own fonts from its folder, and those that are assets from Roblox, once: they are kept on this computer after that.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { STORE, storeFamilies, kindOf, type Family } from '../core/fonts.ts'
import { home } from './home.ts'

const KEPT = process.env.RBXUI_FONTS ?? (process.platform === 'darwin' ? join(home(join(homedir(), 'Library', 'Caches'), 'Roblox UI Editor', 'Roblox UI Web'), 'Fonts') : join(home(process.env.LOCALAPPDATA ?? process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'roblox-ui-editor', 'roblox-ui-web'), 'fonts'))
const DELIVERY = process.env.RBXUI_ASSETS ?? 'https://assetdelivery.roblox.com/v1/asset/?id='
const MOST = 60e6

const type = (b: Buffer) => { const m = b.subarray(0, 4).toString('latin1'); return m === 'OTTO' ? 'font/otf' : m === '\0\x01\0\0' || m === 'true' ? 'font/ttf' : /^\s*\{/.test(b.subarray(0, 40).toString()) ? 'application/json' : null }

export class Fonts {
  private coming = new Map<string, Promise<Buffer>>(); private content: () => string | null; private had: { from: string | null; all: Family[] } | null = null
  constructor(content: () => string | null) { this.content = content }

  /** Every family there is: Studio's, then the Creator Store's. */
  list(): Family[] {
    const from = this.content(); if (this.had && this.had.from === from) return this.had.all
    const dir = join(from ?? '', 'fonts', 'families'), all = from && existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'NotoSansCJKFallback.json') : []
    const studio = all.map(f => {
      const d = JSON.parse(readFileSync(join(dir, f), 'utf8')), family = f.slice(0, -5), faces = d.faces as { weight: number; style: string }[]
      return { family, name: family.startsWith('Legacy') ? family.replace('Legacy', 'Legacy ') : d.name ?? family, weights: [...new Set(faces.filter(x => x.style === 'normal').map(x => x.weight))].sort((a, b) => a - b), italic: faces.some(x => x.style === 'italic'), kind: kindOf(family), from: 'Studio' } satisfies Family
    }).sort((a, b) => a.name.localeCompare(b.name))
    this.had = { from, all: [...studio, ...storeFamilies()] }; return this.had.all
  }

  /** A family's list of faces, or a face's file, by its asset id. Only the id is sent, without a key. */
  async asset(id: string): Promise<{ type: string; data: Buffer }> {
    if (!/^\d{1,20}$/.test(id)) throw new Error('Not an asset id')
    const f = STORE.find(x => x.id === id)
    if (f) return { type: 'application/json', data: Buffer.from(JSON.stringify({ name: f.name, faces: f.faces.map(([weight, italic, file]) => ({ name: '', weight, style: italic ? 'italic' : 'normal', assetId: file.includes(':') ? file : `rbxassetid://${file}` })) })) }
    const data = await this.file(id); return { type: type(data)!, data }
  }
  private file(id: string): Promise<Buffer> {
    const have = this.coming.get(id); if (have) return have
    const path = join(KEPT, id), p = (async () => {
      if (existsSync(path)) { const b = readFileSync(path); if (type(b)) return b }
      const r = await fetch(DELIVERY + id, { signal: AbortSignal.timeout(60000) }).catch(() => { throw new Error('Roblox could not be reached for a font') })
      if (!r.ok) throw new Error(`Roblox would not give font ${id} (${r.status})`)
      if (Number(r.headers.get('content-length') ?? 0) > MOST) throw new Error(`Font ${id} is too big`)
      const b = Buffer.from(await r.arrayBuffer()); if (b.length > MOST || !type(b)) throw new Error(`Asset ${id} is not a font`)
      mkdirSync(KEPT, { recursive: true }); const part = `${path}.${process.pid}.tmp`; writeFileSync(part, b); renameSync(part, path); return b
    })()
    this.coming.set(id, p); p.then(() => this.coming.delete(id), () => this.coming.delete(id)); return p
  }
}
