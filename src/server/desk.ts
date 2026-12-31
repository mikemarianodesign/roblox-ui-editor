// Which project each agent works in. An agent stays in one until it opens or makes a file in another, so agents for two
// games never edit each other's files, whatever the person is looking at meanwhile.

import { randomUUID } from 'node:crypto'
import { joined, leafOf, projectOf } from '../core/names.ts'
import type { Page } from './page.ts'
import type { Moved, Store } from './store.ts'

export interface Seat { /** undefined until it does something with a file. */ project?: string | null; /** The file it last opened or made, and when. */ file?: string; at: number; seen: number; name: string; /** It was here before the editor was restarted, so nothing is known of it. */ lost?: boolean }
const place = (p: string | null) => p === null ? 'the files that are in no project' : `the project “${p}”`
const list = (names: string[]) => names.slice(0, 8).map(n => `“${n}”`).join(', ') + (names.length > 8 ? ` and ${names.length - 8} more` : '')

export class Desk {
  private seats = new Map<string, Seat>()
  private store: Store; private page: Page
  constructor(store: Store, page: Page) { this.store = store; this.page = page }

  /** A new agent. Its id comes back with everything it asks. */
  greet(name: string): string { const id = randomUUID(); this.seats.set(id, { at: 0, seen: Date.now(), name }); if (this.seats.size > 500) this.seats.delete(this.seats.keys().next().value!); return id }
  /** One without an id gets a seat that all such agents share. */
  seat(id: string | undefined): Seat {
    const k = id ?? ''; let s = this.seats.get(k); if (!s) this.seats.set(k, s = { at: 0, seen: 0, name: '', ...(id ? { lost: true } : {}) })
    s.seen = Date.now(); return s
  }
  /** Who was at work in each project in the last few minutes. */
  busy(): { project: string | null; name: string }[] { return [...this.seats.values()].filter(s => s.project !== undefined && Date.now() - s.seen < 5 * 60_000).map(s => ({ project: s.project!, name: s.name })) }

  /** What an agent now works on. */
  sit(s: Seat, file: string) { s.project = projectOf(file); s.file = file; s.at = Date.now(); delete s.lost }
  moved({ from, to }: Moved) {
    const now = (n: string) => n === from ? to : from.endsWith('/') && n.startsWith(from) ? to + n.slice(from.length) : n
    for (const s of this.seats.values()) { if (s.file) { const was = s.file; s.file = now(was); if (s.file !== was && projectOf(was) === s.project) s.project = projectOf(s.file) } if (typeof s.project === 'string') s.project = projectOf(now(`${s.project}/`)) }
  }

  /**
   * The file an agent means. Without a name: what it opened or made itself, or what the person has chosen since, if that is in
   * its project. A name alone is looked for in its own project first. `look` is for only reading, which may be of any project.
   */
  file(s: Seat, name?: string, look = false): string {
    const all = this.store.list(), has = (n: string) => all.some(f => f.name === n), sees = this.page.showing && has(this.page.showing) ? this.page.showing : ''
    if (name) {
      if (name.includes('/')) {
        if (!has(name)) throw new Error(`There is no file called ${name}. list_files has them.`)
        const p = projectOf(name)
        if (!look && s.project !== undefined && s.project !== p) throw new Error(`“${name}” is not in ${place(s.project)}, where you work now. Nothing was changed. To go on in the other project, open_file it first.`)
        if (!look) s.project ??= p
        return name
      }
      const p = s.project !== undefined ? s.project : sees ? projectOf(sees) : undefined
      if (p !== undefined && has(joined(p, name))) { if (!look && s.project === undefined) s.project = p; return joined(p, name) }
      const same = all.filter(f => leafOf(f.name) === name).map(f => f.name)
      if (same.length === 1 && (look || s.project === undefined)) { if (!look) s.project = projectOf(same[0]!); return same[0]! }
      if (same.length > 1) throw new Error(`Several files have that name: ${list(same)}. Give the whole name.`)
      if (same.length) throw new Error(`There is no “${name}” in ${place(s.project!)}, where you work now. Nothing was changed. There is “${same[0]}”: if that is the one, open_file it first.`)
      throw new Error(`There is no file called ${name}. list_files has them.`)
    }
    if (s.lost && s.project === undefined && new Set(all.map(f => f.project)).size > 1) throw new Error(`The editor was restarted, so it does not know which project you work in. Nothing was changed. open_file the one you were working on: ${list(all.map(f => f.name))}.`)
    const ok = (n: string) => n && has(n) && (s.project === undefined || projectOf(n) === s.project) ? n : ''
    const n = (s.file && this.page.chosen > s.at ? ok(this.page.choice) : '') || ok(s.file ?? '') || ok(sees) || all.find(f => s.project === undefined || f.project === s.project)?.name
    if (!n) throw new Error(all.length ? `There are no files in ${place(s.project!)} yet: use new_file` : 'There are no files yet: use new_file')
    if (s.project === undefined) s.project = projectOf(n)
    return n
  }
}
