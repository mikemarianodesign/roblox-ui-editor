// What the game's own code controls: naming it where it is, the Code tab that lists it all, and how code uses it.

import { isWay, WAYS, type Way } from '../core/views.ts'
import { brief, clash, eventName, givenAt, listAt, lists, misnamed, nameEvent, nameProp, propName, repeat, tells, toldAt, typeOf, usage, viewOf, type Given, type Told, type View } from '../core/code.ts'
import { flowOf, apply, type CodeEdit } from '../core/edits.ts'
import { get, isGui, isImage, type Node } from '../core/model.ts'
import { iconButton } from './icons.ts'
import { app, commit, layer, select, styleOf, whole } from './state.ts'
import { $, attempt, button, el, toast } from './ui.ts'

const mark = (s = '{}') => el('i', { className: 'mk', textContent: s, ariaHidden: 'true' })
/** Whether what this is can have a name: not a style, nor what comes from one. */
export const nameable = (id: string) => !styleOf(id) && !id.includes('~')

/** A small window beside something, with a name to fill in. */
function naming(under: HTMLElement, o: { title: string; name: string; about: string; save: (name: string) => void; clear?: [string, () => void] | undefined }) {
  document.querySelector('.pop')?.remove()
  const input = el('input', { value: o.name, ariaLabel: 'Name', autocomplete: 'off', spellcheck: false, maxLength: 50 }), wrong = el('small', { className: 'bad', hidden: true }), close = () => { p.remove(); removeEventListener('pointerdown', away, true) }
  const run = (f: () => void) => { try { f(); close() } catch (e) { wrong.textContent = (e as Error).message; wrong.hidden = false; input.select() } }
  const p = el('form', { className: 'pop', onsubmit: e => { e.preventDefault(); const v = input.value.trim(); run(() => o.save(v)) } }, el('h4', {}, mark(), o.title), el('label', { className: 'field' }, el('span', { textContent: 'Name' }), input), wrong, el('p', { textContent: o.about }),
    el('div', { className: 'row' }, ...(o.clear ? [button(o.clear[0], '', () => run(o.clear![1]))] : []), el('button', { className: 'primary', textContent: 'Done' })))
  const away = (e: Event) => { if (!p.contains(e.target as globalThis.Node)) close() }
  p.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { close(); under.focus() } }
  document.body.append(p); const r = under.getBoundingClientRect(), s = p.getBoundingClientRect(), left = r.left - s.width - 10
  p.style.left = `${left >= 8 ? left : Math.min(r.right + 10, innerWidth - s.width - 8)}px`; p.style.top = `${Math.max(8, Math.min(r.top - 12, innerHeight - s.height - 8))}px`
  addEventListener('pointerdown', away, true); input.focus(); input.select()
}

/** Ask what a property is called in code. */
export function askProp(under: HTMLElement, id: string, k: string) {
  const at = givenAt(app.doc, id, k), g = at?.given, list = at?.list ?? listAt(app.doc, id)?.list, n = whole(id), v = n && get(n, k), now = g ? brief(g, list?.open) : typeof v === 'string' && !isImage(n!) ? v : ''
  naming(under, {
    title: list ? `${k} of each item` : `Set ${k} from code`, name: g?.name ?? propName(app.doc, id, k),
    about: list ? `Each item in ${list.name} gives its own. What is here stays as the sample.` : `The game gives this.${now && now.length < 30 ? ` “${now}” stays as the sample, and shows` : ' What is here stays as the sample, and shows'} when the game gives none.`,
    save: name => { if (name !== g?.name || !g.marked && !g.found) commit(nameProp(app.doc, id, k, name)) },
    clear: g?.marked ? [g.found ? 'Use the first name' : 'Remove', () => commit(nameProp(app.doc, id, k, null))] : undefined,
  })
}
const askEvent = (under: HTMLElement, t: Told) => naming(under, { title: 'Event', name: t.name, about: gives(t), save: name => { if (name !== t.name) commit(nameEvent(app.doc, t.ids[0]!, name)) }, clear: ['Remove', () => commit(nameEvent(app.doc, t.ids[0]!, null))] })
/** The names that belong to the list itself: its own, and those for which item is selected. */
function askList(under: HTMLElement, id: string, part: 'name' | 'selected' | 'onSelect') {
  const list = whole(id)?.code?.list; if (!list) return; const was = part === 'name' ? list.name : list[part] ?? part
  naming(under, {
    title: part === 'name' ? 'List' : part === 'selected' ? 'Which item is open' : 'Event', name: was,
    about: part === 'name' ? 'Code gives a table with an entry for each item.' : part === 'selected' ? 'The key of an item. If the game gives none, tapping an item opens it by itself.' : 'Code is told the key of the item that was tapped.',
    save: name => { if (name === was) return; listCode(id, { ...list, [part]: name }, part) },
  })
}
function listCode(id: string, list: NonNullable<CodeEdit['list']>, part: 'name' | 'selected' | 'onSelect') {
  const name = list[part]!, bad = misnamed(name); if (bad) throw new Error(bad)
  const v = viewOf(app.doc, rootNow(id)), was = whole(id)?.code?.list, old = part === 'name' ? was?.name : was?.[part] ?? part, hit = [...v.given, ...v.told].some(x => x.name === name && x.name !== old); if (hit) throw new Error(`${name} is already in use on this screen`)
  commit([{ op: 'set', id, code: { list } }])
}
const rootNow = (id: string) => { for (const r of roots()) { const walk = (n: Node): boolean => n.id === id.split('/')[0] || !!n.children?.some(walk); if (walk(r)) return r.id! } return '' }
const roots = (): Node[] => app.component ? app.doc.components!.filter(c => c.id === app.component) : app.doc.screens
const gives = (t: Told) => t.gives.includes('key') ? `Code gets the key of the item it is in${t.gives.length > 1 ? `, and its ${t.gives[1]}` : ''}.` : t.gives.length ? `Code gets its ${t.gives[0]}.` : 'Code is told each time it is used.'

