// Writing the screens as views for React, Vide, Fusion or Facet, into a folder of the person's game or the place that is open in Studio. Only the editor's own files are ever
// written there, and one that was changed by hand, or that code may depend on, is asked about first.

import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { viewChanges, wrote } from '../core/back.ts'
import { slim } from '../core/components.ts'
import type { Doc } from '../core/edits.ts'
import { resolved } from '../core/images.ts'
import { leafOf } from '../core/names.ts'
import { merged, type Change, type Found, type Sent } from '../core/studio.ts'
import { isPackage, MARK, PACKAGE, runtime, shows, starter, toView, type Way } from '../core/views.ts'
import { versionOf } from './packages.ts'
import { folder, place, type Spot } from './places.ts'
import type { Open, Studios } from './studio.ts'
import { shown as plain, Sync } from './sync.ts'
import type { Work } from './work.ts'

/** What was chosen for a project, or for a file that is in none. It is kept on this computer, as the folder is. */
/** A place on Roblox has an id and one on this computer a file name. One that was never saved has neither. */
export const known = (p: Open) => p.place ? { key: `place:${p.place}`, kept: true } : /\.rbxlx?$/i.test(p.name) ? { key: `file:${p.name}`, kept: true } : { key: `open:${p.id}`, kept: false }
export interface Target { way: Way; /** Into the place that is open in Studio, or into a folder. */ to?: 'studio' | 'folder'; folder: string; package?: string; /** Screens that are not written, by id. */ skip?: string[] }
export interface Written {
  screen: string; name: string; file: string; on: boolean; state: 'new' | 'same' | 'changed'
  /** Why it is asked about first: it was changed by hand, came from another file, or code may use what it does not have any more. */
  ask: string[]; /** Names code can give or be told of since then. */ fresh: string[]; /** Why it cannot be written. */ trouble: string[]
}
export interface Views {
  way: Way; to: 'studio' | 'folder'; folder: string; package: string; /** Where in the game they go, if that is known. */ base?: string; /** What is wrong with where they go. */ problem?: string; /** The place that is open. */ studio?: string; /** What it is known by, and whether that holds after it is closed. */ spot?: { key: string; kept: boolean }
  views: Written[]; /** What was changed by hand in them since they were written. */ changes: Change[]; /** Of these it is not known what was written, so a change may also be one that was made here. */ unsure: string[]; runtime: 'new' | 'same' | 'changed'; /** Images that are not on Roblox yet. */ images: string[]; /** Views of this file whose screen is gone. They are left there. */ left: string[]
  /** The framework and its version, if it is added with the views. */ adds?: string; /** What is changed for it besides. */ also?: string; /** What is not done, and why. */ notes: string[]; /** Good to know, no more. */ aside: string[]
  /** The script that shows them: where it goes if it is not there, and whether it is made unless someone says otherwise. */ starter?: { at: string; make: boolean; /** There is one to show even if nothing is replaced. */ alone: boolean; /** The editor's own is there, as it was made, and shows others or with something else: this takes its place. */ again?: boolean }
  /** Screens that a sync put into StarterGui, which the views can take the place of; `make` if nothing in the game seems to use them. */ replace?: { names: string[]; make: boolean }
}

