// Where each file goes on Roblox, and sending it there: into a place, or an open Studio. It is kept beside the files and not
// in them, so a copy of a file does not write over what the first one made.

import { about, keep } from './about.ts'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { slim } from '../core/components.ts'
import { toView, type Way } from '../core/views.ts'
import { toLuau } from '../core/export.ts'
import { resolved } from '../core/images.ts'
import { apply, type Doc, type Edit } from '../core/edits.ts'
import { compile } from '../core/sheet.ts'
import { based, changes, merged, readScript, standing, tidy, type Change, type Found, type Read, type Sent as Was } from '../core/studio.ts'
import { placeScript, savedScript, type Done, type Trouble } from '../core/sync.ts'
import { findPlace, keyInfo, NEEDS, run, Unsure, type Place } from './roblox.ts'
import { stamp, trouble } from './disk.ts'
import { Helper, type Open, type Studios } from './studio.ts'
import { leafOf } from '../core/names.ts'
import { showsWith, untouched } from './views.ts'
import type { Work } from './work.ts'

interface Sent { at: number; hash: string }
interface Link { key: string; place?: Place & { rev: number; last?: Sent & { published: boolean; version: number } } }
export interface State { /** The project whose place it is: all of its files go there. */ project: string | null; place: (Place & { at?: number; published?: boolean; same: boolean }) | null }
export type Answer = { done: Done & { ok: true } } | { trouble: Trouble }
/** What is in an open Studio, next to the file. */
export interface Look { studio: Open; screens: { screen: string; name: string; there: boolean; /** Sent before what was sent was kept, so changes made there cannot be told. */ unknown: boolean }[]; /** Nothing to send. */ same: boolean; changes: Change[]; /** A script there shows the same screens as views, which would be there twice. The editor's own goes when they are sent, unless it was changed. */ views?: { way: Way; goes: boolean } }
export type LiveAnswer = { done: Done & { ok: true }; /** The script that showed them as views is gone. */ views?: Way } | { trouble: Trouble & { changes: Change[]; unknown: string[] } }

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16)

export class Sync {
  private work: Work
  private have: Record<string, Link> = {}
  private seen = ''
  private bad?: string
  private going = new Set<string>()
  /** What was brought in from Studio, and what each send was before and after that: undoing it in the file makes it a change in Studio again. */
  private took: { key: string; turn: number; before: Doc; after: Doc; on: boolean; sent: { id: string; was: string; now: string }[] }[] = []
  private studios_: Studios
  constructor(work: Work, studios: Studios = new Helper()) {
    this.work = work; this.studios_ = studios
    void this.all; if (this.bad) throw new Error(this.bad)
  }
  /** Read again when something else wrote it, such as Git. */
  private get all(): Record<string, Link> {
    const now = stamp(this.path); if (now === this.seen) return this.have; let text = ''
    try { text = now ? readFileSync(this.path, 'utf8') : '{}'; const raw = JSON.parse(text); if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Not a list'); this.have = raw; this.seen = now; delete this.bad } catch { this.bad = trouble('Sync.json', text) }
    return this.have
  }
  private get path() { return join(this.work.folder, 'Sync.json') }
  // A project has one place, for all of its files. Each still keeps what it sent there, and a file in no project has a place of its own.
  get home(): Place | undefined { if (this.work.project === null) return; const p = about(this.work.folder).place; return /^\d+$/.test(p?.place) && /^\d+$/.test(p.universe) ? { place: p.place, universe: p.universe, name: String(p.name) } : undefined }
  private settle(p: Place | undefined) { keep(this.work.folder, { place: p && { place: p.place, universe: p.universe, name: p.name } }) }
  /** A file with a place of its own came into this project, which has one place for all. The first to bring one sets it. Answers what to tell the person, if that matters. */
  joined(own: Place | undefined): string | undefined {
    if (this.work.project === null || !own) return; const home = this.home
    if (!home) { this.settle(own); return `${this.work.project} now syncs to its place, “${own.name}”` }
    if (home.place !== own.place) return `It now syncs to “${home.name}”, the place of ${this.work.project}, and not to “${own.name}”`
  }
  /** Where a file goes, with what it sent there. */
  private goes(name: string): Link['place'] { const own = this.all[leafOf(name)]?.place; if (this.work.project === null) return own; const p = this.home; return !p ? undefined : own?.place === p.place ? Object.assign(own, p) : { ...p, rev: 0 } }
  /** What a file sent, to take along to another project. */
  take(name: string): { link?: Link; sent: { id: string; text: string }[] } { const link = this.all[leafOf(name)]; if (!link) return { sent: [] }; const dir = this.kept(link.key); return { link, sent: existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).map(id => ({ id, text: readFileSync(join(dir, id), 'utf8') })) : [] } }
  give(name: string, t: ReturnType<Sync['take']>) { if (!t.link) return; this.all[leafOf(name)] = t.link; this.save(); const dir = this.kept(t.link.key); if (t.sent.length) mkdirSync(dir, { recursive: true }); for (const s of t.sent) writeFileSync(join(dir, s.id), s.text) }
  private save() { if (this.bad) throw new Error(this.bad); writeFileSync(this.path + '.tmp', JSON.stringify(this.have, null, 1)); renameSync(this.path + '.tmp', this.path); this.seen = stamp(this.path) }
  private link(name: string): Link { return this.all[leafOf(name)] ??= { key: randomBytes(6).toString('hex') } }
  renamed(from: string, to: string) { from = leafOf(from); to = leafOf(to); if (from !== to && this.all[from]) { this.all[to] = this.all[from]!; delete this.all[from]; this.save() } }
  /** A new file of the same name is another file. */
  gone(name: string) { name = leafOf(name); if (this.all[name]) { delete this.all[name]; this.save() } }