// MARK: in the Properties panel

/** What the section has to be built from, so that the panel knows when it is another one. */
export const codeShape = (n: Node) => { const id = n.id!; if (!nameable(id)) return 0; const l = whole(id)?.code, v = l?.list && viewOf(app.doc, rootNow(id)); return [l, toldAt(app.doc, id)?.name, listAt(app.doc, id)?.list.name, v && [v.given, v.trouble], (n.children ?? []).filter(isGui).length, !!flowOf(n)] }
const row = (m: string, name: string, sample: string, run: (e: HTMLElement) => void, o: { in?: boolean; title?: string; rename?: (e: HTMLElement) => void } = {}) => {
  const b: HTMLButtonElement = el('button', { type: 'button', className: 'r', title: o.title ?? '', onclick: () => run(b) }, mark(m), el('b', { textContent: name }), el('em', { textContent: sample })); if (!o.rename && !o.in) return b
  const pen: HTMLElement[] = o.rename ? [iconButton('edit', `Rename ${name}`, () => o.rename!(out))] : [], out = el('div', { className: `line${o.in ? ' in' : ''}` }, b, ...pen); return out
}
const lamp = (name: string, on: boolean, set: (on: boolean) => void) => { const c = el('input', { type: 'checkbox', checked: on, role: 'switch' }); c.onchange = () => set(c.checked); return el('label', { className: 'switch' }, el('span', { textContent: name }), c) }
const about = (textContent: string) => el('p', { className: 'about', textContent })
const entry = (name: string, value: string, open: (e: HTMLElement) => void) => { const b: HTMLButtonElement = el('button', { type: 'button', className: 'cname', textContent: value, onclick: () => open(b) }); return el('div', { className: 'field' }, el('span', { textContent: name }), b) }
/** The section for one element: whether it repeats, and whether code is told of its use. Nothing, if neither could be. */
export function codeOf(n: Node): HTMLElement[] | null {
  const id = n.id!; if (!nameable(id)) return null
  const l = whole(id)?.code, mine = layer(id)?.code, out: HTMLElement[] = [], kids = (n.children ?? []).filter(isGui), from = () => toast('This comes from its component: change it there')
  if (l?.list || lists(n) && !listAt(app.doc, id) && kids.every(k => k.class === kids[0]!.class) && (kids.length > 1 || kids.length && flowOf(n))) {
    out.push(lamp('Repeat from code', !!l?.list, on => attempt(() => { if (!on) { if (!mine?.list) { from(); return refreshSoon() } return commit([{ op: 'set', id, code: { list: null } }]) }
      const e = repeat(app.doc, id), v = viewOf(apply(app.doc, e), rootNow(id)), bad = v.trouble.find(t => t.startsWith(`${(e[0] as { code: CodeEdit }).code.list!.name}: `)); commit(e); if (bad) toast(bad) })))
    const v = l?.list && viewOf(app.doc, rootNow(id)), g = v && v.given.find(x => x.kind === 'list' && x.name === l!.list!.name && x.items?.[0] === kids.find(k => x.items!.includes(k.id!))?.id)
    if (g && v) {
      const mineTrouble = v.trouble.filter(t => t.startsWith(`${g.name}: `)), sel = v.told.find(t => t.list === id), open = g.open ?? 0, key = g.fields?.[0]?.samples[open]
      out.push(entry('List name', g.name, e => askList(e, id, 'name')), ...mineTrouble.map(t => el('p', { className: 'about bad', textContent: `${t.slice(g.name.length + 2)}.` })))
      out.push(about(`Made from the ${g.items!.length} ${g.items!.length === 1 ? 'item' : 'items'} here${sel ? ` and the ${g.items!.length} pages that they open` : ''}. They stay as samples.${g.items!.length === 1 ? ' Add another one that differs, and what differs is found.' : ''}`))
      out.push(el('div', { className: 'rows' }, el('div', { className: 'r bare' }, el('i'), el('small', { textContent: 'Each item has' }), el('em', {}, el('small', { textContent: String(key ?? '') }))), ...(g.fields ?? []).map(f => row('{}', f.name, brief(f, open), e => f.kind === 'key' ? toast('The key is the name of the item, and is how code knows it') : rename(v, f, open)!(e), { title: f.kind === 'key' ? 'The name of the item' : `${typeOf(f)}: ${f.value ? 'its value' : f.places.length > 1 ? `in ${f.places.length} places` : f.places[0]!.k}` }))))
      if (sel) { const s = whole(id)!.code!.list!; out.push(el('small', { textContent: 'Which one is open' }), el('div', { className: 'rows' }, row('{}', s.selected ?? 'selected', String(key ?? ''), e => askList(e, id, 'selected')), row('↗', sel.name, 'key', e => askList(e, id, 'onSelect')))) }
    }
  }
  const t = tells({ ...n, ...(whole(id)?.interaction ? { interaction: whole(id)!.interaction! } : {}) })
  if (t !== null) {
    const e = toldAt(app.doc, id), in_ = listAt(app.doc, id)
    out.push(lamp('Tell code when it is used', !!e, on => attempt(() => commit(nameEvent(app.doc, id, on ? eventName(app.doc, id) : null)))))
    if (e) out.push(entry('Event', e.name, x => askEvent(x, e)), about(gives(e)))
    else if (in_ && viewOf(app.doc, rootNow(id)).told.some(x => x.list && x.ids.includes(id))) out.push(about(`Tapping it selects its item in ${in_.list.name}, which code hears of already.`))
  }
  return out.length ? out : null
}
let refreshSoon = () => {}
export const setRefresh = (f: () => void) => { refreshSoon = f }
/** The name of a property, over the control it is for. */
export function chip(id: string, k: string) {
  const name = el('span'), b: HTMLButtonElement = el('button', { type: 'button', className: 'cchip', onclick: () => askProp(b, id, k) }, mark(), name, el('small', { textContent: 'from code' }))
  return { button: b, fill() { const at = nameable(id) ? givenAt(app.doc, id, k) : undefined; b.hidden = !at; if (at) { name.textContent = at.given.name; b.title = at.list ? `${k} comes from each item of ${at.list.name}. What is here is a sample` : `${k} comes from code. What is here is a sample` } return !!at } }
}

