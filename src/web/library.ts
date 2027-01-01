// The other panels on the left: components, and styles with the tokens and queries they use.

import { instances } from '../core/components.ts'
import { NO_MAX, TOKEN_KINDS, newId, type Query, type Token, type TokenKind } from '../core/edits.ts'
import { fontWords, nearest } from '../core/fonts.ts'
import { fontButton, loadFamilies, weightOptions } from './fonts.ts'
import { CLASSES, ENUMS, isGui, type FontFace, type Value } from '../core/model.ts'
import { matches, matching, tokenValue } from '../core/resolve.ts'
import { screenArea } from '../core/layout.ts'
import { DEVICES } from '../core/devices.ts'
import { INPUTS, inputOf, type Input } from '../core/input.ts'
import { insert, makeComponent, makeStyle, remove } from './actions.ts'
import { drawCode } from './code.ts'
import { icon, iconButton, keys } from './icons.ts'
import { app, ask as server, commit, keep, openComponent, own, refresh, select, single, styleOf, view, watch } from './state.ts'
import { $, ask, button, confirm, el, menu, toast } from './ui.ts'
import { thumb, zoomTo } from './view.ts'

const components = $('componentlist'), styles = $('stylelist'), code = $('codelist')
let panel = 'elements'
export const showing = () => panel
export function show(p: string) { panel = p; for (const b of document.querySelectorAll<HTMLElement>('#panels button')) b.ariaPressed = String(b.dataset.panel === p); $('elements').hidden = p !== 'elements'; components.hidden = p !== 'components'; styles.hidden = p !== 'styles'; code.hidden = p !== 'code'; was = ''; refresh() }
for (const b of document.querySelectorAll<HTMLElement>('#panels button')) b.onclick = () => show(b.dataset.panel!)

const word = (s: string) => s.replace(/(?:^|[^A-Za-z0-9_]+)([A-Za-z0-9_])/g, (_, c: string) => c.toUpperCase()).replace(/^[^A-Za-z]+/, '')
const heading = (title: string, ...b: HTMLElement[]) => el('h3', {}, el('span', { textContent: title }), ...b)
const note = (textContent: string) => el('p', { textContent })

export async function newComponent() {
  const s = single(); if (!s || !isGui(s)) return toast('Select an element on a screen first')
  if (s.component) return toast('This already is an instance of a component')
  if (!own(s.id!) || styleOf(s.id)) return toast('What is in an instance comes from its component')
  if (s.id === app.component) return toast('This already is a component')
  const name = await ask('Create component', s.name ?? s.class, 'Create'); if (name) { makeComponent(name); show('components') }
}
export async function newStyle(from: boolean, cls?: string) {
  const s = single(), name = word(await ask('Name of the style', from && s ? word(s.name ?? s.class) : '', 'Create') ?? ''); if (!name) return
  if (from) return makeStyle(name)
  const id = newId(); commit([{ op: 'add', parent: null, to: 'styles', node: { class: cls!, id, name, props: {} } }], [id]); show('styles')
}

// MARK: dialogs

