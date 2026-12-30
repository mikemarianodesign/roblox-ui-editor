// The browser tabs. They do the drawing and the asking; the server sends a job and a tab posts back its answer.

import type { ServerResponse } from 'node:http'

export class Page {
  private tabs: { res: ServerResponse; phone: boolean }[] = []
  private waiting = new Map<string, { res: ServerResponse; ok: (v: any) => void; no: (e: Error) => void }>()
  private n = 0
  /** The file the newest tab shows, which is what "this file" means to an agent. */
  showing = ''
  private address: string
  constructor(address: string) { this.address = address }

  join(res: ServerResponse, phone: boolean) {
    const t = { res, phone }; this.tabs.push(t)
    res.on('close', () => { this.tabs = this.tabs.filter(x => x !== t); for (const [id, w] of this.waiting) if (w.res === res) { this.waiting.delete(id); w.no(new Error('The browser tab was closed')) } })
  }
  tell(m: object) { for (const t of this.tabs) t.res.write(`data: ${JSON.stringify(m)}\n\n`) }
  say(text: string) { this.tell({ type: 'say', text }) }
  /** The newest tab does it, on a computer if there is one. */
  ask<T = any>(kind: string, m: object, seconds: number): Promise<T> {
    const t = this.tabs.findLast(x => !x.phone) ?? this.tabs.at(-1); if (!t) return Promise.reject(new Error(`Ask the person to open ${this.address} in their browser first: the page does the drawing and the asking`))
    const id = `j${++this.n}`
    return new Promise((ok, no) => {
      const timer = setTimeout(() => { this.waiting.delete(id); t.res.write(`data: ${JSON.stringify({ type: 'drop', id })}\n\n`); no(new Error('The browser tab did not answer')) }, seconds * 1000)
      this.waiting.set(id, { res: t.res, ok: v => { clearTimeout(timer); ok(v) }, no: e => { clearTimeout(timer); no(e) } })
      t.res.write(`data: ${JSON.stringify({ type: 'job', id, kind, ...m })}\n\n`)
    })
  }
  answer(b: { id: string; value?: unknown; error?: string }) { const w = this.waiting.get(b.id); if (!w) throw new Error('Nobody is waiting for that any more'); this.waiting.delete(b.id); b.error ? w.no(new Error(b.error)) : w.ok(b.value); return {} }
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
