// The files: one JSON document each, in a folder of the person's own. Edits go through here, so every tab and agent sees the same.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { apply, blank, parse, type Doc, type Edit } from '../core/edits.ts'
import { home } from './home.ts'

export const EXT = '.rbxui.json'
export interface Snapshot { name: string; doc: Doc; rev: number; canUndo: boolean; canRedo: boolean }
interface Open { doc: Doc; rev: number; undo: Doc[]; redo: Doc[]; timer?: NodeJS.Timeout; dirty: boolean }

export class Store {
  readonly folder: string
  private open = new Map<string, Open>()
  private listeners = new Set<(e: { type: 'doc'; doc: Snapshot } | { type: 'files' }) => void>()
  constructor(folder = process.env.RBXUI_FILES ?? home(join(homedir(), 'Documents'), 'Roblox UI Editor', 'Roblox UI Web')) { this.folder = folder; mkdirSync(folder, { recursive: true }) }

  listen(f: Parameters<typeof this.listeners.add>[0]) { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private tell(e: Parameters<Parameters<typeof this.listeners.add>[0]>[0]) { for (const f of this.listeners) f(e) }

  private path(name: string) {
    if (typeof name !== 'string' || !name.trim() || name.length > 100 || /[/\\:*?"<>|\0]/.test(name) || name.startsWith('.')) throw new Error('That is not a name a file can have')
    return join(this.folder, name + EXT)
  }
  list() {
    return readdirSync(this.folder).filter(f => f.endsWith(EXT) && !f.startsWith('.')).map(f => ({ name: f.slice(0, -EXT.length), changed: statSync(join(this.folder, f)).mtimeMs })).sort((a, b) => b.changed - a.changed)
  }
  private at(name: string): Open {
    const have = this.open.get(name); if (have) return have
    const path = this.path(name); if (!existsSync(path)) throw new Error(`There is no file called ${name}`)
    const o: Open = { doc: parse(JSON.parse(readFileSync(path, 'utf8'))), rev: 1, undo: [], redo: [], dirty: false }
    this.open.set(name, o); return o
  }
  read(name: string): Snapshot { const o = this.at(name); return { name, doc: o.doc, rev: o.rev, canUndo: o.undo.length > 0, canRedo: o.redo.length > 0 } }

  private changed(name: string, o: Open, doc: Doc): Snapshot {
    o.doc = doc; o.rev++; o.dirty = true
    clearTimeout(o.timer); o.timer = setTimeout(() => this.save(name), 250)
    const s = this.read(name); this.tell({ type: 'doc', doc: s }); return s
  }
  edit(name: string, edits: Edit[]): Snapshot {
    if (!Array.isArray(edits) || !edits.length) throw new Error('No edits were given')
    const o = this.at(name), next = apply(o.doc, edits)
    o.undo.push(o.doc); if (o.undo.length > 200) o.undo.shift(); o.redo = []
    return this.changed(name, o, next)
  }
  undo(name: string): Snapshot { const o = this.at(name), d = o.undo.pop(); if (!d) return this.read(name); o.redo.push(o.doc); return this.changed(name, o, d) }
  redo(name: string): Snapshot { const o = this.at(name), d = o.redo.pop(); if (!d) return this.read(name); o.undo.push(o.doc); return this.changed(name, o, d) }

  private write(name: string, doc: Doc) { const p = this.path(name), t = `${p}.${process.pid}.tmp`; writeFileSync(t, JSON.stringify(doc, null, 1)); renameSync(t, p) }
  private save(name: string) { const o = this.open.get(name); if (!o?.dirty) return; clearTimeout(o.timer); this.write(name, o.doc); o.dirty = false }
  /** Whatever has not been written yet. */
  flush() { for (const name of this.open.keys()) this.save(name) }

  private free(name: string) { let n = name, i = 2; while (existsSync(this.path(n))) n = `${name} ${i++}`; return n }
  create(name = 'Untitled', doc: Doc = blank()): Snapshot { const n = this.free(name.trim() || 'Untitled'); this.write(n, parse(structuredClone(doc))); this.tell({ type: 'files' }); return this.read(n) }
  duplicate(name: string, to = `${name} copy`): Snapshot { return this.create(to, this.at(name).doc) }
  rename(name: string, to: string): Snapshot {
    to = to.trim(); this.save(name)
    const from = this.path(name), dest = this.path(to)
    if (to !== name) { if (existsSync(dest) && to.toLowerCase() !== name.toLowerCase()) throw new Error(`There is already a file called ${to}`); renameSync(from, dest); const o = this.open.get(name); this.open.delete(name); if (o) this.open.set(to, o); this.tell({ type: 'files' }) }
    return this.read(to)
  }
  /** Into a Trash folder beside the files, so nothing is lost by a slip. */
  trash(name: string) {
    this.save(name)
    const dir = join(this.folder, 'Trash'), from = this.path(name); mkdirSync(dir, { recursive: true })
    let to = join(dir, name + EXT); for (let i = 2; existsSync(to); i++) to = join(dir, `${name} ${i}${EXT}`)
    renameSync(from, to); this.open.delete(name); this.tell({ type: 'files' })
  }
}
