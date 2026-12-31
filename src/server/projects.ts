// Each project's images and place, and what goes along when a file or a project moves.

import { join } from 'node:path'
import type { Picture } from '../core/images.ts'
import { used } from '../core/images.ts'
import { projectOf } from '../core/names.ts'
import { Library } from './library.ts'
import type { Settings } from './settings.ts'
import type { Snapshot, Store } from './store.ts'
import { Sync } from './sync.ts'
import { Helper } from './studio.ts'
import { Work } from './work.ts'

export interface Space { project: string | null; library: Library; work: Work; sync: Sync }

export class Projects {
  readonly store: Store; readonly settings: Settings
  private all = new Map<string | null, Space>()
  private changed: (project: string | null) => void
  private helper = new Helper()
  constructor(store: Store, settings: Settings, changed: (project: string | null) => void) { this.store = store; this.settings = settings; this.changed = changed }

  get(project: string | null): Space {
    const have = this.all.get(project); if (have) return have
    if (project !== null) this.store.known(project)
    const s = { project } as Space; s.library = new Library(this.store.folderOf(project), () => this.changed(s.project)); s.work = new Work(this.store, s.library, this.settings, project); s.sync = new Sync(s.work, this.helper)
    this.all.set(project, s); return s
  }
  /** Of the file with this name. */
  of(name: string) { return this.get(projectOf(name)) }

  /** A picture by its id, from whichever project has it: the id comes from what is in it, so any will do. */
  picture(id: string, first: string | null = null): { p: Picture; from: Library } {
    for (const project of [first, null, ...this.store.projects()]) { const l = this.get(project).library; if (l.has(id)) return { p: l.get(id), from: l } }
    throw new Error(`There is no image ${id}`)
  }
  /** Gives a project the images it lacks. Those that are nowhere are left out. */
  bring(ids: string[], to: Library) { for (const id of ids) if (!to.has(id)) try { const { p, from } = this.picture(id); to.adopt(p, from.read(id)) } catch { /* it was missing before too */ } }

  rename(name: string, to: string): Snapshot { const s = this.store.rename(name, to); this.of(name).sync.renamed(name, s.name); return s }
  trash(name: string) { this.store.trash(name); this.of(name).sync.gone(name) }
  move(name: string, project: string | null): Snapshot {
    if (project === projectOf(name)) return this.store.read(name)
    const from = this.of(name), to = this.get(project); if (from.sync.busy(name)) throw new Error('This file is syncing. Move it when that is done.'); this.bring(used(this.store.read(name).doc), to.library)
    const sent = from.sync.take(name), s = this.store.move(name, project); to.sync.give(s.name, sent); from.sync.gone(name); return s
  }
  renameProject(name: string, to: string): string {
    this.still(name); const had = this.all.get(name), now = this.store.renameProject(name, to)
    // The same ones go on, as work may be under way in them.
    if (had && now !== name) { this.all.delete(name); had.project = had.work.project = now; had.library.folder = join(this.store.folderOf(now), 'Images'); this.all.set(now, had) }
    return now
  }
  private still(name: string) { if (this.all.get(name)?.sync.busy()) throw new Error('A file in this project is syncing. Try again when that is done.') }
  trashProject(name: string) { this.still(name); this.store.trashProject(name); this.all.delete(name) }
}
