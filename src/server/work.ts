// Making and uploading images, for the page and for agents alike.

import type { Picture } from '../core/images.ts'
import { used } from '../core/images.ts'
import type { Library } from './library.ts'
import { make, type Asked } from './maker.ts'
import { keyInfo, moderation, upload } from './roblox.ts'
import type { Settings } from './settings.ts'
import type { Store } from './store.ts'

export class Work {
  readonly store: Store; readonly library: Library; readonly settings: Settings
  /** Its project; null for the files that are in none. */
  project: string | null
  private going = new Map<string, Promise<string>>()
  private checked = 0
  constructor(store: Store, library: Library, settings: Settings, project: string | null = null) { this.project = project; this.store = store; this.library = library; this.settings = settings }

  get folder() { return this.store.folderOf(this.project) }

  async make(name: string, a: Omit<Asked, 'like'> & { like?: string[] }): Promise<{ picture: Picture; by: string; note?: string }> {
    const like = (a.like ?? []).map(id => this.library.path(id))
    const r = await make(this.settings, { ...a, ...(a.slice ? { clear: true } : {}), like }); let picture = this.library.add(name, r.png, a.prompt), note = r.note
    // An image that can't be sliced was still paid for: it is kept, with a word about it.
    if (a.slice) try { picture = this.library.slice(picture.id) } catch (e) { note = [note, `${(e as Error).message}.`].filter(Boolean).join(' ') }
    return { picture, by: r.by, note }
  }

  /** Which of these Roblox does not have yet, for whoever uploads belong to now. */
  async missing(ids: string[]): Promise<string[]> { const o = (await keyInfo(this.settings)).owner; return ids.filter(id => !o || !this.library.get(id).uploads[o]) }
  /** Roblox's ids for them. Without a key there is no owner, and whatever was uploaded last will do. */
  async ids(): Promise<(id: string) => string | undefined> {
    const o = (await keyInfo(this.settings)).owner
    return id => { try { const u = this.library.get(id).uploads, by = o ?? Object.keys(u).at(-1), x = by === undefined ? undefined : u[by]; if (x) try { this.library.keep(id, by!) } catch { /* its list cannot be written now */ } return x?.id } catch { return undefined } }
  }
  /** The other way: Roblox's ids back to the person's own images. */
  locals(): { id: (asset: string) => string | undefined; doc: <T>(d: T) => T } {
    const mine = new Map(this.library.list().flatMap(p => Object.values(p.uploads).map(u => [u.id, `local://${p.id}`]))), id = (a: string) => mine.get(a)
    return { id, doc: d => JSON.parse(JSON.stringify(d).replace(/"rbxassetid:\/\/(\d+)"/g, (all, a) => { const to = id(a); return to ? `"${to}"` : all })) }
  }
  /** Each on its own: one that is turned down does not stop the rest. */
  async upload(ids: string[]): Promise<{ id: string; name: string; asset?: string; error?: string }[]> {
    const info = await keyInfo(this.settings); if (!info.ready) throw new Error(info.note)
    const out: { id: string; name: string; asset?: string; error?: string }[] = [], line = [...new Set(ids)]
    const next = async () => { for (let id = line.shift(); id; id = line.shift()) { const p = this.library.get(id); try { out.push({ id, name: p.name, asset: await this.one(p, info.owner!) }) } catch (e) { out.push({ id, name: p.name, error: (e as Error).message }) } } }
    await Promise.all([next(), next(), next()]); return out
  }
  private one(p: Picture, owner: string): Promise<string> {
    const have = p.uploads[owner]; if (have) return Promise.resolve(have.id)
    const k = `${owner} ${p.id}`, now = this.going.get(k); if (now) return now
    const go = (async () => { const r = await upload(this.settings, p.name, this.library.read(p.id), p.ext); this.library.uploaded(p.id, r.owner, r.uploaded); return r.uploaded.id })()
    this.going.set(k, go); const end = () => { this.going.delete(k) }; go.then(end, end); return go
  }
  used(name: string) { return used(this.store.read(name).doc).filter(id => this.library.has(id)) }
  /** Ask after those that moderation had not decided, at most once a minute. */
  async recheck() {
    if (Date.now() - this.checked < 60_000) return; this.checked = Date.now()
    const o = (await keyInfo(this.settings)).owner; if (!o) return
    for (const p of this.library.list()) { const u = p.uploads[o]; if (u && !/approved|rejected/i.test(u.state ?? '') && Date.now() - u.at < 14 * 864e5) { const state = await moderation(this.settings, u.id).catch(() => undefined); if (state && state !== u.state) this.library.judged(p.id, o, { ...u, state }) } }
  }
}
