// Where each file goes on Roblox, and sending it there: into a place, or as packages. It is kept beside the files and not
// in them, so a copy of a file does not write over what the first one made.

import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { slim } from '../core/components.ts'
import type { Doc } from '../core/edits.ts'
import { toLuau, toRbxmx } from '../core/export.ts'
import { resolved } from '../core/images.ts'
import { placeScript, savedScript, type Done, type Trouble } from '../core/sync.ts'
import { findPlace, keyInfo, NEEDS, pack, run, Unsure, type Place } from './roblox.ts'
import type { Work } from './work.ts'

interface Sent { at: number; hash: string }
interface Link { key: string; place?: Place & { rev: number; last?: Sent & { published: boolean; version: number } }; /** By owner and screen. */ packages?: Record<string, Sent & { id: string; version: string }> }
export interface State { place: (Place & { at?: number; published?: boolean; same: boolean }) | null; packages: { screen: string; name: string; id?: string; version?: string; at?: number; same: boolean }[] }
export type Answer = { done: Done & { ok: true } } | { trouble: Trouble }

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16)

export class Sync {
  private work: Work
  private all: Record<string, Link> = {}
  private going = new Set<string>()
  constructor(work: Work) {
    this.work = work
    if (existsSync(this.path)) { const raw = JSON.parse(readFileSync(this.path, 'utf8')); if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${this.path} is not what it should be`); this.all = raw }
  }
  private get path() { return join(this.work.store.folder, 'Sync.json') }
  private save() { writeFileSync(this.path + '.tmp', JSON.stringify(this.all, null, 1)); renameSync(this.path + '.tmp', this.path) }
  private link(name: string): Link { return this.all[name] ??= { key: randomBytes(6).toString('hex') } }
  renamed(from: string, to: string) { if (from !== to && this.all[from]) { this.all[to] = this.all[from]!; delete this.all[from]; this.save() } }
  /** A new file of the same name is another file. */
  gone(name: string) { if (this.all[name]) { delete this.all[name]; this.save() } }

  /** What would go out now, with Roblox's ids for the images. */
  private async out(name: string): Promise<{ doc: Doc; without: string[] }> { const { doc } = this.work.store.read(name); return resolved(slim(doc, doc.screens), await this.work.ids()) }
  private async ready(name: string): Promise<Doc> {
    const r = await this.out(name); if (!r.doc.screens.length) throw new Error('There is no screen to sync')
    if (r.without.length) throw new Error(`These images are not on Roblox yet: ${r.without.map(id => this.work.library.has(id) ? this.work.library.get(id).name : id).join(', ')}`)
    return r.doc
  }
  async state(name: string): Promise<State> {
    const l = this.all[name], { doc, without } = await this.out(name), owner = (await keyInfo(this.work.settings)).owner, p = l?.place
    return {
      place: p ? { place: p.place, universe: p.universe, name: p.name, at: p.last?.at, published: p.last?.published, same: !without.length && p.last?.hash === whole(doc) } : null,
      packages: doc.screens.map(s => { const k = l?.packages?.[`${owner} ${s.id}`]; return { screen: s.id!, name: s.name ?? 'ScreenGui', ...(k ? { id: k.id, version: k.version, at: k.at } : {}), same: !without.length && !!k && k.hash === hash(toRbxmx(slim(doc, [s]))) } }),
    }
  }

  async choose(name: string, said: string): Promise<State> {
    this.work.store.read(name)
    if (!said.trim()) { const l = this.link(name); delete l.place; this.save(); return this.state(name) }
    const p = await findPlace(said, this.work.settings), l = this.link(name)
    if (l.place?.place !== p.place) l.place = { ...p, rev: 0 }; else Object.assign(l.place, p)
    this.save(); return this.state(name)
  }
  private async alone<T>(name: string, f: () => Promise<T>): Promise<T> { if (this.going.has(name)) throw new Error('This file is syncing already'); this.going.add(name); try { return await f() } finally { this.going.delete(name) } }

  place(name: string, o: { publish: boolean; anyway: boolean }): Promise<Answer> {
    return this.alone(name, async () => {
      const l = this.all[name], p = l?.place; if (!p) throw new Error('Choose a place for this file first')
      const info = await keyInfo(this.work.settings); if (info.name && !info.places) throw new Error(`“${info.name}” may not change places. Give it ${NEEDS}, in the Creator Dashboard.`)
      const doc = await this.ready(name), r = await run(this.work.settings, p, placeScript({ doc, key: l.key, rev: p.rev + 1, last: p.rev, ...o })).catch(e => { if (e instanceof Unsure) return this.saved(p, l.key, e); throw e }) as (Done & { unsure?: boolean }) | undefined
      if (typeof r?.ok !== 'boolean') throw new Error('Roblox did not say what came of it. Look at the place before trying again.')
      if (!r.ok) return { trouble: { stale: r.stale, replace: list(r.replace), lost: list(r.lost), ...(r.sounds ? { sounds: r.sounds } : {}) } }
      p.rev++; p.last = { at: Date.now(), hash: whole(doc), published: o.publish && !r.unsure, version: r.version }; this.save()
      if (r.unsure && o.publish) throw new Error('The screens are saved in the place, but Roblox did not say whether it was published. Publish again to be sure.')
      return { done: { ...r, added: list(r.added), updated: list(r.updated), left: list(r.left) } }
    })
  }
  /** After an error that does not settle it: is this version in the place? */
  private async saved(p: Place & { rev: number }, key: string, e: Unsure): Promise<Done & { ok: true; unsure?: boolean }> {
    const r = await run(this.work.settings, p, savedScript(key, p.rev + 1)).catch(() => { throw new Error(`${e.message.replace(/\.$/, '')}. It may have been saved all the same: look at the place before trying again.`) })
    if (!list(r?.names).length) throw e
    return { ok: true, added: [], updated: list(r.names), left: [], kept: 0, version: r.version, unsure: true }
  }
  /** Each screen that is new or has changed, as a package of its own. */
  packages(name: string, screens?: string[]): Promise<{ name: string; id?: string; version?: string; made?: boolean; same?: boolean; error?: string }[]> {
    return this.alone(name, async () => {
      const info = await keyInfo(this.work.settings); if (!info.ready) throw new Error(info.note)
      const doc = await this.ready(name), l = this.link(name), out = []
      for (const s of doc.screens.filter(s => !screens || screens.includes(s.id!))) {
        const k = `${info.owner} ${s.id}`, had = l.packages?.[k], file = toRbxmx(slim(doc, [s])), h = hash(file), called = s.name ?? 'ScreenGui'
        if (had?.hash === h) { out.push({ name: called, id: had.id, version: had.version, same: true }); continue }
        try { const r = await pack(this.work.settings, called, file, had?.id); (l.packages ??= {})[k] = { id: r.id, version: r.version, at: Date.now(), hash: h }; this.save(); out.push({ name: called, id: r.id, version: r.version, made: !had }) } catch (e) { out.push({ name: called, error: (e as Error).message }) }
      }
      return out
    })
  }
}
const whole = (d: Doc) => hash(d.screens.map(s => toLuau(slim(d, [s]), true)).join('\n'))
/** An empty Luau table comes back as an object. */
const list = (v: unknown): string[] => Array.isArray(v) ? v.map(String) : []