  /** What would go out now, with Roblox's ids for the images. */
  private async out(name: string): Promise<{ doc: Doc; without: string[] }> { const { doc } = this.work.store.read(name); return resolved(slim(doc, doc.screens), await this.work.ids()) }
  private async ready(name: string, without = false): Promise<Doc> {
    const r = await this.out(name); if (!r.doc.screens.length) throw new Error('There is no screen to sync')
    if (r.without.length && !without) throw new Error(`These images are not on Roblox yet: ${r.without.map(id => this.work.library.has(id) ? this.work.library.get(id).name : id).join(', ')}`)
    return r.doc
  }
  async state(name: string): Promise<State> {
    const { doc, without } = await this.out(name), p = this.goes(name)
    return { project: this.work.project,
      place: p ? { place: p.place, universe: p.universe, name: p.name, at: p.last?.at, published: p.last?.published, same: !without.length && p.last?.hash === whole(doc) } : null,
    }
  }

  async choose(name: string, said: string): Promise<State> {
    this.work.store.read(name)
    if (this.work.project !== null) { this.settle(said.trim() ? await findPlace(said, this.work.settings) : undefined); return this.state(name) }
    if (!said.trim()) { const l = this.link(name); delete l.place; this.save(); return this.state(name) }
    const p = await findPlace(said, this.work.settings), l = this.link(name)
    if (l.place?.place !== p.place) l.place = { ...p, rev: 0 }; else Object.assign(l.place, p)
    this.save(); return this.state(name)
  }
  busy(name?: string) { return name === undefined ? this.going.size > 0 : this.going.has(name) }
  private async alone<T>(name: string, f: () => Promise<T>): Promise<T> { if (this.going.has(name)) throw new Error(name.endsWith('/') ? 'Another file is syncing to this place. Try again when it is done.' : 'This file is syncing already'); this.going.add(name); try { return await f() } finally { this.going.delete(name) } }

  place(name: string, o: { publish: boolean; anyway: boolean }): Promise<Answer> {
    const go = () => this.alone(name, async () => {
      const p = this.goes(name); if (!p) throw new Error(`Choose a place for this ${this.work.project === null ? 'file' : 'project'} first`)
      const l = this.link(name); l.place = p
      const info = await keyInfo(this.work.settings); if (info.name && !info.places) throw new Error(`“${info.name}” may not change places. Give it ${NEEDS}, in the Creator Dashboard.`)
      const doc = await this.ready(name), sent = this.keep(l.key, { doc, base: {} }), r = await run(this.work.settings, p, placeScript({ doc, key: l.key, rev: p.rev + 1, last: p.rev, sent, ...o })).catch(e => { if (e instanceof Unsure) return this.saved(p, l.key, e); throw e }) as (Done & { unsure?: boolean }) | undefined
      if (typeof r?.ok !== 'boolean') throw new Error('Roblox did not say what came of it. Look at the place before trying again.')
      if (!r.ok) return { trouble: { stale: r.stale, replace: list(r.replace), lost: list(r.lost), ...(r.sounds ? { sounds: r.sounds } : {}) } }
      p.rev++; p.last = { at: Date.now(), hash: whole(doc), published: o.publish && !r.unsure, version: r.version }; this.save()
      if (r.unsure && o.publish) throw new Error('The screens are saved in the place, but Roblox did not say whether it was published. Publish again to be sure.')
      return { done: { ...r, added: list(r.added), updated: list(r.updated), left: list(r.left) } }
    })
    // One at a time into the one place of a project: each save starts from the last.
    return this.work.project === null ? go() : this.alone(`${this.work.project}/`, go)
  }
  // MARK: an open Studio

