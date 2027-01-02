// The browser tabs. They do the drawing and the asking; the server sends a job and a tab posts back its answer.

import { randomUUID } from 'node:crypto'
import type { ServerResponse } from 'node:http'
import { projectOf } from '../core/names.ts'
import type { Moved } from './store.ts'

interface Tab { res: ServerResponse; phone: boolean; id: string; /** The file it has open. */ name: string }

export class Page {
  private tabs: Tab[] = []
  private waiting = new Map<string, { res: ServerResponse; ok: (v: any) => void; no: (e: Error) => void }>()
  /** What the person is being asked, on every tab: the first answer counts. */
  private asking = new Map<string, { m: object; failed: Set<string>; ok: (v: any) => void; no: (e: Error) => void; lonely?: NodeJS.Timeout }>()
  private n = 0
  /** The file the newest tab shows, and the one the person chose last by hand, and when: a tab also goes along with agents. */
  showing = ''; choice = ''; chosen = 0
  private address: string
  constructor(address: string) { this.address = address }

  join(res: ServerResponse, phone: boolean, id = '') {
    const t: Tab = { res, phone, id, name: '' }; this.tabs.push(t)
    // A tab that comes later, or was away, is asked too, and closes what was answered elsewhere.
    this.to(t, { type: 'asking', ids: [...this.asking.keys()] }); for (const a of this.asking.values()) { clearTimeout(a.lonely); this.to(t, a.m) }
    res.on('close', () => { this.tabs = this.tabs.filter(x => x !== t); if (!this.tabs.length) this.alone(); for (const [id, w] of this.waiting) if (w.res === res) { this.waiting.delete(id); w.no(new Error('The browser tab was closed')) } })
  }
  tell(m: object) { for (const t of this.tabs) t.res.write(`data: ${JSON.stringify(m)}\n\n`) }
  private to(t: Tab, m: object) { t.res.write(`data: ${JSON.stringify(m)}\n\n`) }
  /** To those that have this file open. */
  say(text: string, name: string) { for (const t of this.tabs) if (t.name === name) this.to(t, { type: 'say', text }) }
  /** What a tab has open now. `how` is why: the person chose it, it went along with an agent, or it only says so again. */
  shows(id: string, name: string, how: 'chose' | 'followed' | 'again') { const t = this.tabs.find(x => x.id === id && id); if (t) t.name = name; if (how !== 'again' || !this.showing) this.showing = name; if (how === 'chose' || how === 'again' && !this.choice) { this.choice = name; this.chosen = Date.now() } }
  /** An agent opened a file. Tabs in that project go along; a tab in another one is only told, so nobody is taken away from what they do. */
  open(name: string, who: string) { const p = projectOf(name); let any = false; for (const t of this.tabs) if (!t.name || projectOf(t.name) === p) { any = true; t.name = name; this.to(t, { type: 'open', name }) } if (any) this.showing = name; else this.tell({ type: 'elsewhere', name, who }); return any }
  moved({ from, to }: Moved) { const now = (n: string) => n === from ? to : from.endsWith('/') && n.startsWith(from) ? to + n.slice(from.length) : n; this.showing = now(this.showing); this.choice = now(this.choice); for (const t of this.tabs) t.name = now(t.name) }
  /** The newest tab does it, on a computer if there is one, and one that has the project open first. */
  ask<T = any>(kind: string, m: object, seconds: number, project: string | null = null): Promise<T> {
    const t = this.tabs.findLast(x => !x.phone && x.name && projectOf(x.name) === project) ?? this.tabs.findLast(x => !x.phone) ?? this.tabs.at(-1); if (!t) return Promise.reject(new Error(`Ask the person to open ${this.address} in their browser first: the page does the drawing and the asking`))
    const id = `j${++this.n}`
    return new Promise((ok, no) => {
      const timer = setTimeout(() => { this.waiting.delete(id); t.res.write(`data: ${JSON.stringify({ type: 'drop', id })}\n\n`); no(new Error('The browser tab did not answer')) }, seconds * 1000)
      this.waiting.set(id, { res: t.res, ok: v => { clearTimeout(timer); ok(v) }, no: e => { clearTimeout(timer); no(e) } })
      t.res.write(`data: ${JSON.stringify({ type: 'job', id, kind, ...m })}\n\n`)
    })
  }
  /** Nobody is left to answer. A reload or a phone that looks away comes back, so that gets a moment. */
  private alone() { for (const a of this.asking.values()) { clearTimeout(a.lonely); a.lonely = setTimeout(() => a.no(new Error('The browser tab was closed')), 30_000); a.lonely.unref() } }
  /** A question for the person: on every tab, the phone's too, until one of them answers it. */
  question(kind: string, m: object, seconds: number): Promise<boolean> {
    if (!this.tabs.length) return Promise.reject(new Error(`Ask the person to open ${this.address} in their browser first: the page does the drawing and the asking`))
    const id = `q${randomUUID()}`, job = { type: 'job', id, kind, ...m }
    return new Promise<boolean>((ok, no) => {
      const timer = setTimeout(() => end(() => no(new Error('The person did not answer'))), seconds * 1000)
      const end = (f: () => void) => { clearTimeout(timer); clearTimeout(this.asking.get(id)?.lonely); this.asking.delete(id); this.tell({ type: 'drop', id }); f() }
      this.asking.set(id, { m: job, failed: new Set(), ok: v => end(() => ok(v === true)), no: e => end(() => no(e)) }); this.tell(job)
    })
  }
  answer(b: { id: string; value?: unknown; error?: string; tab?: string }) {
    const q = this.asking.get(b.id)
    // One tab that could not show it does not speak for the others.
    if (q) { if (!b.error) q.ok(b.value); else { q.failed.add(b.tab ?? ''); if (q.failed.size >= this.tabs.length) q.no(new Error(b.error)) } return {} }
    const w = this.waiting.get(b.id); if (!w) throw new Error('Nobody is waiting for that any more'); this.waiting.delete(b.id); b.error ? w.no(new Error(b.error)) : w.ok(b.value); return {} }
}

/** Work that takes longer than an agent's tool call may. It goes on by itself, and is asked after by its id. */
export class Jobs {
  private all = new Map<string, { done: Promise<unknown>; end?: { value?: unknown; error?: string } }>()
  private n = 0
  start(work: Promise<unknown>): string {
    const id = `job${++this.n}`, j: { done: Promise<unknown>; end?: { value?: unknown; error?: string } } = { done: Promise.resolve() }
    j.done = work.then(value => { j.end = { value } }, e => { j.end = { error: (e as Error).message } }); this.all.set(id, j)
    if (this.all.size > 200) this.all.delete(this.all.keys().next().value!)
    return id
  }
  /** What came of it, or null if it is still going after this long. */
  async wait(id: string, seconds: number): Promise<{ value?: unknown; error?: string } | null> {
    const j = this.all.get(id); if (!j) throw new Error(`There is no job ${id}. They are forgotten when the editor is restarted.`)
    let t: NodeJS.Timeout | undefined; await Promise.race([j.done, new Promise(ok => { t = setTimeout(ok, seconds * 1000) })]); clearTimeout(t); return j.end ?? null
  }
}