const CHECK = /^-- Check: ([0-9a-f]{16})$/m, even = (s: string) => s.replace(/\r\n/g, '\n')
const sum = (s: string) => createHash('sha256').update(even(s).replace(CHECK, '-- Check: ')).digest('hex').slice(0, 16)
/** With a sum of what is in it, to see later, on any computer, whether someone changed it. */
export const signed = (s: string) => { const at = s.indexOf('\n', s.indexOf(MARK)) + 1, t = `${s.slice(0, at)}-- Check: ${'0'.repeat(16)}\n${s.slice(at)}`; return t.replace(CHECK, `-- Check: ${sum(t)}`) }
export const untouched = (s: string) => CHECK.exec(even(s))?.[1] === sum(s)
/** What the script that shows the views does it with. */
export const showsWith = (s: string): Way | undefined => /\bReactRoblox\b/.test(s) ? 'React' : /\bFusion\.scoped\b/.test(s) ? 'Fusion' : /\bFacet\.(Roblox|app)\b/.test(s) ? 'Facet' : /\bvide\.mount\b/.test(s) ? 'Vide' : undefined
const sumOf = (s: string) => CHECK.exec(even(s))?.[1]
const isMade = (s: string) => s.slice(0, 300).includes(MARK) && CHECK.test(even(s))
const from = (s: string) => new RegExp(`^${MARK}, from (.*?)\\. Sending the design`, 'm').exec(s)?.[1]
/** The names in its types: "title" and "Item.armor", with whether each can be left out. */
export function names(code: string): Map<string, boolean> { const out = new Map<string, boolean>(); for (const [, type, body] of even(code).matchAll(/^export type (\w+) = \{\n([\s\S]*?)^\}/gm)) for (const [, k, t] of body!.matchAll(/^\t(\w+): (.*),$/gm)) out.set(type === 'Props' ? k! : `${type}.${k}`, /\?/.test(t!)); return out }
const said = (l: string[]) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`

export class Handoff {
  private work: Work; private studios: Studios; /** Keeps what was written. */ private sync: Sync
  constructor(work: Work, studios: Studios, sync = new Sync(work, studios)) { this.work = work; this.studios = studios; this.sync = sync }
  private key(name: string) { return this.work.project === null ? join(this.work.folder, leafOf(name)) : this.work.folder }
  target(name: string): Target | undefined { return this.work.settings.now.views[this.key(name)] }
  choose(name: string, o: Partial<Target>) {
    const was = this.target(name), way = o.way ?? was?.way ?? 'React', dir = (o.folder ?? was?.folder ?? '').trim(), lib = (o.package ?? (o.way && o.way !== was?.way ? '' : was?.package) ?? '').trim(), skip = o.skip ?? was?.skip, to = o.to ?? was?.to ?? (dir ? 'folder' : 'studio')
    this.work.settings.set({ views: { ...this.work.settings.now.views, [this.key(name)]: { way, to, folder: dir, ...(lib && lib !== PACKAGE[way] ? { package: lib } : {}), ...(skip?.length ? { skip } : {}) } } })
  }
  /** What was chosen goes along with a project or a file that gets another name. */
  moved(was: string, now: string) { const { [was]: t, ...rest } = this.work.settings.now.views; if (t) this.work.settings.set({ views: { ...rest, [now]: t } }) }
  private async spot(t: Target, lib: string, studio?: string): Promise<Spot & { place?: Open }> {
    if (t.to === 'folder') return folder(t.folder, t.way, lib)
    const no = (problem: string, place?: Open): Spot & { place?: Open } => ({ problem, ...(place ? { place } : {}), read: () => undefined, list: () => [], has: 'no', starter: {}, guis: [], put: async () => {} })
    let all: Open[]; try { all = await this.studios.list() } catch (e) { return no((e as Error).message) }
    const s = studio === undefined ? all.length === 1 ? all[0] : undefined : all.find(x => x.id === studio || x.name === studio)
    if (!s) return no(all.length && studio === undefined ? `Several places are open in Studio: ${all.map(x => x.name).join(', ')}. Say which` : 'That place is not open in Studio. Open it, and turn the connection on there')
    return s.playing ? no('The place is playing. Stop the playtest first', s) : { ...await place(this.studios, s.id, t.way, lib), place: s }
  }
  private async made(name: string, studio?: string) {
    const { doc } = this.work.store.read(name), was = this.target(name), t: Target = { way: 'React', folder: '', ...was, to: was?.to ?? (was?.folder ? 'folder' : 'studio') }, lib = t.package ?? PACKAGE[t.way], good = isPackage(lib), spot = await this.spot(t, good ? lib : PACKAGE[t.way], studio)
    const ids = await this.work.ids(), r = resolved(slim(doc, doc.screens), ids), { without } = resolved(slim(doc, doc.screens.filter(s => !t.skip?.includes(s.id!))), ids), views = doc.screens.map(s => ({ s, v: toView(r.doc, s.id!, t.way, { from: name, ...(good ? { package: lib } : {}) }) }))
    return { cur: doc, doc: r.doc, t, lib, spot, views, without, problem: spot.problem ?? (good ? undefined : `${lib} is not a way to a module, such as ${PACKAGE[t.way]}`) }
  }
  /** A view to compare with later. Nothing if it cannot be: then it is only known that one was changed. */
  private was(doc: Doc, screen: string, code: string): Sent | undefined { try { return { doc: slim(doc, doc.screens.filter(s => s.id === screen)), base: { [screen]: wrote(doc, screen, code) } } } catch { return } }
  /** What was changed by hand in the views that are there. */
  private back(m: Awaited<ReturnType<Handoff['made']>>, name: string): { found: Found[]; were: Map<string, Sent>; /** Those that could be looked at, by the name of the view. */ of: Map<string, Found[]>; unsure: string[] } {
    const skip = new Set(m.t.skip), local = this.work.locals(), were = new Map<string, Sent>(), of = new Map<string, Found[]>(), unsure: string[] = []
    if (!m.problem) for (const { s, v } of m.views) {
      const had = skip.has(s.id!) ? undefined : m.spot.read(`${v.name}.luau`); if (had === undefined || !isMade(had) || untouched(had)) continue
      const sum = sumOf(had)!, kept = this.sync.wrote(name, sum), fits = !kept && sumOf(signed(v.code)) === sum; if (!kept && !fits && from(had) !== name) continue
      // Written somewhere that did not keep what it was: by what the design is now, a change can be from either side.
      const was = kept ?? this.was(m.doc, s.id!, signed(v.code)); if (!was?.base[s.id!]) continue; const found = viewChanges(m.cur, { doc: local.doc(was.doc), base: was.base }, s.id!, had, local.id)
      if (kept || fits) were.set(sum, was); else if (found.length) { unsure.push(v.name); for (const f of found) f.unsure = true }
      of.set(v.name, found)
    }
    return { found: merged([...of.values()].flat()), were, of, unsure }
  }
  private judge(m: Awaited<ReturnType<Handoff['made']>>, name: string, back: Map<string, Found[]>) {
    const skip = new Set(m.t.skip), count = new Map<string, number>(); for (const { s, v } of m.views) if (!skip.has(s.id!)) count.set(v.name.toLowerCase(), (count.get(v.name.toLowerCase()) ?? 0) + 1)
    return m.views.map(({ s, v }) => {
      const file = `${v.name}.luau`, had = m.spot.read(file), code = signed(v.code), trouble = [...v.trouble], ask: string[] = [], fresh: string[] = [], on = !skip.has(s.id!)
      if (on && count.get(v.name.toLowerCase())! > 1) trouble.push(`Two screens would both be ${v.name}: give one another name`)
      if (had !== undefined && even(had) !== code) {
        if (!isMade(had)) trouble.push(`${file} is there already, and the editor did not make it. Move it, or give the screen another name`)
        else {
          const was = names(had), now = names(code), gone = [...was.keys()].filter(k => !now.has(k)), need = [...now].filter(([k, can]) => !can && !was.has(k) && [...was.keys()].some(w => w.startsWith(`${k.split('.')[0]}.`))).map(([k]) => k)
          const hand = back.get(v.name); if (!untouched(had) && (!hand || hand.length)) ask.push(hand ? `It was changed by hand since, and this is lost: ${hand.slice(0, 4).map(f => `${f.who.split(' › ').slice(-2).join(' › ')} ${f.what}`).join(', ')}${hand.length > 4 ? ` and ${hand.length - 4} more` : ''}` : 'It was changed by hand since. What was changed there is lost')
          if (from(had) !== undefined && from(had) !== name) ask.push(`It came from “${from(had)}”`)
          if (gone.length) ask.push(`It no longer has ${said(gone)}. Code that uses ${gone.length > 1 ? 'them' : 'it'} has to change`)
          if (need.length) ask.push(`Each item now needs ${said(need)}`)
          fresh.push(...[...now.keys()].filter(k => !was.has(k) && !need.includes(k)))
        }
      }
      return { code, w: { screen: s.id!, name: v.name, file, on, state: had === undefined ? 'new' : even(had) === code ? 'same' : 'changed', ask, fresh, trouble } satisfies Written }
    })
  }
  private async all(name: string, studio?: string) {
    const m = await this.made(name, studio), { spot } = m, r = spot.read('Runtime.luau'), back = this.back(m, name), all = this.judge(m, name, back.of), mine = new Set(m.views.map(x => `${x.v.name}.luau`.toLowerCase())), on = all.filter(x => x.w.on).map(x => x.w)
    const left = spot.list().filter(f => f.endsWith('View.luau') && !mine.has(f.toLowerCase())).filter(f => { const t = spot.read(f); return t && isMade(t) && from(t) === name })
    // One that is in StarterGui as well would be there twice.
    const gui = (x: { s: { name?: string } }) => x.s.name ?? 'ScreenGui', twice = m.views.filter(x => on.some(w => w.screen === x.s.id) && spot.guis.some(g => g.name === gui(x))), old = spot.starter.text
    const swap = spot.guis.filter(g => g.ours && twice.some(x => gui(x) === g.name)), stuck = twice.filter(x => !swap.some(g => g.name === gui(x))), view = (x: typeof m.views[number]) => ({ name: x.v.name, gui: gui(x), start: x.v.start })
    const shown = (replaced: boolean) => m.views.filter(x => on.some(w => w.screen === x.s.id) && !(replaced ? stuck : twice).includes(x)).map(view), off = !!spot.starter.off, lacks = old === undefined || off ? [] : shown(true).map(v => v.name).filter(n => !new RegExp(`\\b${n}\\b`).test(old))
    const gone = stuck.map(x => `“${gui(x)}”`), them = gone.length > 1, lit = shows(shown(true)), other = old !== undefined && !off && showsWith(old) !== undefined && showsWith(old) !== m.t.way, again = old !== undefined && untouched(old) && (other || lacks.length > 0), fresh = !!spot.starter.at && (old === undefined || again), dark = fresh ? shown(true).filter(v => v.start === 'cover' && !lit.has(v.name)).map(v => v.name) : []
    const notes = m.problem ? [] : [...[spot.note, spot.starter.why].filter(x => x !== undefined), ...(gone.length ? [`${said(gone)} ${them ? 'are' : 'is'} also in StarterGui, and not only from here, so the script leaves ${them ? 'them' : 'it'} out. To use the ${them ? 'views' : 'view'} instead, delete ${them ? 'them' : 'it'} there`] : []), ...(again ? [] : other ? [`${spot.starter.at} shows them with ${showsWith(old!)}, and was changed by hand. Delete it, and sending again makes one for ${m.t.way}`] : lacks.length ? [`${spot.starter.at} does not show ${said(lacks)} yet: add ${lacks.length > 1 ? 'them' : 'it'} there`] : [])]
    const look: Views = {
      way: m.t.way, to: m.t.to!, folder: m.t.folder, package: m.lib, ...(spot.base ? { base: spot.base } : {}), ...(spot.place ? { studio: spot.place.name, spot: known(spot.place) } : {}), ...(m.problem ? { problem: m.problem } : r !== undefined && !isMade(r) ? { problem: `The Runtime that is ${m.t.to === 'folder' ? 'in that folder' : `in ${spot.base}`} is not the editor’s. ${m.t.to === 'folder' ? 'Choose a folder that is only for views' : 'Give it another name'}` } : {}),
      views: all.map(x => x.w), changes: back.found.map(plain), unsure: back.unsure, runtime: r === undefined ? 'new' : even(r) === signed(runtime()) ? 'same' : 'changed', images: m.without.map(id => this.work.library.has(id) ? this.work.library.get(id).name : id), left, notes, aside: dark.length ? [`${said(dark)} covers the whole screen, so the script has it off to start with`] : [],
      ...(!m.problem && spot.has === 'missing' ? { adds: `${m.t.way} ${versionOf(m.t.way)}`, ...(spot.also ? { also: spot.also } : {}) } : {}), ...(!m.problem && fresh && shown(true).length ? { starter: { at: spot.starter.at!, ...(again ? { again } : {}), make: again || spot.has === 'missing' || spot.mounts === false, alone: shown(false).length > 0 } } : {}),
      ...(!m.problem && swap.length ? { replace: { names: swap.map(g => g.name), make: swap.every(g => !g.used) && (old !== undefined || spot.has === 'missing' || spot.mounts === false) } } : {}),
    }
    return { m, all: all.filter(x => x.w.on), look, shown, r }
  }
  /** Takes what was changed by hand in the views into the file, as one undo step. The views stay as they are until the next send. */
  bring(name: string, keys: string[] | 'all', studio?: string): Promise<{ brought: Change[]; left: Change[] }> { return this.sync.bringViews(name, keys, async () => { const m = await this.made(name, studio); if (m.problem) throw new Error(m.problem); return { cur: m.cur as Doc, ...this.back(m, name) } }) }
  async look(name: string, studio?: string): Promise<Views> { return (await this.all(name, studio)).look }
  /** Writes what is new or different, and adds the framework if the game has none. Without `anyway`, nothing at all if one of them has to be asked about. */
  async send(name: string, o: { anyway?: boolean; without?: boolean; starter?: boolean; /** Take the same screens out of StarterGui. Not unless it is said. */ replace?: boolean; studio?: string } = {}): Promise<{ written: string[]; where: string; added?: string; starter?: string; replaced?: string[] } | { ask: { name: string; why: string[] }[] }> {
    const { m, all, look: l, shown, r } = await this.all(name, o.studio); if (l.problem) throw new Error(l.problem)
    const bad = all.find(x => x.w.trouble.length); if (!all.length) throw new Error('There is no screen to write'); if (bad) throw new Error(`${bad.w.name}: ${bad.w.trouble[0]}`)
    if (m.without.length && !o.without) throw new Error(`These images are not on Roblox yet: ${l.images.join(', ')}`)
    const ask = [...all.filter(x => x.w.ask.length).map(x => ({ name: x.w.name, why: x.w.ask })), ...(r !== undefined && !untouched(r) ? [{ name: 'Runtime', why: ['It was changed by hand since. What was changed there is lost'] }] : [])]; if (ask.length && !o.anyway) return { ask }
    // The runtime first, as the views go by it.
    const files: [string, string][] = [...(l.runtime !== 'same' ? [['Runtime.luau', signed(runtime())] as [string, string]] : []), ...all.filter(x => x.w.state !== 'same').map(x => [x.w.file, x.code] as [string, string])], out = o.replace && l.replace ? l.replace.names : [], show = shown(out.length > 0), script = l.starter && show.length && (o.starter ?? l.starter.make) ? signed(starter(m.t.way, show, l.base!, m.lib)) : undefined
    for (const x of all) { const was = this.was(m.doc, x.w.screen, x.code); if (was) this.sync.write(name, sumOf(x.code)!, was) }
    if (files.length || l.adds || script || out.length) await m.spot.put({ files, packages: l.adds ? m.t.way : undefined, starter: script, ...(script && l.starter?.again ? { again: true } : {}), ...(out.length ? { out } : {}) })
    return { written: files.map(f => f[0]), where: m.t.to === 'folder' ? m.t.folder : `${l.base} of “${l.studio}”`, ...(l.adds ? { added: l.adds } : {}), ...(script ? { starter: l.starter!.at } : {}), ...(out.length ? { replaced: out } : {}) }
  }
}