  private kept(key: string) { return join(this.work.folder, 'Sent', key) }
  /** What goes out is kept, to see later what was changed in Studio since. The last forty of a file are enough, and of its views. */
  private keep(key: string, was: Was, id = randomBytes(5).toString('hex')): string {
    const dir = this.kept(key), path = join(dir, `${id}.json`); mkdirSync(dir, { recursive: true }); writeFileSync(path + '.tmp', JSON.stringify(was)); renameSync(path + '.tmp', path)
    const all = readdirSync(dir).filter(f => f.endsWith('.json') && f.startsWith('view-') === id.startsWith('view-')); if (all.length > 40) for (const f of all.map(f => ({ f, at: statSync(join(dir, f)).mtimeMs })).sort((a, b) => b.at - a.at).slice(40)) rmSync(join(dir, f.f))
    return id
  }
  private was(key: string, id: string | undefined): Was | undefined { if (!id || !/^([0-9a-f]{10}|view-[0-9a-f]{16})$/.test(id)) return; try { return JSON.parse(readFileSync(join(this.kept(key), `${id}.json`), 'utf8')) } catch { return } }

  /** After an undo or a redo in the file. */
  followed(name: string) {
    const key = this.all[leafOf(name)]?.key, mine = this.took.filter(t => t.key === key && t.turn === this.work.store.turn(name)), store = this.work.store, put = (t: typeof mine[number], on: boolean) => { t.on = on; for (const s of t.sent) { const path = join(this.kept(t.key), `${s.id}.json`); if (existsSync(path)) { writeFileSync(path + '.tmp', on ? s.now : s.was); renameSync(path + '.tmp', path) } } }
    const holds = (t: typeof mine[number]) => store.went(name, t.after) || t.on && store.forgets(name) && !store.went(name, t.before)
    for (const t of [...mine].reverse()) if (t.on && !holds(t)) put(t, false)
    for (const t of mine) if (!t.on && holds(t)) put(t, true)
  }