// MARK: the Code tab

const place = (v: View, g: Given) => { const open = v.given.find(x => x.fields?.includes(g))?.open ?? 0, ids = g.places[0]?.ids ?? g.value; return ids && [ids[open] ?? ids[0]!] }
/** What gives it another name. The value of a slider or a switch goes by the name of its event. */
const rename = (v: View, g: Given, open = 0) => { const p = g.places[0], t = g.value && v.told.find(t => t.ids.includes(g.value![0]!)); return p ? (e: HTMLElement) => askProp(e, p.ids[open] ?? p.ids[0]!, p.k) : t ? (e: HTMLElement) => askEvent(e, t) : undefined }
/** What gives the value that this is the change of. */
const source = (v: View, t: Told): Given | undefined => t.sets === undefined ? undefined : (t.gives[0] === 'key' ? v.given.flatMap(g => g.fields ?? []) : v.given).find(g => g.name === t.sets && g.opens)
export function drawCode(home: HTMLElement) {
  const all = roots().map(r => ({ r, v: viewOf(app.doc, r.id!) })).filter(x => x.v.given.length || x.v.told.length || x.v.trouble.length)
  const holder = (v: View, g: Given) => { const r = roots().find(x => x.id === v.id)!, first = g.items?.[0]; let out: string | undefined; const walk = (n: Node) => { if ((n.children ?? []).some(c => c.id === first)) out = n.id!; n.children?.forEach(walk) }; walk(r); return out }
  if (!all.length) return home.replaceChildren(el('h3', {}, el('span', { textContent: 'Code' })), el('p', { textContent: 'Name what the game’s own code controls, for React, Vide, Fusion or Facet.' }), el('p', { textContent: 'A property: point at it in Properties, press the small button at its right and choose Set from code.' }), el('p', { textContent: 'A list: select what holds the items and turn on Repeat from code.' }), el('p', { textContent: 'A button: select it and turn on Tell code when it is used.' }))
  home.replaceChildren(...all.flatMap(({ r, v }) => {
    const go = (ids: string[] | undefined) => () => { if (ids?.length) select(ids) }, rows = v.given.flatMap(g => {
      const of = g.kind === 'list' ? holder(v, g) : !g.places.length && !g.value ? v.told.find(t => t.list)?.list : undefined
      if (g.kind === 'list') return [row('[]', g.name, brief(g), go(of ? [of] : g.items), { rename: e => of && askList(e, of, 'name') }), ...g.fields!.map(f => row('', f.name, brief(f, g.open), go(place(v, f) ?? [g.items![g.open ?? 0]!]), { in: true, ...(rename(v, f) ? { rename: rename(v, f)! } : {}) }))]
      return [row('{}', g.name, brief(g), go(g.value ?? (g.places.length ? g.places.flatMap(p => p.ids) : of ? [of] : [])), { title: g.places.length > 1 ? `In ${g.places.length} places` : typeOf(g), rename: rename(v, g) ?? (e => chosenList(v, g, x => askList(e, x, 'selected'))) })]
    })
    return [el('h3', {}, el('span', { textContent: r.name ?? r.class }), el('small', { textContent: 'from code' })), ...v.trouble.map(t => el('p', { className: 'bad', textContent: `${t}.` })), el('div', { className: 'rows' }, ...rows),
      ...(v.told.length ? [el('h3', {}, el('span', { textContent: 'Tells code' })), el('div', { className: 'rows' }, ...v.told.map(t => row('↗', t.name, t.gives.join(', '), go(t.list ? [t.list] : t.ids.length ? t.ids.slice(0, 1) : source(v, t)?.opens?.slice(0, 1)), { title: t.ids.length || t.list ? '' : `When ${t.sets} changes`, rename: e => t.list ? askList(e, t.list, 'onSelect') : t.ids.length ? askEvent(e, t) : rename(v, source(v, t)!)?.(e) })))] : [])]
  }), el('p', { textContent: 'Click one to find it on the canvas.' }))
}
const chosenList = (v: View, g: Given, f: (id: string) => void) => { const t = v.told.find(t => t.list && (whole(t.list)?.code?.list?.selected ?? 'selected') === g.name); if (t) f(t.list!) }
const last = localStorage.getItem('rbxui.way')
let way: Way = isWay(last) ? last : 'React'
/** What the engineer writes, in the place of the properties while nothing is selected. */
export function using(): HTMLElement[] {
  const all = roots().map(r => viewOf(app.doc, r.id!)).filter(v => v.given.length || v.told.length); if (!all.length) return []
  const pick = el('div', { className: 'segments words' }, ...WAYS.map(w => el('button', { type: 'button', className: 'plain', textContent: w, ariaPressed: String(w === way), onclick: () => { way = w; localStorage.setItem('rbxui.way', w); refreshSoon() } })))
  return [el('h2', {}, el('span', { textContent: 'How code uses it' })), el('section', {}, pick, ...all.flatMap(v => { const lines = usage(v, way), pre = el('pre', {}, ...lines.flatMap((l, i) => [...(i ? ['\n'] : []), ...l.map(([t, w]) => w ? el('span', { className: `c-${w}`, textContent: t }) : t)])); return [pre, el('div', {}, button('Copy', 'content_copy', () => attempt(async () => { await navigator.clipboard.writeText(lines.map(l => l.map(x => x[0]).join('')).join('\n')); toast('Copied') })))] }),
    about('Everything can be left out. Then the samples show.'), about('Sync writes the view itself, into your open place or a Rojo folder.'))]
}
export const usingShape = () => [way, roots().map(r => viewOf(app.doc, r.id!)).map(v => [v.name, v.given, v.told])]
/** What to write on the canvas over what is selected. */
export function canvasTag(id: string): string | null { const n = nameable(id) ? whole(id) : undefined; return n?.code?.list?.name ?? null }
