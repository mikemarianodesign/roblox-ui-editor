// The files: one JSON document each, in a folder of the person's own. Edits go through here, so every tab and agent sees the same.
// A project is a folder in it, one level deep, for one game: its files, and its own images and Roblox place. A file in one is
// named "Project/File"; a file with no project is just "File".

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, watch, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { apply, blank, parse, type Doc, type Edit } from '../core/edits.ts'
import { joined, leafOf, projectOf } from '../core/names.ts'
import { conflicted, stamp, trouble } from './disk.ts'
import { home } from './home.ts'

export const EXT = '.rbxui.json'
/** What else is in the folder of the files, or of a project. */
const OURS = ['images', 'exports', 'sent', 'trash']
export interface Listed { name: string; project: string | null; changed: number }
/** Where names changed, from and to: a file's, or with a slash at the end a project's. */
export interface Moved { from: string; to: string }
export interface Snapshot { name: string; doc: Doc; rev: number; canUndo: boolean; canRedo: boolean }
interface Open { doc: Doc; rev: number; undo: Doc[]; redo: Doc[]; timer?: NodeJS.Timeout; dirty: boolean; /** The file on disk as it was last read or written. */ stamp: string; /** How often it was read again because something else wrote it. */ turn: number; /** Why it cannot be read now. */ bad?: string }

export class Store {
  readonly folder: string
  private open = new Map<string, Open>()
  private listeners = new Set<(e: { type: 'doc'; doc: Snapshot } | { type: 'files' } | { type: 'moved'; moved: Moved } | { type: 'gone'; name: string } | { type: 'said'; name: string; text: string } | { type: 'disk' }) => void>()
  constructor(folder = process.env.RBXUI_FILES ?? home(join(homedir(), 'Documents'), 'Roblox UI Editor', 'Roblox UI Web')) { this.folder = folder; mkdirSync(folder, { recursive: true }) }

