// Writing the screens as React or Vide views, into a folder of the person's game. Only the editor's own files are ever
// written there, and one that was changed by hand, or that code may depend on, is asked about first.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { slim } from '../core/components.ts'
import { resolved } from '../core/images.ts'
import { leafOf } from '../core/names.ts'
import { isPackage, MARK, PACKAGE, runtime, toView, type Way } from '../core/views.ts'
import type { Work } from './work.ts'

/** What was chosen for a project, or for a file that is in none. It is kept on this computer, as the folder is. */
export interface Target { way: Way; folder: string; package?: string; /** Screens that are not written, by id. */ skip?: string[] }
export interface Written {
  screen: string; name: string; file: string; on: boolean; state: 'new' | 'same' | 'changed'
  /** Why it is asked about first: it was changed by hand, came from another file, or code may use what it does not have any more. */
  ask: string[]; /** Names code can give or be told of since then. */ fresh: string[]; /** Why it cannot be written. */ trouble: string[]
}
export interface Views { way: Way; folder: string; package: string; /** What is wrong with the folder or the package. */ problem?: string; views: Written[]; runtime: 'new' | 'same' | 'changed'; /** Images that are not on Roblox yet. */ images: string[]; /** Views of this file whose screen is gone. They are left there. */ left: string[] }