  studios(): Promise<Open[]> { return this.studios_.list() }
  private async studio(id?: string): Promise<Open> {
    void this.all; if (this.bad) throw new Error(this.bad)
    const all = await this.studios_.list(); if (!all.length) throw new Error('No place is open in Studio')
    const s = id ? all.find(x => x.id === id || x.name === id) : all.length === 1 ? all[0] : undefined
    if (!s) throw new Error(id ? 'That Studio is not open any more' : `Several places are open in Studio: ${all.map(x => x.name).join(', ')}. Say which.`)
    if (s.playing) throw new Error(`“${s.name}” is playing. Stop the playtest first.`); return s
  }
  /** Each screen of this file that is there, with what it was when it was sent and what is different now. */
  private async compare(name: string, s: Open) {
    const l = this.link(name), cur = this.work.store.read(name).doc, { doc: out } = await this.out(name), local = this.work.locals()
    let r = JSON.parse(await this.studios_.run(s.id, readScript(l.key))) as Read; const were = new Map<string, Was>(), old = (r.screens = Object.values(r.screens)).filter(x => !x.sent && l.place?.last?.hash === whole(out))
    const at = (x: Read['screens'][number]) => x.sent ?? (old.includes(x) ? 'last' : ''), dirty = new Set<string>()
    for (const x of r.screens) { const id = at(x); if (!id || were.has(id)) continue; const w = id === 'last' ? { doc: out, base: {} } : this.was(l.key, id); if (w) were.set(id, w) }
    // Sent through Roblox's cloud: what it was is read from what it makes, once.
    const lack = r.screens.filter(x => { const w = were.get(at(x)); return w && !w.base[x.id] && w.doc.screens.some(y => y.id === x.id) }), one = (w: Was, id: string) => slim(w.doc, w.doc.screens.filter(y => y.id === id))
    if (lack.length) { const b = (JSON.parse(await this.studios_.run(s.id, readScript(l.key, lack.map(x => ({ id: x.id, make: toLuau(one(were.get(at(x))!, x.id), true) }))))) as Read).built; for (const x of lack) { const w = were.get(at(x))!; w.base[x.id] = based(tidy(b[x.id]!), compile(one(w, x.id))[0]!); if (at(x) !== 'last') dirty.add(at(x)) } }
    for (const id of dirty) this.keep(l.key, were.get(id)!, id)
    const found: Found[] = [], live: Record<string, Record<string, string[]>> = {}, unknown: string[] = [], tops = new Set(cur.screens.map(x => x.id))
    // What was sent has Roblox's ids for the images; the file has its own.
    for (const x of r.screens) { x.tree = tidy(x.tree); const w = were.get(at(x)); if (!w?.base[x.id]) { unknown.push(x.id); continue } if (!tops.has(x.id)) continue; const mine: Was = { doc: local.doc(w.doc), base: w.base }; live[x.id] = standing(w.base[x.id]!, x.tree); found.push(...changes(cur, mine, x.id, x.tree, local.id)) }
    return { link: l, cur, read: r, were, at, found: merged(found), live, unknown }
  }
  private shows(r: Read, doc: Doc): Look['views'] {
    const way = r.script && showsWith(r.script), has = way ? [...r.script!.matchAll(/^local (\w+View)\s*=\s*require\(/gm)].map(m => m[1]!) : []; if (!way || !has.length) return
    const mine = new Set(doc.screens.map(s => toView(doc, s.id!, way).name)); return has.some(n => mine.has(n)) ? { way, goes: untouched(r.script!) && has.every(n => mine.has(n)) } : undefined
  }
  async look(name: string, studio?: string): Promise<Look> {
    const s = await this.studio(studio), c = await this.compare(name, s), doc = (await this.out(name)).doc, now = (id: string) => hash(toLuau(slim(doc, doc.screens.filter(x => x.id === id)), true))
    const screens = doc.screens.map(x => ({ screen: x.id!, name: x.name ?? 'ScreenGui', there: c.read.screens.some(y => y.id === x.id), unknown: c.unknown.includes(x.id!) }))
    const same = c.read.screens.length > 0 && !c.found.length && doc.screens.every(x => { const y = c.read.screens.find(y => y.id === x.id), w = y && c.were.get(c.at(y)); return !!w && w.doc.screens.some(z => z.id === x.id) && hash(toLuau(slim(w.doc, w.doc.screens.filter(z => z.id === x.id)), true)) === now(x.id!) })
    const views = this.shows(c.read, doc); return { studio: s, screens, same, changes: c.found.map(shown), ...(views ? { views } : {}) }
  }
  /** Takes changes made in Studio into the file, as one undo step. Those that cannot be are named. */
  bring(name: string, keys: string[] | 'all', studio?: string): Promise<{ brought: Change[]; left: Change[] }> { return this.alone(name, async () => this.accept(name, keys, await this.compare(name, await this.studio(studio)), 'Studio has')) }
  // MARK: views
  // What was written is kept under the sum that the view itself has in it, so that it is found wherever the view went.

  /** What this view was when it was written. */
  wrote(name: string, sum: string): Was | undefined { const l = this.all[leafOf(name)]; return l && this.was(l.key, `view-${sum}`) }
  write(name: string, sum: string, was: Was) { const had = this.wrote(name, sum); if (had && JSON.stringify(had) === JSON.stringify(was)) return; const l = this.link(name); this.keep(l.key, was, `view-${sum}`); this.save() }
  /** Takes changes made in views into the file. `find` looks at them as they are now. */
  bringViews(name: string, keys: string[] | 'all', find: () => Promise<{ cur: Doc; found: Found[]; were: Map<string, Was> }>): Promise<{ brought: Change[]; left: Change[] }> { return this.alone(name, async () => { const c = await find(); return this.accept(name, keys, { ...c, were: new Map([...c.were].map(([sum, w]) => [`view-${sum}`, w])), link: this.link(name) }, 'The code has') }) }
  private async accept(name: string, keys: string[] | 'all', c: { cur: Doc; found: Found[]; were: Map<string, Was>; link: Link }, who: string): Promise<{ brought: Change[]; left: Change[] }> {
    const want = c.found.filter(f => !f.no && (keys === 'all' ? f.here === undefined && !f.unsure : keys.includes(f.key)))
    if (Array.isArray(keys)) { const gone = keys.filter(k => !c.found.some(f => f.key === k)); if (gone.length) throw new Error(`${who} changed since you looked. Check again.`) }
    const edits: Edit[] = [], done: Found[] = [], left = c.found.filter(f => !want.includes(f)); let doc = c.cur
    for (const f of want) try { doc = apply(doc, f.edits); edits.push(...f.edits); done.push(f) } catch (e) { left.push({ ...f, no: (e as Error).message }) }
    if (this.work.store.read(name).doc !== c.cur) throw new Error('The file changed meanwhile. Try again.')
    const before = new Map([...c.were].map(([id, w]) => [id, JSON.stringify(w)])), after = edits.length ? this.work.store.edit(name, edits).doc : c.cur
    for (const f of done) for (const t of f.take) t()
    const ids = await this.work.ids()
    for (const [id, w] of c.were) { for (const f of done) try { w.doc = apply(w.doc, resolvedEdits(f.edits, ids)) } catch { /* that part was not in what was sent */ } if (id !== 'last') this.keep(c.link.key, w, id) }
    if (after !== c.cur) { this.took.push({ key: c.link.key, turn: this.work.store.turn(name), before: c.cur, after, on: true, sent: [...c.were].filter(([id]) => id !== 'last').map(([id, w]) => ({ id, was: before.get(id)!, now: JSON.stringify(w) })) }); if (this.took.length > 20) this.took.shift() }
    return { brought: done.map(shown), left: left.map(shown) }
  }
  /** Puts the screens in the place that is open in Studio. The place is not saved. `without` sends it with images left empty that Roblox does not have. */
  send(name: string, anyway: boolean, studio?: string, without = false): Promise<LiveAnswer> {
    return this.alone(name, async () => {
      const s = await this.studio(studio), doc = await this.ready(name, without), c = await this.compare(name, s), lose = c.found.filter(f => !f.kept), names = c.read.screens.filter(x => c.unknown.includes(x.id) && doc.screens.some(y => y.id === x.id)).map(x => x.name)
      const none = { stale: false, replace: [], lost: [] }; if (!anyway && (lose.length || names.length)) return { trouble: { ...none, changes: lose.map(shown), unknown: names } }
      const sent = this.keep(c.link.key, { doc, base: {} }); this.save()
      const views = this.shows(c.read, doc), r = JSON.parse(await this.studios_.run(s.id, placeScript({ doc, alone: !!views?.goes, key: c.link.key, rev: 0, last: 0, publish: false, anyway, sent, live: c.live }))) as Done
      if (typeof r?.ok !== 'boolean') throw new Error('Studio did not say what came of it. Look at the place before trying again.')
      if (!r.ok) rmSync(join(this.kept(c.link.key), `${sent}.json`), { force: true })
      if (!r.ok) return { trouble: { ...none, replace: list(r.replace), lost: list(r.lost), changes: [], unknown: [] } }
      this.keep(c.link.key, { doc, base: Object.fromEntries(doc.screens.map(x => [x.id!, based(tidy(r.trees![x.id!]!), compile(slim(doc, [x]))[0]!)])) }, sent); this.save()
      const { trees: _, ...rest } = r; return { done: { ...rest, added: list(r.added), updated: list(r.updated), left: list(r.left) }, ...(views?.goes ? { views: views.way } : {}) }
    })
  }

  /** After an error that does not settle it: is this version in the place? */
  private async saved(p: Place & { rev: number }, key: string, e: Unsure): Promise<Done & { ok: true; unsure?: boolean }> {
    const r = await run(this.work.settings, p, savedScript(key, p.rev + 1)).catch(() => { throw new Error(`${e.message.replace(/\.$/, '')}. It may have been saved all the same: look at the place before trying again.`) })
    if (!list(r?.names).length) throw e
    return { ok: true, added: [], updated: list(r.names), left: [], kept: 0, version: r.version, unsure: true }
  }
}
const whole = (d: Doc) => hash(d.screens.map(s => toLuau(slim(d, [s]), true)).join('\n'))
/** An empty Luau table comes back as an object. */
const list = (v: unknown): string[] => Array.isArray(v) ? v.map(String) : []
export const shown = ({ edits: _, take: __, order: ___, ...c }: Found | (Change & Partial<Found>)): Change => c as Change
const resolvedEdits = (e: Edit[], id: (local: string) => string | undefined): Edit[] => JSON.parse(JSON.stringify(e).replace(/local:\/\/([a-z0-9]{12})/g, (all, x) => { const to = id(x); return to ? `rbxassetid://${to}` : all }))