const number_ = (v: number, name: string) => el('input', { type: 'text', inputMode: 'decimal', value: String(v), ariaLabel: name, placeholder: name })
const labeled = (name: string, ...c: HTMLElement[]) => el('label', { className: 'stack' }, name, c.length === 1 ? c[0]! : el('div', { className: 'pair' }, ...c))
function form(title: string, yes: string, body: HTMLElement[], done: () => void, away?: () => void): Promise<boolean> {
  return new Promise(ok => {
    const d = el('dialog'); let good = false
    d.append(el('form', { onsubmit: e => { e.preventDefault(); try { done(); good = true; d.close() } catch (x) { toast((x as Error).message) } } }, el('h2', { textContent: title }), ...body, el('menu', {}, ...(away ? [button('Delete', '', () => { d.close(); away() })] : []), button('Cancel', '', () => d.close()), el('button', { className: 'primary', textContent: yes }))))
    d.onclose = () => { if (d.contains($('toast'))) $('stage').append($('toast')); d.remove(); ok(good) }; document.body.append(d); d.showModal(); d.querySelector('input')?.select()
  })
}
const START: Record<TokenKind, Value> = { Color3: '#335fff', number: 16, UDim: [0, 12], UDim2: [0, 100, 0, 100], Vector2: [0, 0], Font: { family: 'BuilderSans', weight: 700 }, string: '' }
/** Add a token, or change one. Answers with its name. */
export async function tokenDialog(t: Token | null, kind: TokenKind = t?.kind ?? 'Color3', value: Value = t?.value ?? START[kind]): Promise<string | null> {
  await loadFamilies()
  const name = el('input', { value: t?.name ?? '', placeholder: 'Primary', required: true, autocomplete: 'off' }), kinds = el('select', {}, ...TOKEN_KINDS.map(k => el('option', { value: k, textContent: k }))), slot = el('div'); let read = (): Value => value
  const fill = () => {
    const nums = (names: string[]) => { const v = value as number[], i = names.map((n, j) => number_(v[j] ?? 0, n)); read = () => i.map(x => { const n = Number(x.value); if (!x.value.trim() || !Number.isFinite(n)) throw new Error(`${x.value || 'Nothing'} is not a number`); return n }); return i }
    if (kind === 'Color3') { const c = el('input', { type: 'color', value: value as string }), h = el('input', { value: (value as string).toUpperCase(), maxLength: 7, spellcheck: false }); c.oninput = () => { h.value = c.value.toUpperCase() }; h.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(h.value)) c.value = h.value }; read = () => { const v = h.value.trim().replace(/^#?/, '#').toLowerCase(); if (!/^#[0-9a-f]{6}$/.test(v)) throw new Error('A color is written like #335FFF'); return v }; slot.replaceChildren(labeled('Value', el('div', { className: 'swatch' }, c, h))) }
    else if (kind === 'number') { const [i] = nums(['Value'].map(x => { value = Array.isArray(value) ? value : [value as number]; return x })), all = read; read = () => (all() as number[])[0]!; slot.replaceChildren(labeled('Value', i!)) }
    else if (kind === 'UDim') slot.replaceChildren(labeled('Scale, Offset', ...nums(['Scale', 'Offset']))); else if (kind === 'Vector2') slot.replaceChildren(labeled('X, Y', ...nums(['X', 'Y'])))
    else if (kind === 'UDim2') { const i = nums(['X Scale', 'X Offset', 'Y Scale', 'Y Offset']); slot.replaceChildren(labeled('X Scale, X Offset', i[0]!, i[1]!), labeled('Y Scale, Y Offset', i[2]!, i[3]!)) }
    else if (kind === 'Font') {
      let f = value as FontFace; const w = el('select', { ariaLabel: 'Weight' }), fam = fontButton({ now: () => f.family, pick: x => { f = { family: x.family, weight: nearest(x.weights, f.weight) }; ws() } })
      const ws = () => { fam.fill(); w.replaceChildren(...weightOptions(f.family, f.weight ?? 400)); w.value = String(f.weight ?? 400) }
      w.onchange = () => { f = { ...f, weight: Number(w.value) } }; ws(); read = () => f; slot.replaceChildren(labeled('Family, weight', fam.button, w))
    }
    else { const i = el('input', { value: value as string }); read = () => i.value; slot.replaceChildren(labeled('Value', i)) }
  }
  kinds.value = kind; kinds.disabled = !!t; kinds.onchange = () => { kind = kinds.value as TokenKind; value = START[kind]; fill() }; fill(); let out = ''
  const ok = await form(t ? 'Edit token' : 'New token', t ? 'Save' : 'Create', [labeled('Name', name), labeled('Kind', kinds), slot], () => {
    out = word(name.value.trim()); if (!out) throw new Error('A token needs a name'); if (out !== t?.name && app.doc.tokens?.some(x => x.name === out)) throw new Error(`There already is a token called ${out}`)
    commit([{ op: 'token', name: t?.name ?? out, to: { name: out, kind, value: read() } }])
  }, t ? () => commit([{ op: 'token', name: t.name, to: null }]) : undefined)
  return ok ? out : null
}
const says = (q: Query) => { const p = (v: [number, number] | undefined, s: string, none: number) => (['Width', 'Height'] as const).flatMap((n, i) => v && v[i] !== none ? [`${n} ${s} ${v[i]}`] : []); return [...p(q.MinSize, '≥', 0), ...p(q.MaxSize, '<', NO_MAX), ...(q.PreferredInput ? [q.PreferredInput] : [])].join(', ') || 'Always' }
export async function queryDialog(q: Query | null, start: Partial<Query> = {}) {
  const from = q ?? start, name = el('input', { value: from.name ?? '', placeholder: 'Short', required: true, autocomplete: 'off' }), f = (v: number | undefined, none: number, n: string) => el('input', { type: 'text', inputMode: 'numeric', value: v === undefined || v === none ? '' : String(v), placeholder: 'Any', ariaLabel: n })
  const min = [f(from.MinSize?.[0], 0, 'Width at least'), f(from.MinSize?.[1], 0, 'Height at least')], max = [f(from.MaxSize?.[0], NO_MAX, 'Width below'), f(from.MaxSize?.[1], NO_MAX, 'Height below')]; let out = ''
  const input = el('select', { ariaLabel: 'PreferredInput' }); input.append(new Option('Any', ''), ...Object.keys(ENUMS.PreferredInput!).map(k => new Option(k, k))); input.value = from.PreferredInput ?? ''
  const ok = await form(q ? 'Edit style query' : 'New style query', q ? 'Save' : 'Create', [labeled('Name', name), labeled('MinSize (width, height at least)', ...min), labeled('MaxSize (width, height below)', ...max), labeled('PreferredInput', input), el('p', { textContent: 'Measured on the ScreenGui in pixels, without the safe areas it keeps clear of. A phone held sideways is about 320 to 380 high.' })], () => {
    out = word(name.value.trim()); if (!out) throw new Error('A query needs a name'); if (out !== q?.name && app.doc.queries?.some(x => x.name === out)) throw new Error(`There already is a query called ${out}`)
    const read = (i: HTMLInputElement[], none: number) => { const v = i.map(x => x.value.trim() ? Number(x.value) : none); if (v.some(x => !Number.isFinite(x) || x < 0)) throw new Error('A size is a number of pixels'); return v.every(x => x === none) ? null : v as [number, number] }, MinSize = read(min, 0), MaxSize = read(max, NO_MAX); const PreferredInput = input.value || null; if (!MinSize && !MaxSize && !PreferredInput) throw new Error('Give it a size or a PreferredInput')
    commit([{ op: 'query', name: q?.name ?? out, to: { name: out, MinSize, MaxSize, PreferredInput } }])
  }, q ? () => { if (app.query === q.name) app.query = null; commit([{ op: 'query', name: q.name, to: null }]) } : undefined)
  if (ok) edit(out)
}
/** Edit this query's variant, on a device where it holds. */
export function edit(name: string | null) {
  app.query = name; const q = app.doc.queries?.find(x => x.name === name)
  if (q && !matching(app.doc, view()).includes(q.name)) {
    if (q.PreferredInput && !(INPUTS as readonly string[]).includes(q.PreferredInput)) { app.query = null; toast(`${q.PreferredInput} cannot be shown here`); return refresh() }
    const fits = (q.PreferredInput ? [...DEVICES].sort((a, b) => Number(inputOf(b.kind) === q.PreferredInput) - Number(inputOf(a.kind) === q.PreferredInput)) : DEVICES).flatMap(d => [{ d, up: false, v: { w: d.w, h: d.h, insets: d.land } }, ...(d.port ? [{ d, up: true, v: { w: d.h, h: d.w, insets: d.port } }] : [])]).find(({ v }) => { const a = screenArea('CoreUISafeInsets', v.w, v.h, v.insets); return matches(q, a.w, a.h, q.PreferredInput as Input ?? 'KeyboardAndMouse') })
    if (fits) { const input = q.PreferredInput as Input | undefined; app.device = fits.d; app.input = input && input !== inputOf(fits.d.kind) ? input : null; app.upright = fits.up; keep('device', fits.d.id); keep('upright', fits.up ? '1' : '') } else { app.query = null; toast(`None of the devices here matches @${name}`) }
    zoomTo('fit')
  }
  refresh()
}

// MARK: the lists

let was = '', queued = 0
function draw() {
  const now = JSON.stringify([panel, app.name, app.component, [...app.selected], app.query, panel === 'elements' ? 0 : [app.doc.components, app.doc.styles, app.doc.tokens, app.doc.queries, app.doc.screens]]); if (now === was) return
  was = now; if (panel === 'styles') drawStyles(); if (panel === 'code') drawCode(code)
  // Small pictures of them all are not worth drawing at every step of a drag.
  if (panel === 'components') { clearTimeout(queued); queued = window.setTimeout(drawComponents, components.childElementCount ? 120 : 0) }
}
function drawComponents() {
  const all = app.doc.components ?? [], grid = el('div', { className: 'cards' }, ...all.map(c => {
    const n = instances(app.doc, c.id!).length, more: HTMLElement = iconButton('more_horiz', `More for ${c.name}`, () => menu(more, [
      ['add', 'Insert instance', () => insert(c.id!)], ['edit', 'Edit component', () => openComponent(c.id!)], ['text_fields', 'Rename…', async () => { const v = await ask('Rename component', c.name!, 'Rename'); if (v) commit([{ op: 'set', id: c.id!, name: v }]) }],
      null, ['delete', 'Delete', async () => { if (!n || await confirm(`Delete “${c.name}”?`, `Its ${n === 1 ? 'instance becomes an ordinary element' : `${n} instances become ordinary elements`} that look${n === 1 ? 's' : ''} the same.`, 'Delete component')) { if (app.component === c.id) openComponent(null); commit([{ op: 'delete', id: c.id! }]) } }, true]]))
    const card = el('div', { className: `card${app.component === c.id ? ' on' : ''}`, draggable: true, title: 'Drag onto the canvas, or double-click to edit' }, thumb(app.doc, c.id!, 101, 72), el('span', { textContent: c.name! }), el('small', { textContent: String(n) }), more)
    card.ondragstart = e => { e.dataTransfer!.setData('application/x-rbxui-component', c.id!); e.dataTransfer!.effectAllowed = 'copy' }; card.ondblclick = e => { if (!(e.target as Element).closest('button')) openComponent(c.id!) }
    return card
  }))
  components.replaceChildren(heading('Components', iconButton('add', keys('Create component from the selected element ⌥⌘K'), () => void newComponent())), ...(all.length ? [grid] : [note('A component is an element you use more than once: change it here and every instance follows. Select an element and press + to create one.')]))
}
function drawStyles() {
  const d = app.doc, plus: HTMLElement = iconButton('add', 'New style', () => { const s = single(); menu(plus, [...(s && isGui(s) && own(s.id!) && !s.component && !styleOf(s.id) ? [['palette', `From “${s.name ?? s.class}”…`, () => void newStyle(true)] as [string, string, () => void], null] : []), ...Object.keys(CLASSES).filter(c => 'Size' in CLASSES[c]! && c !== 'CanvasGroup').map(c => ['add', c, () => void newStyle(false, c)] as [string, string, () => void])]) })
  const row = (kids: (HTMLElement | string)[], run: () => void, on = false) => { const r = el('button', { type: 'button', className: `entry${on ? ' on' : ''}`, onclick: run }, ...kids); return r }
  const list = (d.styles ?? []).map(s => { const r = row([el('i', { className: 'sample', style: `background:${(tokenValue(d, s.props?.BackgroundColor3 ?? 'transparent') as string)};color:${tokenValue(d, s.props?.TextColor3 ?? '#ffffff') as string}` as any, textContent: 'TextSize' in CLASSES[s.class]! ? 'Aa' : '' }), el('span', { textContent: s.name! }), el('small', { textContent: s.class })], () => select([s.id!]), app.selected.has(s.id!)); r.oncontextmenu = e => { e.preventDefault(); select([s.id!]); styleMenu(r) }; r.ondblclick = () => void renameStyle(); return r })
  const value = (t: Token) => t.kind === 'Color3' ? (t.value as string).toUpperCase() : t.kind === 'Font' ? fontWords(t.value as FontFace) : Array.isArray(t.value) ? t.value.join(', ') : String(t.value)
  styles.replaceChildren(heading('Styles', plus), ...(list.length ? list : [note('A style is a set of properties for one class, with its own Hover and Press. Elements that have it follow it.')]),
    heading('Tokens', iconButton('add', 'New token', () => void tokenDialog(null))), ...((d.tokens ?? []).length ? d.tokens!.map(t => row([t.kind === 'Color3' ? el('i', { className: 'sample', style: `background:${t.value}` as any }) : icon('tag'), el('span', { textContent: t.name }), el('small', { textContent: value(t) })], () => void tokenDialog(t))) : [note('A token is a named value, such as a color, to use in many places.')]),
    heading('Style queries', iconButton('add', 'New style query', () => void queryDialog(null, d.queries?.some(q => q.name === 'Short') ? {} : SHORT))), ...((d.queries ?? []).length ? d.queries!.map(q => { const r = row([icon('device'), el('span', { textContent: `@${q.name}` }), el('small', { textContent: says(q) })], () => void queryDialog(q), app.query === q.name); return r }) : [note('A style query lets elements differ on some screens, such as phones held sideways.')]))
}
export const SHORT: Partial<Query> = { name: 'Short', MaxSize: [NO_MAX, 500] }
const renameStyle = async () => { const s = styleOf([...app.selected][0]); if (!s) return; const v = word(await ask('Rename style', s.name!, 'Rename') ?? ''); if (v) commit([{ op: 'set', id: s.id!, name: v }]) }
export function styleMenu(under: HTMLElement) { menu(under, [['edit', 'Rename…', () => void renameStyle()], null, ['delete', 'Delete style', remove, true]]) }

// MARK: which variant the canvas shows, and changes are for

const bar = $('variant'), query = $<HTMLSelectElement>('query'), state = $<HTMLSelectElement>('state'), about = $('variantabout')
query.onchange = () => { const v = query.value; if (v === '+') { query.value = app.query ?? ''; void queryDialog(null, app.doc.queries?.some(q => q.name === 'Short') ? {} : SHORT) } else edit(v || null) }
state.onchange = () => { app.state = (state.value || null) as typeof app.state; refresh() }
$('back').onclick = () => openComponent(null)
let options = ''
watch(() => {
  // On another device than the query is for, it cannot be seen.
  if (app.query && !matching(app.doc, view()).includes(app.query)) app.query = null
  const names = (app.doc.queries ?? []).map(q => q.name), next = names.join()
  if (next !== options || !query.options.length) { options = next; query.replaceChildren(new Option('All screens', ''), ...names.map(n => new Option(`@${n}`, n)), new Option('New style query…', '+')) }
  query.value = app.query ?? ''; state.value = app.state ?? ''
  const c = app.component && app.doc.components?.find(x => x.id === app.component); $('back').hidden = !c; $('scope').textContent = c ? c.name! : ''; $('scope').hidden = !c
  const on = !!(app.query || app.state); bar.classList.toggle('on', on); about.textContent = on ? `Editing ${app.query ? `@${app.query}` : ''}${app.state ? `:${app.state}` : ''}` : matching(app.doc, view()).map(q => `@${q}`).join(' '); about.title = on ? 'Changes to properties are for this variant only' : 'Style queries that hold on this device'; about.hidden = !about.textContent
  draw()
})