  listen(f: Parameters<typeof this.listeners.add>[0]) { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private tell(e: Parameters<Parameters<typeof this.listeners.add>[0]>[0]) { for (const f of this.listeners) f(e) }

  private usable(name: unknown, what = 'file'): string {
    if (typeof name !== 'string' || !name.trim() || name.length > 100 || /[/\\:*?"<>|\0]|[. ]$/.test(name) || name.startsWith('.')) throw new Error(`That is not a name a ${what} can have`)
    return name
  }
  /** The folder of a project, or of everything that is in none. */
  folderOf(project: string | null) { return project === null ? this.folder : join(this.folder, this.usable(project, 'project')) }
  private path(name: string) { if (typeof name !== 'string') this.usable(name); return join(this.folderOf(projectOf(name)), this.usable(leafOf(name)) + EXT) }
  /** Whether there is one of exactly this name: on many computers the folder itself does not tell a capital from a small letter. */
  has(name: string) { const p = projectOf(name); return existsSync(this.path(name)) && (p === null || this.projects().includes(p)) && readdirSync(this.folderOf(p)).includes(leafOf(name) + EXT) }
  projects(): string[] { return readdirSync(this.folder).filter(f => !f.startsWith('.') && !OURS.includes(f.toLowerCase()) && statSync(join(this.folder, f), { throwIfNoEntry: false })?.isDirectory()).sort((a, b) => a.localeCompare(b)) }
  list(): Listed[] {
    return [null, ...this.projects()].flatMap(project => { const dir = this.folderOf(project); return readdirSync(dir).filter(f => f.endsWith(EXT) && !f.startsWith('.')).map(f => ({ name: joined(project, f.slice(0, -EXT.length)), project, changed: statSync(join(dir, f)).mtimeMs })) }).sort((a, b) => b.changed - a.changed)
  }

  newProject(name: string): string {
    name = this.usable(name.trim(), 'project'); if (OURS.includes(name.toLowerCase())) throw new Error(`The editor uses the name ${name} itself. Choose another for the project.`)
    const have = this.projects().find(p => p.toLowerCase() === name.toLowerCase()); if (have) throw new Error(`There is already a project called ${have}`)
    if (existsSync(this.folderOf(name))) throw new Error(`There is something else called ${name} in ${this.folder}`)
    mkdirSync(this.folderOf(name)); this.tell({ type: 'files' }); return name
  }
  /** The project of this name, made if it is not there yet. */
  project(name: string): string { return this.projects().find(p => p.toLowerCase() === name.trim().toLowerCase()) ?? this.newProject(name) }
  known(project: string): string { this.usable(project, 'project'); if (!this.projects().includes(project)) throw new Error(`There is no project called ${project}`); return project }
  renameProject(name: string, to: string): string {
    this.known(name); to = this.usable(to.trim(), 'project'); if (to === name) return name
    if (OURS.includes(to.toLowerCase())) throw new Error(`The editor uses the name ${to} itself. Choose another for the project.`)
    if (to.toLowerCase() !== name.toLowerCase() && existsSync(this.folderOf(to))) throw new Error(`There is already a project called ${to}`)
    this.flush(); renameSync(this.folderOf(name), this.folderOf(to))
    for (const [k, o] of [...this.open]) if (projectOf(k) === name) { this.open.delete(k); this.open.set(joined(to, leafOf(k)), o) }
    this.tell({ type: 'moved', moved: { from: `${name}/`, to: `${to}/` } }); this.tell({ type: 'files' }); return to
  }
  /** All of it, with its images, into the Trash folder. */
  trashProject(name: string) {
    this.known(name); this.flush(); const gone = this.list().filter(f => f.project === name), dir = join(this.folder, 'Trash'); mkdirSync(dir, { recursive: true })
    let to = join(dir, name); for (let i = 2; existsSync(to); i++) to = join(dir, `${name} ${i}`)
    renameSync(this.folderOf(name), to); for (const f of gone) { this.open.delete(f.name); this.tell({ type: 'gone', name: f.name }) }; this.tell({ type: 'files' })
  }
  private at(name: string): Open {
    const have = this.open.get(name); if (have) { this.check(name, have); return have }
    const path = this.path(name); if (!this.has(name)) throw new Error(`There is no file called ${name}`)
    const text = readFileSync(path, 'utf8'); if (conflicted(text)) throw new Error(trouble(`“${leafOf(name)}”`, text))
    const o: Open = { doc: parse(JSON.parse(text)), rev: 1, undo: [], redo: [], dirty: false, stamp: stamp(path), turn: 0 }
    this.open.set(name, o); return o
  }
  /** Something else may have written the file, such as Git. Then that is what the file is: writing over it would undo a teammate's work. */
  private check(name: string, o: Open, settled = false) {
    const path = this.path(name), now = stamp(path); if (now === o.stamp) return
    // While Git writes a file it can be away for a moment.
    if (!now) { if (o.dirty || !settled) return; this.open.delete(name); this.tell({ type: 'gone', name }); this.tell({ type: 'files' }); return }
    let text = '', doc: Doc; try { text = readFileSync(path, 'utf8'); doc = parse(JSON.parse(text)) } catch { o.bad = trouble(`“${leafOf(name)}”`, text); return }
    o.stamp = now; delete o.bad; if (JSON.stringify(doc) === JSON.stringify(o.doc)) return
    const mine = o.dirty ? this.aside(name, o) : undefined
    // Steps from before would take back what came in, too.
    o.doc = doc; o.undo = []; o.redo = []; o.rev++; o.turn++
    this.tell({ type: 'doc', doc: { name, doc, rev: o.rev, canUndo: false, canRedo: false } })
    this.tell({ type: 'said', name, text: `“${leafOf(name)}” was changed on disk, so it was opened again${mine ? `. Your last change is in “${leafOf(mine)}”` : ''}` })
  }
  /** What was not written yet, as a file of its own. */
  private aside(name: string, o: Open): string { clearTimeout(o.timer); o.dirty = false; const to = this.free(`${name} (mine)`); this.write(to, o.doc); this.tell({ type: 'files' }); return to }
  private open_(name: string): Open { const o = this.at(name); if (o.bad) throw new Error(o.bad); return o }
  /** Looks as soon as something changes in the folder. Without this it is seen when the file is next used. */
  watch() {
    let timer: NodeJS.Timeout | undefined, had = ''; const names = () => this.list().map(f => f.name).sort().join('\n'), look = () => {
      for (const [name, o] of [...this.open]) { const was = o.bad; this.check(name, o, true); if (o.bad && !was) this.tell({ type: 'said', name, text: o.bad }) }
      const now = names(); if (now !== had) { had = now; this.tell({ type: 'files' }) }; this.tell({ type: 'disk' })
    }
    try { had = names(); const w = watch(this.folder, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(() => { try { look() } catch { /* a folder was on its way out; the next change tells */ } }, 200) }); w.on('error', () => w.close()); w.unref() } catch { /* not on every system */ }
  }
  read(name: string): Snapshot { const o = this.at(name); return { name, doc: o.doc, rev: o.rev, canUndo: o.undo.length > 0, canRedo: o.redo.length > 0 } }

  private changed(name: string, o: Open, doc: Doc): Snapshot {
    o.doc = doc; o.rev++; o.dirty = true
    clearTimeout(o.timer); o.timer = setTimeout(() => this.save(name), 250)
    const s = this.read(name); this.tell({ type: 'doc', doc: s }); return s
  }
  edit(name: string, edits: Edit[]): Snapshot {
    if (!Array.isArray(edits) || !edits.length) throw new Error('No edits were given')
    const o = this.open_(name), next = apply(o.doc, edits)
    o.undo.push(o.doc); if (o.undo.length > 200) o.undo.shift(); o.redo = []
    return this.changed(name, o, next)
  }
  undo(name: string): Snapshot { const o = this.open_(name), d = o.undo.pop(); if (!d) return this.read(name); o.redo.push(o.doc); return this.changed(name, o, d) }
  redo(name: string): Snapshot { const o = this.open_(name), d = o.redo.pop(); if (!d) return this.read(name); o.undo.push(o.doc); return this.changed(name, o, d) }

  /** Is this what the file is now, or was on the way here? Undone steps are not. */
  went(name: string, doc: Doc): boolean { const o = this.at(name); return o.doc === doc || o.undo.includes(doc) }
  /** So many steps back that the first are forgotten. */
  forgets(name: string): boolean { return this.at(name).undo.length >= 200 }
  /** Another number once it was read again from disk, with no steps back. */
  turn(name: string): number { return this.at(name).turn }

  private write(name: string, doc: Doc) { const p = this.path(name), t = `${p}.${process.pid}.tmp`; writeFileSync(t, JSON.stringify(doc, null, 1)); renameSync(t, p) }
  private save(name: string) {
    const o = this.open.get(name); if (!o?.dirty) return; clearTimeout(o.timer); this.check(name, o); if (!o.dirty) return
    if (o.bad) { this.aside(name, o); return }
    this.write(name, o.doc); o.dirty = false; o.stamp = stamp(this.path(name))
  }
  /** Whatever has not been written yet. */
  flush() { for (const name of [...this.open.keys()]) this.save(name) }

  private free(name: string) { let n = name, i = 2; while (existsSync(this.path(n))) n = `${name} ${i++}`; return n }
  create(name = 'Untitled', doc: Doc = blank()): Snapshot { const p = projectOf(name), n = this.free(joined(p === null ? null : this.known(p), leafOf(name).trim() || 'Untitled')); this.write(n, parse(structuredClone(doc))); this.tell({ type: 'files' }); return this.read(n) }
  duplicate(name: string, to = `${name} copy`): Snapshot { return this.create(to, this.at(name).doc) }
  /** Another name, in the same project. */
  rename(name: string, to: string): Snapshot {
    to = joined(projectOf(name), this.usable(to.trim())); if (to === name) return this.read(name)
    if (existsSync(this.path(to)) && to.toLowerCase() !== name.toLowerCase()) throw new Error(`There is already a file called ${to}`)
    return this.carry(name, to)
  }
  /** Into a project, or with null out of the one it is in. It keeps its own name if that is free there. */
  move(name: string, project: string | null): Snapshot {
    if (project !== null) this.known(project)
    return project === projectOf(name) ? this.read(name) : this.carry(name, this.free(joined(project, leafOf(name))))
  }
  private carry(name: string, to: string): Snapshot {
    this.open_(name); this.save(name); renameSync(this.path(name), this.path(to)); const o = this.open.get(name)!; o.stamp = stamp(this.path(to)); this.open.delete(name); this.open.set(to, o)
    this.tell({ type: 'moved', moved: { from: name, to } }); this.tell({ type: 'files' }); return this.read(to)
  }
  /** Into a Trash folder beside the files, so nothing is lost by a slip. */
  trash(name: string) {
    this.at(name); this.save(name)
    const dir = join(this.folder, 'Trash'), leaf = leafOf(name); mkdirSync(dir, { recursive: true })
    let to = join(dir, leaf + EXT); for (let i = 2; existsSync(to); i++) to = join(dir, `${leaf} ${i}${EXT}`)
    renameSync(this.path(name), to); this.open.delete(name); this.tell({ type: 'gone', name }); this.tell({ type: 'files' })
  }
}
