// The panel on the left: every element, in the tree it has in Roblox.

import { refused, reorder, shown, type Edit } from '../core/edits.ts'
import { isGui, type Node } from '../core/model.ts'
import { above, app, commit, node, opens, parent, screens, seen, select, single, tops, watch } from './state.ts'
import { elementMenu } from './main.ts'
import { icon, iconButton } from './icons.ts'
import { $, el, toast } from './ui.ts'

const list = $('layerlist'), find = $<HTMLInputElement>('find'), shut = new Set<string>(), /** Instances start closed. */ open = new Set<string>()
export const ICON: Record<string, string> = { ScreenGui: 'screen', Frame: 'crop_square', CanvasGroup: 'dashboard', ScrollingFrame: 'scroll', TextLabel: 'text_fields', TextButton: 'button', TextBox: 'input', ImageLabel: 'image', ImageButton: 'image' }
const flag = (n: Node) => n.class === 'ScreenGui' ? 'Enabled' : 'Visible'
const closed = (n: Node) => n.component ? !open.has(n.id!) : shut.has(n.id!)
let was = '', anchor: string | null = null, naming: string | null = null

function rows() {
  const q = find.value.trim().toLowerCase(), out: { n: Node; depth: number; kids: boolean }[] = []
  const walk = (n: Node, depth: number) => {
    const kids = shown(n), at = out.length
    out.push({ n, depth, kids: kids.length > 0 })
    if (q || !(n.component ? !open.has(n.id!) : shut.has(n.id!))) for (const c of kids) walk(c, depth + 1)
    // Searching keeps what matches, and what it is in.
    if (q && out.length === at + 1 && !(n.name ?? n.class).toLowerCase().includes(q)) out.pop()
  }
  // A component is by itself, without the screen it is shown on.
  ;(app.component ? screens()[0]!.children! : screens()).forEach(s => walk(s, 0)); return out
}
function show() {
  if (naming) return
  const all = rows(), peek = new Set([...app.peek].flatMap(id => [id, ...above(id).map(p => p.id!)])), away = (n: Node) => above(n.id!).some(p => p.props?.[flag(p)] === false)
  const next = JSON.stringify([app.name, find.value, all.map(r => [r.n.id, r.n.name, r.depth, r.kids, closed(r.n), app.selected.has(r.n.id!), r.n.locked, r.n.component, r.n.props?.[flag(r.n)], away(r.n), peek.has(r.n.id!)])])
  if (next === was) return
  const moved = [...app.selected].join() !== picked; was = next; picked = [...app.selected].join()
  list.replaceChildren(...all.map(({ n, depth, kids }) => {
    const off = n.props?.[flag(n)] === false, row = el('div', { className: `layer${app.selected.has(n.id!) ? ' on' : ''}${off ? ' off' : away(n) ? ' away' : ''}` }), name = el('div', { className: 'name' })
    row.dataset.id = n.id!; name.style.setProperty('--depth', String(depth))
    if (kids) { const f = el('button', { className: `fold${closed(n) ? '' : ' open'}`, ariaLabel: closed(n) ? 'Open' : 'Close' }, icon('keyboard_arrow_right')); f.onclick = e => { e.stopPropagation(); const s = n.component ? open : shut; if (!s.delete(n.id!)) s.add(n.id!); show() }; name.append(f) }
    if (n.component) row.classList.add('instance')
    name.append(icon(n.component ? 'category' : ICON[n.class]!), el('span', { textContent: n.name ?? n.class }))
    const lock = iconButton(n.locked ? 'lock' : 'lock_open', n.locked ? 'Unlock' : 'Lock', () => commit([{ op: 'set', id: n.id!, locked: !n.locked }])), eye = iconButton(off ? 'visibility_off' : 'visibility', off ? peek.has(n.id!) ? 'Starts hidden. Shown here while you work on it. Click to show it from the start' : 'Show' : 'Hide', () => commit([{ op: 'set', id: n.id!, props: { [flag(n)]: off } }]))
    lock.className = `toggle${n.locked ? ' set' : ''}`; eye.className = `toggle${off ? ' set' : ''}${off && peek.has(n.id!) ? ' peek' : ''}`
    row.append(name, ...(n.id!.includes('/') ? [] : [lock]), eye); return row
  }))
  if (!all.length) list.append(el('p', { textContent: find.value ? 'Nothing has that name.' : 'This file has no screens.' }))
  if (moved) list.querySelector('.on')?.scrollIntoView({ block: 'nearest' })
}
let picked = ''
/** Open whatever hides a new selection. */
function reveal() { for (const id of app.selected) for (const p of above(id)) if (p.component) open.add(p.id!); else shut.delete(p.id!) }

