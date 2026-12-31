// The person's own images, beside their files, and which of them Roblox has.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Owner, Picture, Uploaded } from '../core/images.ts'
import { stamp, trouble } from './disk.ts'
import { bleed, decode, encode, measure, slices } from './png.ts'

export class Library {
  folder: string
  private have: Picture[] = []
  private seen = ''
  private bad?: string
  private tell: () => void
  constructor(folder: string, tell: () => void) {
    this.folder = join(folder, 'Images'); this.tell = tell
    void this.all; if (this.bad) throw new Error(this.bad)
  }
  /** Read again when something else wrote it, such as Git. */
  private get all(): Picture[] {
    const now = stamp(this.index); if (now === this.seen) return this.have; let text = ''
    try {
      text = now ? readFileSync(this.index, 'utf8') : '[]'; const raw = JSON.parse(text); if (!Array.isArray(raw)) throw new Error('Not a list')
      this.have = raw.filter((p: any) => /^[a-z0-9]{12}$/.test(p?.id) && /^(png|jpg)$/.test(p.ext) && typeof p.name === 'string').map((p: any) => ({ ...p, uploads: p.uploads ?? {} })); this.seen = now; delete this.bad
    } catch { this.bad = trouble('The list of images, images.json,', text) }
    return this.have
  }
  private set all(v: Picture[]) { this.have = v }
  /** Whether it was read again just now. */
  stale(): boolean { const was = this.seen; void this.all; return this.seen !== was }
  private get index() { return join(this.folder, 'images.json') }
  private save() { if (this.bad) throw new Error(this.bad); mkdirSync(this.folder, { recursive: true }); writeFileSync(this.index + '.tmp', JSON.stringify(this.have, null, 1)); renameSync(this.index + '.tmp', this.index); this.seen = stamp(this.index); this.tell() }

  list(): Picture[] { return [...this.all].sort((a, b) => b.added - a.added) }
  get(id: string): Picture { const p = this.all.find(x => x.id === id); if (!p) throw new Error(`There is no image ${id}`); return p }
  has(id: string) { return this.all.some(x => x.id === id) && existsSync(this.path(id)) }
  path(id: string) { const p = this.get(id); return join(this.folder, `${p.id}.${p.ext}`) }
  read(id: string) { return readFileSync(this.path(id)) }

  /** One from another project, with what is known of it: Roblox has it already if it had it there. */
  adopt(p: Picture, file: Buffer) { if (this.has(p.id)) return; mkdirSync(this.folder, { recursive: true }); writeFileSync(join(this.folder, `${p.id}.${p.ext}`), file); this.all = [...this.all.filter(x => x.id !== p.id), { ...structuredClone(p), added: Date.now() }]; this.save() }
  /** The same image twice is one picture: its id comes from what is in it. */
  add(name: string, file: Buffer, prompt?: string): Picture {
    if (file.length > 20e6) throw new Error('Roblox takes images up to 20 MB')
    let data = file; const r = decode(file); if (r && r.px.some((v, i) => i % 4 === 3 && v < 255)) data = encode(bleed(r))
    const m = measure(data), id = createHash('sha256').update(data).digest('hex').slice(0, 12), have = this.all.find(p => p.id === id)
    if (have) { if (!existsSync(this.path(id))) writeFileSync(this.path(id), data); return have }
    const p: Picture = { id, name: called(name), ...m, bytes: data.length, added: Date.now(), ...(prompt ? { prompt } : {}), uploads: {} }
    mkdirSync(this.folder, { recursive: true }); writeFileSync(join(this.folder, `${id}.${m.ext}`), data)
    this.all.push(p); this.save(); return p
  }
  rename(id: string, name: string) { this.get(id).name = called(name); this.save() }
  /** Finds where it can be stretched, and remembers that. */
  slice(id: string): Picture {
    const p = this.get(id); if (p.slice) return p
    const r = decode(this.read(id)); if (!r) throw new Error('Only a PNG can be measured for slicing. Set SliceCenter by hand')
    const s = slices(r); if (!s) throw new Error(`“${p.name}” has no plain part to stretch: its edges or its center change along the way. Set SliceCenter by hand, or use a frame with straight, plain edges`)
    p.slice = s; this.save(); return p
  }
  /** Into the Trash folder: a file may still use it. */
  remove(id: string) { const p = this.path(id), dir = join(this.folder, '..', 'Trash'); mkdirSync(dir, { recursive: true }); if (existsSync(p)) renameSync(p, join(dir, `${this.get(id).name.replace(/[/\\:*?"<>|\0]/g, ' ')} ${id}.${this.get(id).ext}`)); this.all = this.all.filter(x => x.id !== id); this.save() }
  uploaded(id: string, owner: Owner, u: Uploaded) { this.get(id).uploads[owner] = u; this.save() }
}
const called = (s: string) => String(s).replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 50) || 'Image'
