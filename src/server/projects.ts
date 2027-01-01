// Each project's images and place, and what goes along when a file or a project moves.

import { join } from 'node:path'
import type { Picture } from '../core/images.ts'
import { used } from '../core/images.ts'
import { joined, leafOf, projectOf } from '../core/names.ts'
import { about, keep } from './about.ts'
import { Library } from './library.ts'
import type { Settings } from './settings.ts'
import type { Snapshot, Store } from './store.ts'
import { Sync } from './sync.ts'
import { Helper } from './studio.ts'
import { Handoff } from './views.ts'
import { Uploads } from './uploads.ts'
import { Work } from './work.ts'

export interface Space { project: string | null; library: Library; work: Work; sync: Sync; views: Handoff }

/** What a project is shown by on the Files page: one of its files, or one of its images. */
export type Cover = { file: string } | { image: string; w: number; h: number }

export class Projects {
  readonly store: Store; readonly settings: Settings
  private all = new Map<string | null, Space>()
  private changed: (project: string | null) => void
  private helper = new Helper()
  private uploads: Uploads
  constructor(store: Store, settings: Settings, changed: (project: string | null) => void) { this.store = store; this.settings = settings; this.changed = changed
    // What was uploaded before this was kept, or came with a project from someone else. One whose list cannot be read says so when it is opened.
    this.uploads = new Uploads(settings.beside('uploads.json')); for (const p of [null, ...store.projects()]) try { new Library(store.folderOf(p), () => {}, this.uploads) } catch { /* as above */ }
  }

  get(project: string | null): Space {
    const have = this.all.get(project); if (have) return have
    if (project !== null) this.store.known(project)
    const s = { project } as Space; s.library = new Library(this.store.folderOf(project), () => this.changed(s.project), this.uploads); s.work = new Work(this.store, s.library, this.settings, project); s.sync = new Sync(s.work, this.helper); s.views = new Handoff(s.work, this.helper, s.sync)
    this.all.set(project, s); return s
  }
  /** Those whose list of images something else wrote. */
  stale() { for (const [project, s] of this.all) if (s.library.stale()) this.changed(project) }
  /** Of the file with this name. */
  of(name: string) { return this.get(projectOf(name)) }

  /** A picture by its id, from whichever project has it: the id comes from what is in it, so any will do. */
  picture(id: string, first: string | null = null): { p: Picture; from: Library } {
    for (const project of [first, null, ...this.store.projects()]) { const l = this.get(project).library; if (l.has(id)) return { p: l.get(id), from: l } }
    throw new Error(`There is no image ${id}`)
  }
  /** Gives a project the images it lacks. Those that are nowhere are left out. */
  bring(ids: string[], to: Library) { for (const id of ids) if (!to.has(id)) try { const { p, from } = this.picture(id); to.adopt(p, from.read(id)) } catch { /* it was missing before too */ } }

  /** The one that was chosen, while it is there. Without one, the project is shown by its latest files. */
  cover(project: string): Cover | null {
    const c = about(this.store.folderOf(project)).cover, { library } = this.get(project)
    if (typeof c?.file === 'string') { const file = joined(project, c.file); return this.store.has(file) ? { file } : null }
    if (typeof c?.image === 'string' && library.has(c.image)) { const { w, h } = library.get(c.image); return { image: c.image, w, h } }
    return null
  }
  setCover(project: string, c: { file?: unknown; image?: unknown }) {
    this.store.known(project); let cover: object | undefined
    if (typeof c.file === 'string') { if (projectOf(c.file) !== project || !this.store.has(c.file)) throw new Error(`There is no file called ${c.file} in ${project}`); cover = { file: leafOf(c.file) } }
    else if (typeof c.image === 'string') { if (!this.get(project).library.has(c.image)) throw new Error(`There is no image ${c.image} in ${project}`); cover = { image: c.image } }
    keep(this.store.folderOf(project), { cover })
  }
  /** A cover goes along with its file's new name. Once the file is gone, a new one of that name is another file. */
  private covered(name: string, now?: string) { const project = projectOf(name); if (project === null) return; const dir = this.store.folderOf(project); if (about(dir).cover?.file === leafOf(name)) keep(dir, { cover: now && { file: leafOf(now) } }) }

  rename(name: string, to: string): Snapshot { const s = this.store.rename(name, to); this.of(name).sync.renamed(name, s.name); if (projectOf(name) === null) this.of(name).views.moved(join(this.store.folderOf(null), name), join(this.store.folderOf(null), s.name)); this.covered(name, s.name); return s }
  trash(name: string) { this.store.trash(name); this.covered(name); this.of(name).sync.gone(name) }
  move(name: string, project: string | null): Snapshot & { note?: string } {
    if (project === projectOf(name)) return this.store.read(name)
    const from = this.of(name), to = this.get(project); if (from.sync.busy(name)) throw new Error('This file is syncing. Move it when that is done.'); this.bring(used(this.store.read(name).doc), to.library)
    const sent = from.sync.take(name), s = this.store.move(name, project); to.sync.give(s.name, sent); from.sync.gone(name); this.covered(name)
    // Between two projects, the place stays with the project it is of.
    const note = projectOf(name) === null ? to.sync.joined(sent.link?.place) : undefined; return note ? { ...s, note } : s
  }
  renameProject(name: string, to: string): string {
    this.still(name); const had = this.all.get(name), was = this.store.folderOf(name), now = this.store.renameProject(name, to); this.get(null).views.moved(was, this.store.folderOf(now))
    // The same ones go on, as work may be under way in them.
    if (had && now !== name) { this.all.delete(name); had.project = had.work.project = now; had.library.folder = join(this.store.folderOf(now), 'Images'); this.all.set(now, had) }
    return now
  }
  private still(name: string) { if (this.all.get(name)?.sync.busy()) throw new Error('A file in this project is syncing. Try again when that is done.') }
  trashProject(name: string) { this.still(name); this.store.trashProject(name); this.all.delete(name) }
}
