// What an element most likely is for, by where it is and what things are called: a first choice that can be changed.

import { shows, all } from './live.ts'
import { isContainer, isGui, isText, type Interaction, type Node } from './model.ts'

const under = (n: Node): Node[] => (n.children ?? []).flatMap(c => [c, ...under(c)])
const up = (roots: Node[], id: string): Node[] => { const by = new Map([...all(roots)].map(x => [x.n.id!, x])), out: Node[] = []; for (let p = by.get(id)?.parent; p; p = by.get(p.id!)?.parent) out.push(p); return out }
/** What this could open, close or show, with how deep it is. A tab shows a page beside others, never a whole ScreenGui. */
export function targets(roots: Node[], id: string, does: Interaction['does']): { n: Node; depth: number; root: Node }[] {
  const over = new Set(up(roots, id).map(n => n.id)), out: { n: Node; depth: number; root: Node }[] = []
  const walk = (n: Node, depth: number, root: Node) => {
    if (n.id === id || n.id!.startsWith('~') && depth) return
    if (!n.id!.startsWith('~') && (n.class === 'ScreenGui' ? does !== 'Tab' : isGui(n) && (isContainer(n) || !!n.children?.some(isGui))) && !(does === 'Tab' && over.has(n.id))) out.push({ n, depth, root })
    n.children?.forEach(c => walk(c, depth + 1, root))
  }
  roots.forEach(r => walk(r, 0, r)); return out
}
const words = (n: Node) => (n.name ?? n.class).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !['button', 'btn', 'tab', 'page', 'open', 'close', 'panel', 'window', 'popup', 'screen', 'frame'].includes(w))
export function target(roots: Node[], id: string, does: Interaction['does']): string | undefined {
  const can = targets(roots, id, does), me = [...all(roots)].find(x => x.n.id === id)!.n, over = up(roots, id), used = new Set([...all(roots)].filter(x => x.n.interaction?.does !== 'Close').map(x => x.n.interaction?.target))
  if (does === 'Close') return (over.find(n => used.has(n.id) || n.motion || /window|popup|panel|modal|dialog/i.test(n.name ?? '')) ?? over.find(n => n.class === 'ScreenGui' && !n.id!.startsWith('~')) ?? over.filter(n => !n.id!.startsWith('~')).at(-1))?.id
  const mine = words(me), alike = can.filter(c => words(c.n).some(w => mine.some(m => m === w || m === `${w}s` || w === `${m}s`)) && !over.includes(c.n)), away = can.filter(c => !over.includes(c.n))
  if (does === 'Tab') { const row = over[0]?.children?.filter(c => c.interaction?.does === 'Tab' && c.id !== id) ?? [], taken = new Set(row.map(c => c.interaction!.target)); return (alike.find(c => !taken.has(c.n.id)) ?? away.find(c => /page/i.test(c.n.name ?? '') && !taken.has(c.n.id)))?.n.id }
  return (alike[0] ?? away.find(c => !shows(c.n)) ?? away.find(c => /window|popup|panel|modal|dialog/i.test(c.n.name ?? '')))?.n.id
}
/** The parts of a slider, from its track. */
export function parts(roots: Node[], id: string): Pick<Interaction, 'fill' | 'handle' | 'label'> {
  const x = [...all(roots)].find(x => x.n.id === id)!, inside = under(x.n).filter(isGui), near = x.parent ? under(x.parent).filter(isGui) : inside, f = (l: Node[], r: RegExp) => l.find(n => n.id !== id && r.test(n.name ?? ''))?.id
  const fill = f(inside, /fill|progress|bar/i), handle = f(inside, /knob|handle|thumb|grip/i), label = near.filter(isText).find(n => /value|percent|amount|number/i.test(n.name ?? ''))?.id
  return { ...(fill ? { fill } : {}), ...(handle ? { handle } : {}), ...(label ? { label } : {}) }
}
