// What was changed by hand in a view since it was written, as changes to the file. The tree of it goes the way that Studio's
// does; the samples of its lists, and what is only code, are looked at here.

import { expand } from './components.ts'
import { apply, type Doc, type Edit } from './edits.ts'
import { viewOf } from './code.ts'
import { get, type Node, type Value } from './model.ts'
import { each, readView, type Around } from './read.ts'
import type { Piece } from './sheet.ts'
import { changes, valued, type Base, type Found, type Sent } from './studio.ts'
import { layout, pageOf } from './views.ts'

/** A screen's view as it was written: what each element in it is, and what is around them. */
export interface Wrote extends Base { around: Around }

export function wrote(doc: Doc, root: string, code: string): Wrote {
  const { tree, around } = readView(code), { piece, sheet, same } = layout(doc, root), b = tree as Base
  const go = (b: Base, p: Piece) => { if (b.c !== p.class) throw new Error(`${p.name} is not where it should be`); b.id = p.id!; const all = same.get(p.id!); if (all) b.ids = all; const kids = b.k!.filter(c => !c.a && !c.q); if (kids.length !== p.children.length) throw new Error(`${p.name} does not have what it should`); kids.forEach((c, i) => go(c, p.children[i]!)) }; go(b, piece)
  b.k!.find(c => c.a)?.k!.forEach((r, i) => { const { ids, cls, when } = sheet!.children[i]!.rule!; r.ids = ids.flatMap(id => same.get(id) ?? [id]); r.cls = cls; if (when) r.when = when })
  return { ...b, around }
}

const inside = (n: Node): Node[] => [n, ...(n.children ?? []).flatMap(inside)], equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export function viewChanges(cur: Doc, sent: Sent, screen: string, code: string, asset?: (id: string) => string | undefined): Found[] {
  const base = sent.base[screen] as Wrote | undefined; if (!base) return []
  let now: ReturnType<typeof readView>; try { now = readView(code) } catch (e) { return [{ key: JSON.stringify([screen, 'unread']), screen, who: base.around.name, what: 'File', no: `It cannot be read: ${(e as Error).message}.`, edits: [], order: 1, take: [] }] }
  const out = changes(cur, sent, screen, now.tree, asset, { loose: now.around.loose }), was = base.around, is = now.around, only = (who: string, what: string, no: string) => { out.push({ key: JSON.stringify([screen, who, what, no]), screen, who, what, no, edits: [], order: 4, take: [] }) }
  const made = new Set([...each(now.tree)].map(d => d.l)), view = viewOf(sent.doc, screen), top = cur.screens.find(s => s.id === screen), all = new Map(top ? inside(expand(cur, top)).map(n => [n.id!, n]) : [])

  // MARK: samples
  for (const g of view.given) {
    const a = was.samples[g.name], b = is.samples[g.name]; if (g.kind !== 'list' || !a || !b || !made.has(g.name) || equal(a, b)) continue
    const keys = (x: Record<string, unknown>[]) => x.map(r => r.key), where = `SAMPLES › ${g.name}`, left = keys(a).filter(k => !keys(b).includes(k)), more = keys(b).filter(k => !keys(a).includes(k))
    const change = (c: Omit<Found, 'key' | 'screen' | 'order' | 'take'> & { take: () => void }) => { if (!c.no) try { apply(cur, c.edits) } catch (e) { c.no = (e as Error).message } out.push({ ...c, key: JSON.stringify([screen, g.name, c.who, c.what, c.to ?? null]), screen, order: 2, take: [c.take] }) }
    b.forEach((row, at) => {
      const had = a.find(r => r.key === row.key) ?? (a.length === b.length && left.includes(a[at]!.key) ? a[at] : undefined), i = had ? a.indexOf(had) : -1, who = `${where} › ${String(row.key)}`
      if (!had) return only(who, 'Added', 'An item cannot be brought in from its sample. Copy one in the design, and give it these values.')
      if (had.key !== row.key) { const id = g.items![i]!, n = all.get(id), page = n && pageOf(n, all), tail = page?.name?.startsWith(String(had.key)) ? page.name.slice(String(had.key).length) : undefined; change({ who: `${where} › ${String(had.key)}`, what: 'key', from: had.key as Value, to: row.key as Value, ...(typeof row.key !== 'string' ? { no: 'A key is a text.' } : {}), edits: [{ op: 'set', id, name: String(row.key) }, ...(page && tail !== undefined ? [{ op: 'set', id: page.id!, name: `${String(row.key)}${tail}` } as Edit] : [])], take: () => { had.key = row.key } }) }
      for (const k of new Set([...Object.keys(had), ...Object.keys(row)])) {
        if (k === 'key' || equal(had[k], row[k])) continue; const f = g.fields!.find(f => f.name === k)
        if (!f || f.value || row[k] === undefined) { only(who, k, !f ? 'The items do not have this.' : f.value ? 'This is where a slider or a switch starts. Change that in the design.' : 'Code gives this now, or it is gone.'); continue }
        const read = (v: unknown) => valued(v, f.part === undefined ? f.kind as never : 'float', asset), to = read(row[k])!
        change({ who, what: k, from: read(had[k])!, to, edits: f.places.map(p => { const id = p.ids[i]!, n = all.get(id), v = f.part === undefined ? to : (n ? [...get<number[]>(n, p.k)] : [0, 0, 0, 0]).map((x, j) => j === f.part ? to as number : x); return { op: 'set', id, props: { [p.k]: v } } }), take: () => { had[k] = row[k] } })
      }
    })
    if (a.length !== b.length || !more.length) for (const key of left) { const i = keys(a).indexOf(key), id = g.items![i]!, n = all.get(id), page = n && pageOf(n, all); if (n) change({ who: `${where} › ${String(key)}`, what: 'Deleted', edits: [{ op: 'delete', id }, ...(page ? [{ op: 'delete', id: page.id! } as Edit] : [])], take: () => { const at = a.findIndex(r => r.key === key); a.splice(at, 1) } }) }
    const both = (x: Record<string, unknown>[], y: Record<string, unknown>[]) => keys(x).filter(k => keys(y).includes(k)); if (!equal(both(a, b), both(b, a))) only(where, 'Order', 'Put the items in this order in the design.')
  }

  // MARK: only code
  const types = /^(Props|[A-Z]\w*)$/, said = (k: string) => !k ? 'The rest of the file' : k === 'SPEC' ? 'SPEC' : k
  for (const k of new Set([...Object.keys(was.parts), ...Object.keys(is.parts)])) {
    if (was.parts[k] === is.parts[k]) continue
    only(said(k), 'Code', is.parts[k] === undefined ? 'This is gone.' : k === 'SPEC' ? 'What the elements do is set in the editor, under Interactions.' : was.parts[k] !== undefined || !k ? 'The code here was changed.' : / |^STYLES$|^SAMPLES/.test(k) ? 'Code works out something in it now.' : types.test(k) && k !== base.around.name ? 'This was added.' : `The function ${k} was added.`)
  }
  const more = is.notes.filter(n => !was.notes.includes(n)); if (more.length) only('Comments', more.length > 1 ? `${more.length} added` : 'Added', `The next send does not have ${more.length > 1 ? 'them' : 'it'}: ${more[0]!.replace(/\s+/g, ' ').slice(0, 80)}`)
  return out.sort((a, b) => a.order - b.order)
}