export function rename(id: string) {
  const row = list.querySelector<HTMLElement>(`[data-id="${id}"]`), span = row?.querySelector('span'); if (!span) return
  const n = node(id)!, i = el('input', { value: n.name ?? n.class, ariaLabel: 'Name', maxLength: 100 }); naming = id; span.replaceWith(i); i.focus(); i.select()
  const done = (save: boolean) => { if (!naming) return; naming = null; was = ''; const v = i.value.trim(); if (save && v && v !== n.name) commit([{ op: 'set', id, name: v }]); show() }
  i.onblur = () => done(true); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false) }; i.onpointerdown = e => e.stopPropagation()
}

const rowOf = (e: Event) => (e.target as Element).closest<HTMLElement>('.layer')
list.addEventListener('dblclick', e => { const r = rowOf(e); if (r && !(e.target as Element).closest('button, input')) rename(r.dataset.id!) })
list.addEventListener('contextmenu', e => { const r = rowOf(e); if (!r) return; e.preventDefault(); if (!app.selected.has(r.dataset.id!)) select([r.dataset.id!]); elementMenu(r) })
list.addEventListener('pointerdown', e => {
  const r = rowOf(e); if (e.button || (e.target as Element).closest('button, input')) return
  if (!r) return select([])
  const id = r.dataset.id!, had = app.selected.has(id)
  if (e.shiftKey && anchor && node(anchor)) { const ids = rows().map(x => x.n.id!), a = ids.indexOf(anchor), b = ids.indexOf(id); if (a >= 0) return select(ids.slice(Math.min(a, b), Math.max(a, b) + 1)) }
  if (e.metaKey || e.ctrlKey) { const s = new Set(app.selected); if (!s.delete(id)) s.add(id); anchor = id; return select(s) }
  anchor = id; if (!had) select([id])
  drag(e, id, had)
})

function drag(e: PointerEvent, id: string, had: boolean) {
  const y = e.clientY, line = el('div', { id: 'dropline' }); let on = false, edits: Edit[] | null = null, why = ''
  const move = (v: PointerEvent) => {
    if (!on && Math.abs(v.clientY - y) < 5) return
    // On a touch screen this is how the list scrolls.
    if (v.pointerType === 'touch') return
    if (!on) { on = true; list.setPointerCapture(e.pointerId); list.append(line) }
    const all = [...list.querySelectorAll<HTMLElement>('.layer')], over = all.find(r => { const b = r.getBoundingClientRect(); return v.clientY >= b.top && v.clientY < b.bottom }) ?? (v.clientY > y ? all.at(-1)! : all[0]!)
    const b = over.getBoundingClientRect(), f = (v.clientY - b.top) / b.height, n = node(over.dataset.id)!, ids = tops(app.selected), inside = (opens(n) || n.class === 'ScreenGui') && (n.class === 'ScreenGui' ? node(id)!.class !== 'ScreenGui' : f > 0.28 && f < 0.72)
    let into: Node | null, before: string | null
    if (inside) { into = n; before = null } else {
      into = parent(n.id!); const sib = into ? shown(into) : screens(), i = sib.indexOf(n) + (f > 0.5 ? 1 : 0)
      // The one after it that is not itself being moved.
      before = sib.slice(i).find(c => !ids.includes(c.id!))?.id ?? null
    }
    why = ids.map(x => ids.includes(into?.id ?? '') || (into && above(into.id!).some(p => p.id === x)) ? 'An element cannot go inside itself' : x.includes('/') || into && !opens(into) ? 'What is in an instance comes from its component' : refused(node(x)!, into)).find(Boolean) ?? ''
    edits = why ? null : reorder(seen(), ids, into, before)
    const l = list.getBoundingClientRect(); line.className = inside ? 'inside' : ''; line.hidden = !!why
    line.style.setProperty('--depth', over.querySelector<HTMLElement>('.name')!.style.getPropertyValue('--depth'))
    line.style.top = `${(inside ? b.top : f > 0.5 ? b.bottom - 1 : b.top - 1) - l.top + list.scrollTop}px`
    if (v.clientY < l.top + 24) list.scrollTop -= 8; else if (v.clientY > l.bottom - 24) list.scrollTop += 8
  }
  const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('keydown', key, true); line.remove() }
  const up = () => { stop(); if (!on) { if (had) select([id]) } else if (edits) { const ids = [...app.selected]; commit(edits, ids) } else if (why) toast(why) }
  const key = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); stop() } }
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('keydown', key, true)
}
find.oninput = show
watch(() => { if ([...app.selected].join() !== picked) reveal(); show() })
export const oneIsGui = () => { const s = single(); return !!s && isGui(s) }