const CHECK = /^-- Check: ([0-9a-f]{16})$/m, even = (s: string) => s.replace(/\r\n/g, '\n')
const sum = (s: string) => createHash('sha256').update(even(s).replace(CHECK, '-- Check: ')).digest('hex').slice(0, 16)
/** With a sum of what is in it, to see later, on any computer, whether someone changed it. */
export const signed = (s: string) => { const at = s.indexOf('\n', s.indexOf(MARK)) + 1, t = `${s.slice(0, at)}-- Check: ${'0'.repeat(16)}\n${s.slice(at)}`; return t.replace(CHECK, `-- Check: ${sum(t)}`) }
const isMade = (s: string) => s.slice(0, 300).includes(MARK) && CHECK.test(even(s)), untouched = (s: string) => CHECK.exec(even(s))?.[1] === sum(s)
const from = (s: string) => new RegExp(`^${MARK}, from (.*?)\\. Sending the design`, 'm').exec(s)?.[1]
/** The names in its types: "title" and "Item.armor", with whether each can be left out. */
export function names(code: string): Map<string, boolean> { const out = new Map<string, boolean>(); for (const [, type, body] of even(code).matchAll(/^export type (\w+) = \{\n([\s\S]*?)^\}/gm)) for (const [, k, t] of body!.matchAll(/^\t(\w+): (.*),$/gm)) out.set(type === 'Props' ? k! : `${type}.${k}`, /\?/.test(t!)); return out }
const said = (l: string[]) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`

export class Handoff {
  private work: Work
  constructor(work: Work) { this.work = work }
  private key(name: string) { return this.work.project === null ? join(this.work.folder, leafOf(name)) : this.work.folder }
  target(name: string): Target | undefined { return this.work.settings.now.views[this.key(name)] }
  choose(name: string, o: Partial<Target>) {
    const was = this.target(name), way = o.way ?? was?.way ?? 'React', folder = (o.folder ?? was?.folder ?? '').trim(), lib = (o.package ?? (o.way && o.way !== was?.way ? '' : was?.package) ?? '').trim(), skip = o.skip ?? was?.skip
    this.work.settings.set({ views: { ...this.work.settings.now.views, [this.key(name)]: { way, folder, ...(lib && lib !== PACKAGE[way] ? { package: lib } : {}), ...(skip?.length ? { skip } : {}) } } })
  }
  /** What was chosen goes along with a project or a file that gets another name. */
  moved(was: string, now: string) { const { [was]: t, ...rest } = this.work.settings.now.views; if (t) this.work.settings.set({ views: { ...rest, [now]: t } }) }
  private async made(name: string) {
    const { doc } = this.work.store.read(name), t = this.target(name) ?? { way: 'React' as Way, folder: '' }, folder = t.folder && resolve(t.folder.replace(/^~(?=\/|$)/, homedir())), lib = t.package ?? PACKAGE[t.way]
    const ids = await this.work.ids(), r = resolved(slim(doc, doc.screens), ids), { without } = resolved(slim(doc, doc.screens.filter(s => !t.skip?.includes(s.id!))), ids), good = isPackage(lib), views = doc.screens.map(s => ({ s, v: toView(r.doc, s.id!, t.way, { from: name, ...(good ? { package: lib } : {}) }) })), read = (f: string) => { try { return readFileSync(join(folder, f), 'utf8') } catch { return undefined } }
    const problem = !folder ? 'Choose the folder of your game to write to' : !isAbsolute(t.folder.replace(/^~/, homedir())) ? 'Give the whole path of the folder, from / or ~' : existsSync(folder) ? statSync(folder).isDirectory() ? undefined : 'That is a file, not a folder' : existsSync(dirname(folder)) ? undefined : `There is no folder ${dirname(folder)}`
    return { doc, t, folder, lib, views, without, read: problem ? () => undefined : read, problem: problem ?? (good ? undefined : `${lib} is not a way to a module, such as ${PACKAGE[t.way]}`) }
  }
  private judge(m: Awaited<ReturnType<Handoff['made']>>, name: string) {
    const skip = new Set(m.t.skip), count = new Map<string, number>(); for (const { s, v } of m.views) if (!skip.has(s.id!)) count.set(v.name.toLowerCase(), (count.get(v.name.toLowerCase()) ?? 0) + 1)
    return m.views.map(({ s, v }) => {
      const file = `${v.name}.luau`, had = m.read(file), code = signed(v.code), trouble = [...v.trouble], ask: string[] = [], fresh: string[] = [], on = !skip.has(s.id!)
      if (on && count.get(v.name.toLowerCase())! > 1) trouble.push(`Two screens would both be ${v.name}: give one another name`)
      if (had !== undefined && even(had) !== code) {
        if (!isMade(had)) trouble.push(`${file} is there already, and the editor did not make it. Move it, or give the screen another name`)
        else {
          const was = names(had), now = names(code), gone = [...was.keys()].filter(k => !now.has(k)), need = [...now].filter(([k, can]) => !can && !was.has(k) && [...was.keys()].some(w => w.startsWith(`${k.split('.')[0]}.`))).map(([k]) => k)
          if (!untouched(had)) ask.push('It was changed by hand since. What was changed there is lost')
          if (from(had) !== undefined && from(had) !== name) ask.push(`It came from “${from(had)}”`)
          if (gone.length) ask.push(`It no longer has ${said(gone)}. Code that uses ${gone.length > 1 ? 'them' : 'it'} has to change`)
          if (need.length) ask.push(`Each item now needs ${said(need)}`)
          fresh.push(...[...now.keys()].filter(k => !was.has(k) && !need.includes(k)))
        }
      }
      return { code, w: { screen: s.id!, name: v.name, file, on, state: had === undefined ? 'new' : even(had) === code ? 'same' : 'changed', ask, fresh, trouble } satisfies Written }
    })
  }
  async look(name: string): Promise<Views> {
    const m = await this.made(name), r = m.read('Runtime.luau'), all = this.judge(m, name), mine = new Set(m.views.map(x => `${x.v.name}.luau`.toLowerCase()))
    const left = m.problem || !existsSync(m.folder) ? [] : readdirSync(m.folder).filter(f => f.endsWith('View.luau') && !mine.has(f.toLowerCase())).filter(f => { const t = m.read(f); return t && isMade(t) && from(t) === name })
    return { way: m.t.way, folder: m.t.folder, package: m.lib, ...(m.problem ? { problem: m.problem } : r !== undefined && !isMade(r) ? { problem: 'Runtime.luau in that folder is not the editor’s. Choose a folder that is only for views' } : {}), views: all.map(x => x.w), runtime: r === undefined ? 'new' : even(r) === signed(runtime()) ? 'same' : 'changed', images: m.without.map(id => this.work.library.has(id) ? this.work.library.get(id).name : id), left }
  }
  /** Writes what is new or different. Without `anyway`, nothing at all if one of them has to be asked about. */
  async send(name: string, anyway = false, without = false): Promise<{ written: string[]; folder: string } | { ask: { name: string; why: string[] }[] }> {
    const l = await this.look(name); if (l.problem) throw new Error(l.problem)
    const m = await this.made(name), all = this.judge(m, name).filter(x => x.w.on), bad = all.find(x => x.w.trouble.length)
    if (!all.length) throw new Error('There is no screen to write'); if (bad) throw new Error(`${bad.w.name}: ${bad.w.trouble[0]}`)
    if (m.without.length && !without) throw new Error(`These images are not on Roblox yet: ${l.images.join(', ')}`)
    const r = m.read('Runtime.luau'), hand = r !== undefined && !untouched(r), ask = [...all.filter(x => x.w.ask.length).map(x => ({ name: x.w.name, why: x.w.ask })), ...(hand ? [{ name: 'Runtime', why: ['It was changed by hand since. What was changed there is lost'] }] : [])]
    if (ask.length && !anyway) return { ask }
    mkdirSync(m.folder, { recursive: true }); const written: string[] = [], put = (f: string, code: string) => { const p = join(m.folder, f); writeFileSync(p + '.tmp', code); renameSync(p + '.tmp', p); written.push(f) }
    // The runtime first, as the views go by it.
    if (l.runtime !== 'same') put('Runtime.luau', signed(runtime())); for (const x of all) if (x.w.state !== 'same') put(x.w.file, x.code)
    return { written, folder: m.folder }
  }
}
