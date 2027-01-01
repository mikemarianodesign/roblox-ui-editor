// The panel on the right: the properties of what is selected, under the names Roblox gives them.

import { fits, flowOf, newId, TOKEN_KINDS, type Edit } from '../core/edits.ts'
import { detach, inside } from '../core/components.ts'
import { malformed } from '../core/rich.ts'
import { collapse, hint } from '../core/patterns.ts'
import { parts, target, targets } from '../core/suggest.ts'
import { along, waits } from '../core/particles.ts'
import { windows } from '../core/live.ts'
import { effectOf, effectsIn, recolored, resized, scaleOf } from '../core/effects.ts'
import { add as addParticles, change as changePreset, exchange } from './particles.ts'
import { FROM, glyphKey, isEmitter, type Burst, SHORTCUTS, type Interaction, type Motion, child, CLASSES, CORNERS, ENUMS, fixed, get, isButton, isGui, isImage, isText, isToken, STATES, type State, type Timing, type Timings, type Transition, type ColorSeq, type FontFace, type Kind, type Node, type NumberSeq, type UDim2, type Value, type Vec2 } from '../core/model.ts'
import { nearest, type Family } from '../core/fonts.ts'
import { addModifier, setAll } from './actions.ts'
import { families, fontButton, loadFamilies, weightOptions } from './fonts.ts'
import { newStyle, showing, tokenDialog } from './library.ts'
import { askProp, chip as codeChip, codeOf, codeShape, nameable, setRefresh, using, usingShape } from './code.ts'
import { givenAt } from '../core/code.ts'
import { icon, iconButton } from './icons.ts'
import { assetOf, chooser, imageOf, loadImages } from './images.ts'
import { shown } from '../core/images.ts'
import { ICON } from './layers.ts'
import { elementMenu } from './main.ts'
import { above, app, ask, chosen, commit, keep, layer, node, openComponent, own, parent, preview, refresh, resets, rewind, said, saved, screens, select, styleOf, watch, where, whole, written } from './state.ts'
import { $, attempt, button, el, menu, toast } from './ui.ts'
import { align, boxOf, imageUrl, kept, picture, restated, tryBurst } from './view.ts'

const panel = $('inspector')
/** Fields refresh in place; the panel is rebuilt only when it should hold other fields. */
let refreshers: (() => void)[] = [], shape = ''
export const loadFonts = async () => { await loadFamilies(); shape = '' }

/** Which timings there are, which is what the panel is built from. The numbers in them are filled in. */
const timedKeys = (t: Transition | undefined) => t && [t, ...STATES.map(s => t.when?.[`:${s}`])].map(x => x && [x.time !== undefined, ...Object.keys(x.props ?? {})]).concat([[String(app.state && t.time !== undefined && secs(t as Timing))]])
const mods = (n: Node) => (n.children ?? []).filter(c => !isGui(c))
function show() {
  const all = chosen(), n = all[0]
  const next = JSON.stringify([!n && showing() === 'code' && usingShape(), n && codeShape(n), app.name, families.length, all.map(x => x.id), app.state, app.doc.components?.map(c => c.name), all.map(x => written(x.id!)?.styles?.map(s => app.doc.styles?.find(y => y.id === s)?.name)), n && timedKeys(written(n.id!)?.transition), n && varies(n.id!, n.class), n && whole(n.id!)?.interaction, n && [whole(n.id!)?.shortcut, (own(n.id!)?.node.children ?? []).length, inside(n).some(c => glyphKey(c.props?.Image))], n && whole(n.id!)?.motion && [whole(n.id!)!.motion!.from, whole(n.id!)!.motion!.close && (whole(n.id!)!.motion!.close!.from ?? '=')], n && opened(n.id!).length, n && [mods(n).map(m => [m.id, m.class, m.styled, seqLength(m), m.class === 'UIShadow' && get(m, 'Mode'), isEmitter(m) && [m.name, SEQS.map(k => [get<NumberSeq>(m, k).length, level(m, k)]), when(m), whole(m.id!)?.burst?.button, get(m, 'FlipbookLayout')], child(m, 'UIGradient')?.id]), parent(n.id!)?.id, flowOf(parent(n.id!))?.class, isImage(n) && get(n, 'ScaleType'), n.class === 'ScrollingFrame', isText(n) && [get(n, 'TextScaled'), get<any>(n, 'FontFace').family]]])
  if (next !== shape) { shape = next; refreshers = []; const top = panel.scrollTop; panel.replaceChildren(...(n ? build(all, n) : nothing())); panel.scrollTop = top }
  for (const r of refreshers) r()
}
const seqLength = (m: Node) => m.class === 'UIGradient' || isEmitter(m) ? get<ColorSeq>(m, 'Color').length : 0

// MARK: what is being edited: one element, several of a kind, or a modifier in one of them

interface Target { n: Node; ids: string[] }
/** The live element: a file's tree is new after every change. */
const now = (t: Target) => node(t.n.id) ?? t.n
let scrubbing = false
const put = (t: Target, props: Record<string, Value | null>) => { const e = setAll(props, t.ids.map(id => node(id)!).filter(n => n && Object.keys(props).every(k => k in CLASSES[n.class]!))); scrubbing ? preview(e) : commit(e) }
const mixed = (t: Target, k: string, part?: number) => t.ids.length > 1 && t.ids.some(id => { const a = node(id), b = now(t); if (!a || !(k in CLASSES[a.class]!)) return false; const v = get<any>(a, k), w = get<any>(b, k); return part === undefined ? JSON.stringify(v) !== JSON.stringify(w) : v[part] !== w[part] })
/** One number of a property, leaving the others of each element as they are. */
function putPart(t: Target, k: string, i: number, v: number) {
  const e: Edit[] = t.ids.map(id => node(id)!).filter(n => k in CLASSES[n.class]!).map(n => { const a = [...get<number[]>(n, k)]; a[i] = v; return { op: 'set', id: n.id!, props: { [k]: a } } }); scrubbing ? preview(e) : commit(e)
}

// MARK: controls

const div = (cls: string, ...kids: (Node_ | string | null | false | undefined)[]) => el('div', { className: cls }, ...kids.filter((k): k is Node_ | string => !!k))
type Node_ = globalThis.Node
/** The sections that are collapsed, by title, whatever is selected. */
const folded = new Set<string>(JSON.parse(saved('folded', '[]')))
function section(title: string, kids: (HTMLElement | null | false)[], ...actions: HTMLElement[]) {
  const rest = kids.filter((k): k is HTMLElement => !!k), name = el('span', { textContent: title })
  if (!rest.length) { for (const a of actions) a.addEventListener('click', () => fold(title, false), true); return el('section', {}, el('h3', {}, name, ...actions)) }
  const head = el('button', { type: 'button', className: 'heading' }, icon('keyboard_arrow_right'), name), out = el('section', {}, el('h3', {}, head, ...actions), ...rest)
  const mark = () => { const shut = folded.has(title); out.classList.toggle('folded', shut); head.ariaExpanded = String(!shut) }
  head.onclick = () => { fold(title, !folded.has(title)); mark() }
  // What a header button adds is in the section, so show it.
  for (const a of actions) a.addEventListener('click', () => { fold(title, false); mark() }, true)
  mark(); return out
}
const fold = (title: string, shut: boolean) => { shut ? folded.add(title) : folded.delete(title); keep('folded', JSON.stringify([...folded])) }
const field = (name: string, ...c: HTMLElement[]) => { const f = div('field', el('span', { textContent: name, title: name }), c.length === 1 ? c[0]! : div('pair', ...c)); for (const i of f.querySelectorAll('input, select')) i.ariaLabel ??= name; return f }

const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d
function number(read: () => number, write: (v: number) => void, o: { glyph?: string; tip?: string; min?: number; max?: number; step?: number; whole?: boolean; mixed?: () => boolean } = {}) {
  const i = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off' }), g = el('i', { className: 'glyph scrub', textContent: o.glyph ?? '↔', title: o.tip ?? '' }), step = o.step ?? 1
  if (o.tip) i.ariaLabel = o.tip
  const lim = (v: number) => { v = Math.max(o.min ?? -1e6, Math.min(o.max ?? 1e6, v)); return o.whole ? Math.round(v) : round(v, 4) }
  const fill = () => { if (document.activeElement === i && !scrubbing) return; const m = o.mixed?.(); i.value = m ? '' : String(round(read())); i.placeholder = m ? 'Mixed' : '' }
  refreshers.push(fill)
  const save = () => { const s = i.value.trim(); if (s) { const v = sum(s); if (v !== null && (o.mixed?.() || Math.abs(v - round(read())) > 1e-9)) write(lim(v)) } }
  i.onfocus = () => i.select()
  i.onblur = () => { save(); requestAnimationFrame(fill) }
  i.onkeydown = e => {
    if (e.key === 'Enter') { save(); i.select() } else if (e.key === 'Escape') { i.value = String(round(read())); i.blur() }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = lim((sum(i.value) ?? read()) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)); write(v); i.value = String(round(v)); i.select() }
  }
  g.onpointerdown = e => {
    if (e.button) return; e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); rewind()
    const from = read(), x = e.clientX; let last = from; g.setPointerCapture(e.pointerId)
    g.onpointermove = v => { const to = lim(from + Math.round((v.clientX - x) / 2) * step * (v.shiftKey ? 10 : 1)); if (to === last) return; last = to; rewind(); scrubbing = true; write(to); fill(); scrubbing = false }
    const end = (keep: boolean) => { g.onpointermove = g.onpointerup = g.onpointercancel = null; rewind(); if (keep && last !== from) write(last); else if (keep) i.focus() }
    g.onpointerup = () => end(true); g.onpointercancel = () => end(false)
  }
  return div('box', g, i)
}
/** Small sums are allowed in a number: 1/3, 20+8. */
function sum(s: string): number | null {
  if (!/^[\d\s.+\-*/()]+$/.test(s)) return null
  const t = s.match(/\d*\.?\d+|[+\-*/()]/g) ?? []; let i = 0
  const atom = (): number => { const x = t[i++]; if (x === '-') return -atom(); if (x === '+') return atom(); if (x === '(') { const v = add(); i++; return v } return Number(x) }
  const times = (): number => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v }
  const add = (): number => { let v = times(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + times() : v - times(); return v }
  const v = add(); return Number.isFinite(v) && i === t.length ? v : null
}
/** What a control is for can also come from a token, a style or a component; a small button at its side says so and changes it. */
function linked<T extends HTMLElement>(t: Target, k: string, c: T, first = true): HTMLElement {
  const kind = CLASSES[t.n.class]![k]!, tokens = () => (app.doc.tokens ?? []).filter(x => fits(kind, x)), can = !fixed(t.n.class, k) && TOKEN_KINDS.some(x => fits(kind, { name: '', kind: x, value: 0 }))
  const id = t.n.id!, chip = el('button', { type: 'button', className: 'token' }), dot = iconButton('tag', k), named = codeChip(id, k), codes = first && t.ids.length === 1 && nameable(id), box = div('value', codes ? named.button : null, c, chip, dot); dot.className = 'dot'
  const open = (under: HTMLElement) => {
    const now_ = said(id, k), used = isToken(now_) ? now_.token : null
    menu(under, [
      ...(codes && !givenAt(app.doc, id, k) ? [['input', 'Set from code…', () => askProp(under, id, k)] as [string, string, () => void], ...(can && (tokens().length || !used) || resets(id, k) ? [null] : [])] : []),
      ...(can ? tokens().map(x => ['tag', x.name, () => put(t, { [k]: { token: x.name } })] as [string, string, () => void]) : []),
      ...(can && !used ? [['add', 'Create token…', async () => { const name = await tokenDialog(null, kind === 'int' || kind === 'float' ? 'number' : kind as any, get(now(t), k)); if (name) put(t, { [k]: { token: name } }) }] as [string, string, () => void]] : []),
      ...(used ? [['edit', `Edit ${used}…`, () => { const x = app.doc.tokens!.find(x => x.name === used)!; void tokenDialog(x) }], ['close', 'Detach token', () => put(t, { [k]: get(now(t), k) })]] as [string, string, () => void][] : []),
      ...(resets(id, k) ? [null, ['restart_alt', `Reset ${k}${where(id, k) ? ` in ${where(id, k)}` : ''}`, () => put(t, { [k]: null })] as [string, string, () => void]] : []),
    ])
  }
  dot.onclick = () => open(dot); chip.onclick = () => open(chip)
  refreshers.push(() => {
    const v = said(id, k), used = isToken(v) ? v.token : null, own_ = resets(id, k); c.hidden = !!used; chip.hidden = !used; const code = codes && named.fill(); c.classList.toggle('coded', !!code); dot.hidden = !!used || !can && !own_ && !codes; const at = where(id, k); box.classList.toggle('set', own_); box.classList.toggle('varied', !!at); box.classList.toggle('unset', v === undefined && !!styleOf(id)); dot.title = at ? `${k} is set for ${at}: changes go there` : own_ ? `${k} is set here: reset it${can ? ', or use a token' : ''}` : can ? `Use a token for ${k}, or set it from code` : `Set ${k} from code`; delete dot.dataset.tip
    if (used) { const g = get(now(t), k); chip.textContent = used; chip.title = `${k} is the token ${used}`; if (kind === 'Color3') chip.prepend(Object.assign(el('i'), { style: `background:${g}` })) }
  })
  return box
}
const num = (t: Target, k: string, o: Parameters<typeof number>[2] = {}) => linked(t, k, plainNum(t, k, o))
const plainNum = (t: Target, k: string, o: Parameters<typeof number>[2] = {}) => number(() => get<number>(now(t), k), v => put(t, { [k]: v }), { whole: CLASSES[t.n.class]![k] === 'int', mixed: () => mixed(t, k), ...o })
const part = (t: Target, k: string, i: number, o: Parameters<typeof number>[2] = {}) => number(() => get<number[]>(now(t), k)[i]!, v => putPart(t, k, i, v), { mixed: () => mixed(t, k, i), ...o })
/** Clearness from 0 to 1, as Roblox has it. */
const clear = (t: Target, k: string) => num(t, k, { glyph: '◐', tip: `${k} (0 = opaque, 1 = invisible)`, min: 0, max: 1, step: 0.05 })
/** A share of the parent and pixels, side by side. */
const udim = (t: Target, k: string, at: number, glyph: string, name: string) => linked(t, k, div('pair', part(t, k, at, { glyph, tip: `${name} Scale (fraction of parent)`, step: 0.01 }), part(t, k, at + 1, { glyph: 'px', tip: `${name} Offset (pixels)` })), at === 0)
const vec = (t: Target, k: string, o: Parameters<typeof number>[2] = {}) => linked(t, k, div('pair', part(t, k, 0, { glyph: 'X', tip: `${k} X`, ...o }), part(t, k, 1, { glyph: 'Y', tip: `${k} Y`, ...o })))

function choice(t: Target, k: string, names: Record<string, string> = {}) {
  const items = Object.keys(ENUMS[CLASSES[t.n.class]![k]!.slice(5)]!), s = el('select', { ariaLabel: k }, ...items.map(v => el('option', { value: v, textContent: names[v] ?? v })))
  s.onchange = () => put(t, { [k]: s.value }); refreshers.push(() => { s.value = mixed(t, k) ? '' : get<string>(now(t), k) }); return linked(t, k, s)
}
function segments(t: Target, k: string, items: [string, string, string][]) {
  const all = items.map(([v, i, tip]) => iconButton(i, tip, () => put(t, { [k]: v }))); refreshers.push(() => all.forEach((b, i) => { b.ariaPressed = String(!mixed(t, k) && get(now(t), k) === items[i]![0]) })); return div('segments', ...all)
}
function toggle(t: Target, k: string, name = k) { const c = el('input', { type: 'checkbox', onchange: () => put(t, { [k]: c.checked }) }); refreshers.push(() => { c.checked = get<boolean>(now(t), k); c.indeterminate = mixed(t, k) }); return linked(t, k, el('label', { className: 'check', title: k }, c, el('span', { textContent: name }))) }

function swatch(read: () => string, write: (v: string) => void, name: string, mix: () => boolean = () => false) {
  const c = el('input', { type: 'color', ariaLabel: name, title: name }), h = el('input', { type: 'text', spellcheck: false, maxLength: 7, ariaLabel: `${name}, as hex` })
  refreshers.push(() => { c.value = read(); if (document.activeElement !== h) { h.value = mix() ? '' : read().toUpperCase(); h.placeholder = mix() ? 'Mixed' : '' } })
  c.oninput = () => { rewind(); scrubbing = true; write(c.value); scrubbing = false }
  c.onchange = () => { const v = c.value; rewind(); write(v) }
  const save = () => { let v = h.value.trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map(x => x + x).join(''); if (/^#[0-9a-f]{6}$/i.test(v) && (mix() || v.toLowerCase() !== read().toLowerCase())) write(v.toLowerCase()); h.value = read().toUpperCase() }
  h.onblur = save; h.onkeydown = e => { if (e.key === 'Enter') { save(); h.select() } }; h.onfocus = () => h.select()
  return div('swatch', c, h)
}
const color = (t: Target, k: string) => linked(t, k, swatch(() => get<string>(now(t), k), v => put(t, { [k]: v }), k, () => mixed(t, k)))
function text(t: Target, k: string, long = false) {
  const i = long ? el('textarea', { rows: 2, spellcheck: false }) : el('input', { type: 'text', spellcheck: false, autocomplete: 'off' }); i.ariaLabel = k
  refreshers.push(() => { if (document.activeElement !== i) { i.value = mixed(t, k) ? '' : get<string>(now(t), k); i.placeholder = mixed(t, k) ? 'Mixed' : '' } })
  const save = () => { if (mixed(t, k) ? i.value : i.value !== get(now(t), k)) put(t, { [k]: i.value }) }
  i.onblur = save; i.onkeydown = e => { const k = e as KeyboardEvent; if (k.key === 'Enter' && (!long || k.metaKey || k.ctrlKey)) { k.preventDefault(); i.blur() } }; return i
}

// MARK: the panel

const nothing = () => showing() === 'code' && using().length ? using() : [el('h2', {}, el('span', { textContent: 'Nothing selected' })), el('section', {}, el('p', { className: 'about', textContent: 'Click something on the canvas or in the list to change it. Double-click goes one level in.' }))]
function build(all: Node[], n: Node): HTMLElement[] {
  const t: Target = { n, ids: all.map(x => x.id!) }, one = all.length === 1, every = (f: (n: Node) => boolean) => all.every(f), style = styleOf(n.id), name = el('span', { textContent: one ? n.name ?? n.class : `${all.length} selected` }), more = iconButton('more_horiz', 'More', () => elementMenu(more))
  if (one) refreshers.push(() => { name.textContent = now(t).name ?? n.class })
  const head: HTMLElement = el('h2', {}, icon(style ? 'palette' : n.component ? 'category' : ICON[n.class] ?? 'dashboard'), name, el('small', { textContent: one ? style ? `${n.class} style` : n.class : '' }), more)
  if (n.class === 'ScreenGui') return [head, section('ScreenGui', [field('ScreenInsets', choice(t, 'ScreenInsets')), field('DisplayOrder', num(t, 'DisplayOrder', { tip: 'Higher is in front' })), toggle(t, 'Enabled'), toggle(t, 'ResetOnSpawn')]), ...(one ? modifiers(t) : [])]
  if (!every(isGui)) return [head]
  const flow = flowOf(parent(n.id!)), out = [head]
  if (style) out.push(section('Style', [el('p', { className: 'about', textContent: uses(style.id!) }), ...moving(t)]))
  else { if (one && n.component) out.push(instanceOf(n)); if (every(x => x.class === n.class)) out.push(dressed(t)) }
  const say = (what: 'Position' | 'Size', how: 'offset' | 'scale') => () => commit(t.ids.flatMap(id => { const v = restated(id, what, how); return v ? [{ op: 'set' as const, id, props: { [what]: v } }] : [] }))
  const unit = (what: 'Position' | 'Size') => { const s = el('button', { type: 'button', className: 'unit', textContent: 'Scale', title: `Convert ${what} to Scale`, onclick: say(what, 'scale') }), p = el('button', { type: 'button', className: 'unit', textContent: 'Offset', title: `Convert ${what} to Offset`, onclick: say(what, 'offset') }); return [s, p] }
  if (every(isButton)) out.push(section('State', [states(), ...(style ? [] : moving(t)), toggle(t, 'AutoButtonColor'), style ? null : toggle(t, 'Interactable'), style ? null : toggle(t, 'Selectable')]))
  // What is in a button follows its state.
  else if (one && !style && isGui(n) && (written(n.id!)?.transition || varies(n.id!, n.class).length)) out.push(section('Transition', moving(t)))
  if (one && !style) out.push(doing(t)); const coded = one && !style ? codeOf(n) : null; if (coded) out.push(section('Code', coded)); if (one && !style && (whole(n.id!)?.motion || [n.id!, parent(n.id!)?.id].some(id => id && opened(id).length))) out.push(animated(t))
  if (!flow && !style) out.push(section('Position', [
    div('aligns', ...([['x', 0, 'align_horizontal_left', 'Left'], ['x', 0.5, 'align_horizontal_center', 'Middle'], ['x', 1, 'align_horizontal_right', 'Right'], ['y', 0, 'align_vertical_top', 'Top'], ['y', 0.5, 'align_vertical_center', 'Center'], ['y', 1, 'align_vertical_bottom', 'Bottom']] as const).map(([k, f, i, tip]) => iconButton(i, `Align ${tip.toLowerCase()}`, () => align(k, f)))),
    udim(t, 'Position', 0, 'X', 'X'), udim(t, 'Position', 2, 'Y', 'Y'), field('AnchorPoint', anchor(t), vec(t, 'AnchorPoint', { step: 0.1 })),
  ], ...unit('Position')))
  const grid = flow?.class === 'UIGridLayout'
  if (style) out.push(section('Size', [udim(t, 'Size', 0, 'W', 'Width'), udim(t, 'Size', 2, 'H', 'Height'), field('AutomaticSize', choice(t, 'AutomaticSize'))]))
  else out.push(section('Size', grid ? [el('p', { className: 'about', textContent: 'Set by the parent UIGridLayout (CellSize).' })] : [udim(t, 'Size', 0, 'W', 'Width'), udim(t, 'Size', 2, 'H', 'Height'), field('AutomaticSize', choice(t, 'AutomaticSize'))], ...(grid ? [] : unit('Size'))))
  out.push(section('Layout & visibility', [flow ? field('LayoutOrder', num(t, 'LayoutOrder', { tip: 'LayoutOrder' })) : null, field('Rotation', num(t, 'Rotation', { glyph: '°', tip: 'Rotation' })), field('ZIndex', num(t, 'ZIndex', { tip: 'ZIndex: higher is in front of its siblings' })), toggle(t, 'Visible'), toggle(t, 'ClipsDescendants'), toggle(t, 'Active')]))
  if (every(isText)) out.push(typed(t))
  if (every(isImage)) out.push(pictured(t))
  out.push(section('Background', [field('Color', color(t, 'BackgroundColor3')), field('Transparency', clear(t, 'BackgroundTransparency'))]))
  if (every(x => x.class === 'CanvasGroup')) out.push(section('CanvasGroup', [field('GroupTransparency', clear(t, 'GroupTransparency')), field('GroupColor3', color(t, 'GroupColor3'))]))
  if (every(x => x.class === 'ScrollingFrame')) out.push(section('Scrolling', [
    toggle(t, 'ScrollingEnabled'), field('ScrollingDirection', choice(t, 'ScrollingDirection')), field('AutomaticCanvasSize', choice(t, 'AutomaticCanvasSize')),
    el('small', { textContent: 'CanvasSize (scale is relative to the parent)' }), udim(t, 'CanvasSize', 0, 'W', 'Canvas width'), udim(t, 'CanvasSize', 2, 'H', 'Canvas height'), field('CanvasPosition', vec(t, 'CanvasPosition', { min: 0 })),
    field('ScrollBarThickness', num(t, 'ScrollBarThickness', { min: 0, tip: 'ScrollBarThickness' })), field('ScrollBarImageColor3', color(t, 'ScrollBarImageColor3')), field('VerticalScrollBarInset', choice(t, 'VerticalScrollBarInset')),
  ]))
  if (one) out.push(...modifiers(t)); else out.push(el('section', {}, el('p', { className: 'about', textContent: 'Select a single element to edit its layout, UICorner, UIStroke and other modifiers.' })))
  return out
}
function anchor(t: Target) {
  const d = div('anchor')
  for (const y of [0, 0.5, 1]) for (const x of [0, 0.5, 1]) { const b = el('button', { type: 'button', ariaLabel: `Anchor ${x}, ${y}`, title: 'AnchorPoint (keeps the element in place)' }); b.onclick = () => reanchor(t, [x, y]); refreshers.push(() => { const a = get<Vec2>(now(t), 'AnchorPoint'); b.ariaPressed = String(!mixed(t, 'AnchorPoint') && a[0] === x && a[1] === y) }); d.append(b) }
  return d
}
/** Another anchor, with Position changed so nothing moves on this screen: half a size over is half its scale and offset, times its own UIScale. */
function reanchor(t: Target, a: Vec2) {
  commit(t.ids.map(id => { const n = node(id)!, was = get<Vec2>(n, 'AnchorPoint'), p = get<UDim2>(n, 'Position'), s = restated(id, 'Size', 'offset') ?? [0, 0, 0, 0], z = get<UDim2>(n, 'Size'), plain = get(n, 'AutomaticSize') === 'None' && get(n, 'SizeConstraint') === 'RelativeXY'
    const b = boxOf(id), k = b ? b.k / b.pk : 1, dx = (a[0] - was[0]) * k, dy = (a[1] - was[1]) * k, w = plain ? [z[0], z[1]] : [0, s[1]], h = plain ? [z[2], z[3]] : [0, s[3]]
    return { op: 'set', id, props: { AnchorPoint: a, Position: [round(p[0] + dx * w[0]!, 4), Math.round(p[1] + dx * w[1]!), round(p[2] + dy * h[0]!, 4), Math.round(p[3] + dy * h[1]!)] } } }))
}
function typed(t: Target) {
  const face = () => get<any>(now(t), 'FontFace') as FontFace, was = face(), as = (f: Family): FontFace => ({ family: f.family, weight: nearest(f.weights, was.weight), ...(was.italic && f.italic ? { italic: true } : {}) })
  const fam = fontButton({ now: () => mixed(t, 'FontFace') ? null : face().family, pick: f => put(t, { FontFace: as(f) }), attempt: f => { rewind(); if (f) { scrubbing = true; put(t, { FontFace: as(f) }); scrubbing = false } } })
  const wt = el('select', { ariaLabel: 'Weight' }), face_ = linked(t, 'FontFace', div('stack', fam.button, wt)); let listed = ''
  wt.onchange = () => put(t, { FontFace: { ...face(), weight: Number(wt.value) } })
  refreshers.push(() => { fam.fill(); const f = face(), w = f.weight ?? 400, k = `${f.family} ${w}`; if (k !== listed) { listed = k; wt.replaceChildren(...weightOptions(f.family, w)) } wt.value = String(w) })
  const scaled = get(t.n, 'TextScaled'), wrong = el('small', { textContent: 'The tags are not well formed, so Roblox shows them as text.' }); refreshers.push(() => { wrong.hidden = !malformed(now(t)) })
  return section('Text', [styleOf(t.n.id) ? null : linked(t, 'Text', text(t, 'Text', true)), wrong, t.n.class === 'TextBox' && field('PlaceholderText', linked(t, 'PlaceholderText', text(t, 'PlaceholderText'))), face_, div('pair', el('small', { textContent: 'TextSize' }), num(t, 'TextSize', { glyph: 'px', tip: scaled ? 'TextSize: ignored while TextScaled is on' : 'TextSize', min: 1, max: 200 })),
    field('Color', color(t, 'TextColor3')), t.n.class === 'TextBox' && field('PlaceholderColor3', color(t, 'PlaceholderColor3')), field('Transparency', clear(t, 'TextTransparency')),
    div('pair', segments(t, 'TextXAlignment', [['Left', 'format_align_left', 'Left'], ['Center', 'format_align_center', 'Center'], ['Right', 'format_align_right', 'Right']]), segments(t, 'TextYAlignment', [['Top', 'align_vertical_top', 'Top'], ['Center', 'align_vertical_center', 'Middle'], ['Bottom', 'align_vertical_bottom', 'Bottom']])),
    div('pair', toggle(t, 'TextWrapped'), toggle(t, 'TextScaled')), toggle(t, 'RichText'), field('TextTruncate', choice(t, 'TextTruncate')), field('LineHeight', num(t, 'LineHeight', { min: 1, max: 3, step: 0.05 }))])
}
function pictured(t: Target) {
  const about = el('small'), i = text(t, 'Image')
  refreshers.push(() => { const v = get<string>(now(t), 'Image'), p = picture(v), own = imageOf(v); about.textContent = !v ? 'Choose an image, or paste an asset ID.' : own ? `${own.name}, ${own.w} × ${own.h}. ${assetOf(own.id) ? 'On Roblox.' : 'Uploaded to Roblox when you export.'}` : !imageUrl(v) ? 'This is not an asset ID, so Studio may not find it.' : v.startsWith('rbxasset://') ? p ? `${p.naturalWidth} × ${p.naturalHeight}` : 'Not found in Studio' : 'Shown here from a small preview; Studio has the full one.' })
  // A bare number is what people have on hand.
  i.onblur = () => { const v = i.value.trim(), u = /^\d+$/.test(v) ? `rbxassetid://${v}` : v; if (u !== get(now(t), 'Image') && !(mixed(t, 'Image') && !u)) put(t, { Image: u }); i.value = u }
  const how = get(t.n, 'ScaleType')
  const find = button('Find from the image', 'image', () => attempt(async () => { const p = imageOf(get<string>(now(t), 'Image')); if (!p) return; const { slice } = await ask('slice', { id: p.id }); await loadImages(); put(t, { SliceCenter: slice }) })); find.title = 'Find the corners, and set SliceCenter to the part between them'
  refreshers.push(() => { find.hidden = !imageOf(get<string>(now(t), 'Image')) })
  return section('Image', [linked(t, 'Image', div('pair wide', i, chooser((v, p) => put(t, p ? shown(p) : { Image: v })))), about, field('ScaleType', choice(t, 'ScaleType')), ...(how === 'Slice' ? [el('small', { textContent: 'SliceCenter (source image pixels)' }), div('pair', part(t, 'SliceCenter', 0, { glyph: 'L', min: 0 }), part(t, 'SliceCenter', 1, { glyph: 'T', min: 0 })), div('pair', part(t, 'SliceCenter', 2, { glyph: 'R', min: 0 }), part(t, 'SliceCenter', 3, { glyph: 'B', min: 0 })), find, field('SliceScale', num(t, 'SliceScale', { min: 0, step: 0.05 }))] : how === 'Tile' ? [udim(t, 'TileSize', 0, 'W', 'Tile width'), udim(t, 'TileSize', 2, 'H', 'Tile height')] : []), field('ImageColor3', color(t, 'ImageColor3')), field('Transparency', clear(t, 'ImageTransparency'))])
}

// MARK: styles, components and states

const uses = (id: string) => { let n = 0; const walk = (x: Node) => { if (x.styles?.includes(id)) n++; x.children?.forEach(walk) }; [...app.doc.screens, ...app.doc.components ?? []].forEach(walk); return n ? `${n} ${n === 1 ? 'element has' : 'elements have'} this style.` : 'No element has this style yet.' }
function dressed(t: Target) {
  const have = written(t.n.id!)?.styles ?? [], all = app.doc.styles ?? [], set = (styles: string[]) => commit(t.ids.map(id => ({ op: 'set', id, styles })))
  const plus: HTMLElement = iconButton('add', 'Add a style', () => menu(plus, [...all.filter(s => s.class === t.n.class && !have.includes(s.id!)).map(s => ['palette', s.name!, () => set([...have, s.id!])] as [string, string, () => void]), ...(t.ids.length === 1 && own(t.n.id!) && !t.n.component ? [['add', 'Create style from this element…', () => void newStyle(true)] as [string, string, () => void]] : []), ...(all.some(s => s.class === t.n.class) ? [] : [['palette', `New ${t.n.class} style…`, () => void newStyle(false, t.n.class)] as [string, string, () => void]])]))
  // A later style in the sheet wins, so they are listed in its order.
  return section('Styles', all.filter(s => have.includes(s.id!)).map(s => div('chip', el('button', { type: 'button', textContent: s.name!, title: 'Edit this style', onclick: () => select([s.id!]) }), iconButton('close', `Remove ${s.name}`, () => set(have.filter(x => x !== s.id))))), plus)
}
function instanceOf(n: Node) {
  const c = app.doc.components!.find(c => c.id === n.component)!, layer = own(n.id!)?.node, more = Object.keys(layer?.over ?? {}).length + Object.keys(layer?.props ?? {}).filter(k => !['Position', 'AnchorPoint', 'LayoutOrder', 'Size'].includes(k)).length
  return section('Component', [el('p', { className: 'about', textContent: `Instance of ${c.name}${more ? `, with ${more} ${more === 1 ? 'override' : 'overrides'}` : ''}.` }), div('pair', el('button', { type: 'button', textContent: 'Edit component', onclick: () => openComponent(c.id!) }), el('button', { type: 'button', textContent: 'Detach', disabled: !layer, onclick: () => attempt(() => commit(detach(app.doc, n.id!), [n.id!])) }))])
}
/** The state on the canvas, which is also the one that changes are for. */
function states() {
  const all: [string, State | null][] = [['Default', null], ...STATES.map(s => [s, s] as [string, State])], b = all.map(([name, s]) => el('button', { type: 'button', className: 'plain', textContent: name, title: s ? `Show and edit :${s}` : 'Show and edit the default look', onclick: () => { app.state = s; refresh() } }))
  refreshers.push(() => b.forEach((x, i) => { x.ariaPressed = String(app.state === all[i]![1]) })); return div('segments words states', ...b)
}
/** Time, delay and easing, for whatever has them. */
function easing(read: () => Timing | undefined, write: (t: Timing) => void, direction = 'Out') {
  const set = (v: Partial<Timing>) => { const { delay, ...t } = { time: 0, ...read(), ...v }; write({ ...t, ...(delay ? { delay } : {}) }) }
  const sec = (k: 'time' | 'delay', name: string) => number(() => read()?.[k] ?? 0, v => { if (!scrubbing) set({ [k]: v }) }, { glyph: k === 'time' ? 's' : '+', tip: name, min: 0, max: 10, step: 0.05 })
  const pick = (k: 'style' | 'direction', of: string, or: string) => { const s = el('select', { ariaLabel: of }, ...Object.keys(ENUMS[of]!).map(v => el('option', { value: v, textContent: v }))); s.onchange = () => set({ [k]: s.value }); refreshers.push(() => { s.value = read()?.[k] ?? or }); return s }
  return [field('Time, delay', sec('time', 'Time, in seconds'), sec('delay', 'DelayTime, in seconds')), div('pair', pick('style', 'EasingStyle', 'Quad'), pick('direction', 'EasingDirection', direction))]
}
const link = (textContent: string, onclick: () => void) => el('button', { type: 'button', className: 'link', textContent, onclick })
const secs = (t: Timing) => `${t.time} s ${t.style ?? 'Quad'}${t.delay ? ` after ${t.delay} s` : ''}`
/** What its states change, by itself or by its styles. */
const varies = (id: string, cls: string) => { const n = written(id); return [...new Set([n, ...(app.doc.styles ?? []).filter(s => n?.styles?.includes(s.id!))].flatMap(l => Object.entries(l?.when ?? {}).flatMap(([k, p]) => k.includes(':') ? Object.keys(p) : [])))].filter(k => k in CLASSES[cls]! && /^(int|float|UDim2?|Vector2|Color3|Rect)$/.test(CLASSES[cls]![k]!)) }
/** How long it takes to get to the state that is being edited. */
function moving(t: Target): (HTMLElement | null)[] {
  const state = app.state, key = state ? `:${state}` : undefined, all = (id = t.n.id!) => written(id)?.transition, of = (id?: string): Timings | undefined => key ? all(id)?.when?.[key] : all(id)
  const put_ = (f: (was: Timings) => Timings) => commit(t.ids.map(id => { const { when, ...was } = (of(id) ?? {}) as Transition, next = f(was); return { op: 'set', id, ...(key ? { when: key } : {}), transition: key ? next : { ...next, ...(when ? { when } : {}) } } }))
  const now_ = of(), base = all(), one = (k: string) => () => of()?.props?.[k], to = state ? `to :${state}` : 'to Default'
  const out: (HTMLElement | null)[] = []
  if (now_?.time === undefined) out.push(link(`Add transition ${to}`, () => put_(w => ({ time: state === 'Press' ? 0.05 : base?.time ?? 0.15, ...w }))), state && base?.time !== undefined ? el('p', { className: 'about', textContent: `Now as Default: ${secs(base as Timing)}.` }) : null)
  else out.push(el('small', { textContent: `Transition ${to}` }), ...easing(() => of() as Timing | undefined, v => put_(({ props }) => ({ ...v, ...(props ? { props } : {}) }))), link('Remove transition', () => put_(({ props }) => props ? { props } : {})))
  for (const k of Object.keys(now_?.props ?? {})) out.push(div('stroke', el('small', { textContent: `${k} ${to}` }), ...easing(one(k), v => put_(w => ({ ...w, props: { ...w.props, [k]: v } }))), link(`Remove ${k}`, () => put_(({ props, ...w }) => { const { [k]: _, ...rest } = props ?? {}; return { ...w, ...(Object.keys(rest).length ? { props: rest } : {}) } }))))
  const more = varies(t.n.id!, t.n.class).filter(k => !now_?.props?.[k])
  if (more.length) { const s = el('select', { ariaLabel: 'Add a property transition' }, el('option', { value: '', textContent: 'Add property transition…' }), ...more.map(k => el('option', { value: k, textContent: k }))); s.onchange = () => { if (s.value) put_(w => ({ ...w, props: { ...w.props, [s.value]: { time: 0.15, ...(w.time === undefined ? {} : (({ props: _, ...x }) => x)(w)) } } })) }; out.push(s) }
  return out
}

// MARK: what it does when it is used

const DO: [Interaction['does'], string][] = [['Open', 'Open'], ['Close', 'Close'], ['OpenClose', 'Open / close'], ['Tab', 'Tab'], ['Switch', 'Toggle (on / off)'], ['Slider', 'Slider']]
const ABOUT: Record<Interaction['does'], string> = { Open: 'Shows the target.', Close: 'Hides the target.', OpenClose: 'Shows or hides the target. :Selected while it is open.', Tab: 'Shows its page and hides the pages of the other tabs in the same parent. :Selected while its page shows.', Switch: 'Turns on and off. :Selected while on. Scripts read its Value attribute.', Slider: 'This element is the track. Scripts read its Value attribute.' }
/** What opens or closes this. */
function opened(id: string): Node[] { const out: Node[] = [], walk = (n: Node) => { if (n.interaction?.target === id) out.push(n); n.children?.forEach(walk) }; screens().forEach(walk); return out }
const label = (n: Node, depth = 0) => `${'\u2003'.repeat(depth)}${n.name ?? n.class}`
/** A list to choose another element from. */
function pickOne(name: string, now_: string | undefined, from: { n: Node; depth: number }[], set: (id: string | undefined) => void, none?: string) {
  const s = el('select', { ariaLabel: name }, ...(none || !now_ ? [el('option', { value: '', textContent: none ?? 'Choose…' })] : []), ...from.map(x => el('option', { value: x.n.id!, textContent: label(x.n, x.depth) })))
  s.value = now_ ?? ''; s.onchange = () => set(s.value || undefined); return field(name, s)
}
function doing(t: Target) {
  const id = t.n.id!, a = whole(id)?.interaction, mine = layer(id)?.interaction, lent = !mine && !!a, put_ = (interaction: Interaction | null) => commit([{ op: 'set', id, interaction }])
  const does = el('select', { ariaLabel: 'Interaction' }, el('option', { value: '', textContent: lent || mine && a !== mine && !own(id) ? 'From the component' : 'None' }), ...DO.filter(([k]) => k === 'Slider' || isButton(t.n)).map(([k, name]) => el('option', { value: k, textContent: name }))); does.value = a?.does ?? ''
  does.onchange = () => {
    const k = does.value as Interaction['does'] | ''; if (!k) { if (lent) { toast('This comes from its component: change it there'); does.value = a!.does; return } return put_(null) }
    if (k === 'Slider') return put_({ does: k, value: 50, min: 0, max: 100, step: 1, ...parts(screens(), id) })
    if (k === 'Switch') return put_({ does: k, value: false })
    const to = a?.target && targets(screens(), id, k).some(x => x.n.id === a.target) && k !== 'Tab' ? a.target : target(screens(), id, k) ?? targets(screens(), id, k)[0]?.n.id
    if (!to) { toast(k === 'Tab' ? 'Add a Frame for its page first' : 'Add a ScreenGui or a Frame for it to open first'); does.value = a?.does ?? ''; return } put_({ does: k, target: to })
  }
  const out: (HTMLElement | null | false)[] = [field('Interaction', does)]
  if (a) {
    const set = (v: Partial<Interaction>) => put_({ ...a, ...v }), part_ = (k: 'fill' | 'handle' | 'label', name: string, text_: boolean) => { const kids: { n: Node; depth: number }[] = [], walk = (n: Node, d: number) => { for (const c of n.children ?? []) if (isGui(c)) { if (c.id !== id && isText(c) === text_ || c.id === a[k]) kids.push({ n: c, depth: 0 }); walk(c, d + 1) } }; walk(text_ ? parent(id) ?? t.n : t.n, 0); return pickOne(name, a[k], kids, v => { const { [k]: _, ...rest } = a; put_(v ? { ...rest, [k]: v } : rest) }, 'None') }
    const nums = (k: 'value' | 'min' | 'max' | 'step', or: number, o: Parameters<typeof number>[2]) => number(() => { const v = whole(id)?.interaction?.[k]; return typeof v === 'number' ? v : or }, v => { if (!scrubbing) set({ [k]: v }) }, o)
    if (a.does === 'Slider') { const suffix = el('input', { type: 'text', value: a.suffix ?? '', ariaLabel: 'Suffix', placeholder: '%' }); suffix.onblur = () => { if (suffix.value !== (a.suffix ?? '')) { const { suffix: _, ...rest } = a; put_(suffix.value ? { ...rest, suffix: suffix.value } : rest) } }; suffix.onkeydown = e => { if (e.key === 'Enter') suffix.blur() }
      out.push(field('Value', nums('value', 50, { tip: 'Value at the start' })), field('Range', nums('min', 0, { glyph: '≥', tip: 'Min' }), nums('max', 100, { glyph: '≤', tip: 'Max' })), field('Step', nums('step', 1, { tip: 'Step: 0 for none', min: 0 })), part_('fill', 'Fill', false), part_('handle', 'Handle', false), part_('label', 'Value label', true), a.label ? field('Suffix', suffix) : null) }
    else if (a.does === 'Switch') { const c = el('input', { type: 'checkbox', checked: a.value === true }); c.onchange = () => set({ value: c.checked }); out.push(el('label', { className: 'check' }, c, el('span', { textContent: 'On at the start' }))) }
    else out.push(pickOne(a.does === 'Tab' ? 'Page' : 'Target', a.target, targets(screens(), id, a.does), v => { if (v) set({ target: v }) }))
    if (a.does === 'OpenClose') { const c = el('input', { type: 'checkbox', checked: !!a.autoClose }); c.onchange = () => { const { autoClose: _, ...rest } = a; put_(c.checked ? { ...rest, autoClose: true } : rest) }; out.push(el('label', { className: 'check', title: 'The target also closes when a button in it is used, or on a tap somewhere else' }, c, el('span', { textContent: 'Auto-close' }))) }
    out.push(el('p', { className: 'about', textContent: ABOUT[a.does] })); if (mine && !own(id)?.node.interaction || mine && own(id)?.node.component) out.push(el('button', { type: 'button', className: 'link', textContent: 'Reset to component', onclick: () => put_(null) }))
  }
  const top = own(id)?.node
  if (isButton(t.n)) {
    const key = whole(id)?.shortcut, from = !layer(id)?.shortcut && !!key, pick = el('select', { ariaLabel: 'Gamepad shortcut' }, el('option', { value: '', textContent: 'None' }), ...SHORTCUTS.map(k => el('option', { value: k, textContent: k.replace('Button', '') }))); pick.value = key ?? ''
    const hinted = !!top && inside(top).some(c => glyphKey(c.props?.Image)), give = (k: string) => attempt(() => commit(hint(app.doc, id, k)))
    pick.onchange = () => { if (!pick.value) { if (from) { toast('This comes from its component: change it there'); pick.value = key!; return } return commit([{ op: 'set', id, shortcut: null }]) } if (hinted) give(pick.value); else commit([{ op: 'set', id, shortcut: pick.value }]) }
    out.push(field('Shortcut', pick)); if (key && top && !top.component && !hinted) out.push(el('button', { type: 'button', className: 'link', textContent: 'Add button hint', title: 'A picture of the gamepad button, which shows while a gamepad is used', onclick: () => give(key) }))
  } else if (top && parent(id) && inside(top).filter(isButton).length > 1 && !opened(id).some(n => n.interaction?.autoClose)) out.push(el('button', { type: 'button', className: 'link', textContent: 'Collapse into menu button', title: 'On narrow screens, such as a phone held upright', onclick: () => attempt(() => { const m = collapse(app.doc, id); commit(m.edits); toast(`On narrow screens, ${top.name ?? top.class} now opens from a menu button`) }) }))
  const by = opened(id); if (by.length) out.push(el('p', { className: 'about', textContent: `Target of ${by.slice(0, 3).map(n => n.name ?? n.class).join(', ')}${by.length > 3 ? ` and ${by.length - 3} more` : ''}.` }))
  return section('Interaction', out)
}
const LEAVES: Record<typeof FROM[number], string> = { Fade: 'Fade out', Scale: 'Scale down', Pop: 'Shrink to nothing', Top: 'Slide to top', Bottom: 'Slide to bottom', Left: 'Slide to left', Right: 'Slide to right' }
const MOVES: Record<typeof FROM[number], string> = { Fade: 'Fade', Scale: 'Scale up', Pop: 'Pop from nothing', Top: 'Slide from top', Bottom: 'Slide from bottom', Left: 'Slide from left', Right: 'Slide from right' }
/** How it comes in with the window it is in, and how it goes. */
function animated(t: Target) {
  const id = t.n.id!, now_ = () => whole(id)?.motion, m = now_(), set = (motion: Motion | null) => commit([{ op: 'set', id, motion }])
  const pick = (name: string, none: string, value: string, write: (v: string) => void) => { const s = el('select', { ariaLabel: name }, el('option', { value: '', textContent: none }), ...FROM.map(f => el('option', { value: f, textContent: (name === 'Open' ? MOVES : LEAVES)[f] }))); s.value = value; s.onchange = () => write(s.value); return s }
  const out: (HTMLElement | null)[] = [field('Open', pick('Open', 'None', m?.from ?? '', v => set(v ? { time: 0.25, ...(v === 'Scale' || v === 'Pop' ? { style: 'Back' } : {}), ...now_(), from: v as Motion['from'] } : null)))]
  if (m) {
    out.push(...easing(now_, v => set({ ...now_()!, ...v, ...(v.delay ? {} : { delay: undefined }) } as Motion)))
    out.push(field('Close', pick('Close', 'As it opens', m.close ? m.close.from ?? m.from : '', v => { const { close: was, ...w } = now_()!; set(v ? { ...w, close: { time: w.time, style: 'Quad', direction: 'In', ...was, from: v as Motion['from'] } } : w) })))
    if (m.close) out.push(...easing(() => now_()?.close, v => { const w = now_()!; set({ ...w, close: { ...(w.close?.from ? { from: w.close.from } : {}), ...v } }) }, 'In'))
    if ((m.from === 'Fade' || m.close?.from === 'Fade') && t.n.class !== 'CanvasGroup' && t.n.children?.some(isGui)) out.push(el('p', { className: 'about', textContent: 'Fades only this element. To fade what is in it too, make it a CanvasGroup.' }))
  }
  return section('Open and close', out)
}

// MARK: what changes an element from inside it

function modifiers(t: Target): HTMLElement[] {
  const n = t.n, text_ = isText(n), screen = n.class === 'ScreenGui', kids = !text_ && !isImage(n), out: HTMLElement[] = []
  const minus = (m: Node, tip: string) => iconButton('remove', tip, () => commit([{ op: 'delete', id: m.id! }])), plus = (tip: string, run: () => void) => iconButton('add', tip, run)
  const mod = (cls: string, title: string, props: Record<string, Value>, fields: (m: Target) => (HTMLElement | null | false)[]) => { const m = child(n, cls); if (m?.styled) { out.push(section(title, [el('p', { className: 'about', textContent: 'From its style.' })], plus(`Give it its own ${title}`, () => addModifier(now(t), cls, m.props ?? {})))); return } out.push(m ? section(title, fields({ n: m, ids: [m.id!] }), minus(m, `Remove ${title}`)) : section(title, [], plus(`Add ${title}`, () => { if (!child(now(t), cls)) addModifier(now(t), cls, props) }))) }
  const style = !!styleOf(n.id); if (!style && (flowOf(n) || kids)) layoutOf(t, out, minus, plus)
  if (!screen && !style && flowOf(parent(n.id!))?.class === 'UIListLayout') mod('UIFlexItem', 'UIFlexItem', { FlexMode: 'Fill' }, m => [field('FlexMode', choice(m, 'FlexMode'))])
  mod('UIPadding', 'UIPadding', { PaddingLeft: [0, 12], PaddingRight: [0, 12], PaddingTop: [0, 12], PaddingBottom: [0, 12] }, m => ([['PaddingLeft', 'L', 'Left'], ['PaddingRight', 'R', 'Right'], ['PaddingTop', 'T', 'Top'], ['PaddingBottom', 'B', 'Bottom']] as const).map(([k, g, name]) => udim(m, k, 0, g, name)))
  if (!screen) {
    mod('UICorner', 'UICorner', { CornerRadius: [0, 12] }, m => cornered(m))
    const strokes = mods(n).filter(m => m.class === 'UIStroke' && !m.styled), lent = mods(n).find(m => m.class === 'UIStroke' && m.styled)
    out.push(section('UIStroke', lent ? [el('p', { className: 'about', textContent: 'From its style.' })] : strokes.flatMap(s => { const m: Target = { n: s, ids: [s.id!] }, g = child(s, 'UIGradient'); return [div('stroke', div('pair', color(m, 'Color'), num(m, 'Thickness', { glyph: 'px', tip: 'Thickness', min: 0, max: 100, step: 0.5 })), div('pair', clear(m, 'Transparency'), choice(m, 'LineJoinMode')), text_ && choice(m, 'ApplyStrokeMode', { Contextual: 'Contextual (text)', Border: 'Border' }), field('BorderStrokePosition', choice(m, 'BorderStrokePosition')), field('BorderOffset', udim(m, 'BorderOffset', 0, '↔', 'BorderOffset')), field('StrokeSizingMode', choice(m, 'StrokeSizingMode')), div('pair', num(m, 'ZIndex', { glyph: 'Z', tip: 'ZIndex: higher is in front of the other strokes' }), toggle(m, 'Enabled')), g && el('small', { textContent: 'Has its own UIGradient' }), el('button', { type: 'button', className: 'link', textContent: 'Remove UIStroke', onclick: () => commit([{ op: 'delete', id: s.id! }]) }))] }), plus('Add UIStroke', () => addModifier(n, 'UIStroke', lent?.props ?? { Color: '#ffffff', Thickness: 2, ...(text_ && strokes.length ? { ApplyStrokeMode: 'Border' } : {}) }))))
    shadowsOf(n, out); if (!style) out.push(particles(t))
    mod('UIGradient', 'UIGradient', { Color: [[0, '#ffffff'], [1, '#8a93b8']], Rotation: 90 }, m => gradient(m))
    mod('UIAspectRatioConstraint', 'UIAspectRatioConstraint', { AspectRatio: 1 }, m => [field('AspectRatio', num(m, 'AspectRatio', { min: 0.01, step: 0.05, tip: 'Width ÷ height' })), field('AspectType', choice(m, 'AspectType')), field('DominantAxis', choice(m, 'DominantAxis'))])
    mod('UISizeConstraint', 'UISizeConstraint', {}, m => [field('MinSize', vec(m, 'MinSize', { min: 0 })), field('MaxSize', vec(m, 'MaxSize', { min: 0 }))])
    if (text_) mod('UITextSizeConstraint', 'UITextSizeConstraint', { MaxTextSize: 32 }, m => [div('pair', num(m, 'MinTextSize', { glyph: '≥', tip: 'MinTextSize', min: 1, max: 100 }), num(m, 'MaxTextSize', { glyph: '≤', tip: 'MaxTextSize', min: 1, max: 100 }))])
  }
  mod('UIScale', 'UIScale', { Scale: 1 }, m => [field('Scale', num(m, 'Scale', { min: 0.01, step: 0.05, glyph: '×' }))])
  return out
}
/** All four corners at once, or each by itself. Setting CornerRadius sets all four, as in the engine. */
function cornered(m: Target) {
  const each = div('stroke', ...([['TopLeftRadius', 'TL', 'Top left'], ['TopRightRadius', 'TR', 'Top right'], ['BottomLeftRadius', 'BL', 'Bottom left'], ['BottomRightRadius', 'BR', 'Bottom right']] as const).map(([k, g, name]) => udim(m, k, 0, g, name))), own = () => CORNERS.some(k => now(m).props?.[k] !== undefined); let open = false
  const b = el('button', { type: 'button', className: 'link', textContent: 'Individual corners', onclick: () => { open = true; refresh() } }); refreshers.push(() => { each.hidden = !open && !own(); b.hidden = !each.hidden })
  return [udim(m, 'CornerRadius', 0, 'R', 'CornerRadius'), b, each]
}
function shadowsOf(n: Node, out: HTMLElement[]) {
  const own = mods(n).filter(m => m.class === 'UIShadow' && !m.styled), lent = mods(n).find(m => m.class === 'UIShadow' && m.styled)
  out.push(section('UIShadow', lent ? [el('p', { className: 'about', textContent: 'From its style.' })] : own.map(s => {
    const m: Target = { n: s, ids: [s.id!] }, shape = !isText(n) || get(s, 'Mode') === 'Shape', at = (k: string, i: number, g: string, name: string) => udim(m, k, i, g, `${k} ${name}`)
    return div('stroke', div('pair', color(m, 'Color'), clear(m, 'Transparency')), isText(n) && field('Mode', choice(m, 'Mode')), field('BlurRadius', udim(m, 'BlurRadius', 0, '◌', 'BlurRadius')), field('Offset', div('stack', at('Offset', 0, 'X', 'X'), at('Offset', 2, 'Y', 'Y'))),
      ...(shape ? [field('Spread', div('stack', at('Spread', 0, 'X', 'X'), at('Spread', 2, 'Y', 'Y'))), toggle(m, 'Inset'), toggle(m, 'ShowBehindParent')] : []), div('pair', num(m, 'ZIndex', { glyph: 'Z', tip: 'ZIndex: higher is in front of the other shadows' }), toggle(m, 'Enabled')), child(s, 'UIGradient') && el('small', { textContent: 'Has its own UIGradient' }),
      el('button', { type: 'button', className: 'link', textContent: 'Remove UIShadow', onclick: () => commit([{ op: 'delete', id: s.id! }]) }))
  }), iconButton('add', 'Add UIShadow', () => addModifier(n, 'UIShadow', lent?.props ?? { Transparency: 0.5, BlurRadius: [0, 12], Offset: [0, 0, 0, 4] }))))
}
function layoutOf(t: Target, out: HTMLElement[], minus: (m: Node, tip: string) => HTMLElement, _plus: unknown) {
  const n = t.n, flow = flowOf(n), start = (cls: string, props: Record<string, Value>) => () => {
    const n = now(t), flow = flowOf(n) // As it is at the click, which can come before the panel is drawn again.
    if (flow?.class === cls) return
    // They keep the order they were in, whatever their numbers say, and the size a grid gave them.
    const e: Edit[] = flow ? [...(flow.class === 'UIGridLayout' && cls !== flow.class ? kept(n, true, false) : []), { op: 'delete', id: flow.id! }] : (n.children ?? []).filter(isGui).map((c, i) => ({ op: 'set', id: c.id!, props: { LayoutOrder: i + 1 } }))
    commit([...e, { op: 'add', parent: n.id!, index: 0, node: { class: cls, id: newId(), props: { SortOrder: 'LayoutOrder', ...props } } }])
  }
  const kind = div('segments words', ...([['None', !flow, () => { const n = now(t), flow = flowOf(n); if (flow) commit([...kept(n, flow.class === 'UIGridLayout', true), { op: 'delete', id: flow.id! }]) }], ['List', flow?.class === 'UIListLayout', start('UIListLayout', { Padding: [0, 8] })], ['Grid', flow?.class === 'UIGridLayout', start('UIGridLayout', { CellSize: [0, 100, 0, 100], CellPadding: [0, 8, 0, 8] })]] as const).map(([name, on, run]) => el('button', { type: 'button', className: 'plain', textContent: name, ariaPressed: String(on), onclick: run })))
  if (!flow) return void out.push(section('Child layout', [kind]))
  const m: Target = { n: flow, ids: [flow.id!] }, across = segments(m, 'HorizontalAlignment', [['Left', 'align_horizontal_left', 'Left'], ['Center', 'align_horizontal_center', 'Center'], ['Right', 'align_horizontal_right', 'Right']]), down = segments(m, 'VerticalAlignment', [['Top', 'align_vertical_top', 'Top'], ['Center', 'align_vertical_center', 'Middle'], ['Bottom', 'align_vertical_bottom', 'Bottom']])
  out.push(section('Child layout', [kind, field('FillDirection', choice(m, 'FillDirection')), field('Alignment', across, down), ...(flow.class === 'UIListLayout'
    ? [field('Padding', udim(m, 'Padding', 0, '↕', 'Padding')), toggle(m, 'Wraps'), field('HorizontalFlex', choice(m, 'HorizontalFlex')), field('VerticalFlex', choice(m, 'VerticalFlex')), field('ItemLineAlignment', choice(m, 'ItemLineAlignment'))]
    : [el('small', { textContent: 'CellSize' }), udim(m, 'CellSize', 0, 'W', 'Cell width'), udim(m, 'CellSize', 2, 'H', 'Cell height'), el('small', { textContent: 'CellPadding' }), udim(m, 'CellPadding', 0, '↔', 'Gap across'), udim(m, 'CellPadding', 2, '↕', 'Gap down'), field('FillDirectionMaxCells', num(m, 'FillDirectionMaxCells', { min: 0, tip: '0 = no limit' })), field('StartCorner', choice(m, 'StartCorner'))]), field('SortOrder', choice(m, 'SortOrder'))]))
  void minus
}
/** The colors along something, each with its place. */
function ramp(m: Target, space = 'srgb-linear'): (HTMLElement | null)[] {
  const stops = () => get<ColorSeq>(now(m), 'Color'), bar = div('ramp')
  refreshers.push(() => { bar.style.background = `linear-gradient(in ${space} 90deg, ${stops().map(([p, c]) => `${c} ${p * 100}%`).join(', ')})` })
  const set = (f: (s: ColorSeq) => void) => { const s = structuredClone(stops()) as ColorSeq; f(s); s.sort((a, b) => a[0] - b[0]); put(m, { Color: s }) }
  const rows = stops().map((_, i) => { const end = i === 0 || i === stops().length - 1, at = end ? el('small', { textContent: i ? 'End' : 'Start' }) : number(() => (stops()[i]?.[0] ?? 0) * 100, v => { const s = stops(); set(x => { x[i]![0] = Math.max(s[i - 1]![0] + 0.001, Math.min(s[i + 1]![0] - 0.001, v / 100)) }) }, { glyph: '%', tip: 'Where along it', min: 0, max: 100 })
    return div('stop', at, swatch(() => stops()[i]?.[1] ?? '#ffffff', v => set(s => { s[i]![1] = v }), `Color ${i + 1}`), end ? null : iconButton('remove', 'Remove color stop', () => set(s => { s.splice(i, 1) }))) })
  return [bar, ...rows, stops().length < 10 ? el('button', { type: 'button', className: 'link', textContent: 'Add color stop', onclick: () => set(s => { let g = 0; s.forEach((x, i) => { if (i && x[0] - s[i - 1]![0] > s[g + 1]![0] - s[g]![0]) g = i - 1 }); s.splice(g + 1, 0, [(s[g]![0] + s[g + 1]![0]) / 2, s[g]![1]]) }) }) : null]
}
function gradient(m: Target) {
  const alphas = () => get<NumberSeq>(now(m), 'Transparency')
  const fade = (last: boolean) => number(() => (last ? alphas().at(-1) : alphas()[0])![1], v => { const s = structuredClone(alphas()) as NumberSeq; s[last ? s.length - 1 : 0]![1] = v; put(m, { Transparency: s }) }, { glyph: '◐', tip: last ? 'Transparency at the end' : 'Transparency at the start', min: 0, max: 1, step: 0.05 })
  return [toggle(m, 'Enabled'), field('Type', choice(m, 'Type')), ...ramp(m), field('Rotation', num(m, 'Rotation', { glyph: '°' })), field('Scale', num(m, 'Scale', { glyph: '×', min: 0.001, step: 0.05 })), field('TileMode', choice(m, 'TileMode')), field('Transparency', fade(false), fade(true)), field('Offset', vec(m, 'Offset', { step: 0.05 })), el('small', { textContent: 'Multiplies with the element’s color; use white to see it as is.' })]
}

// MARK: particles

const SEQS = ['Size', 'Transparency', 'Squash'] as const
/** Those that go from one value to another, or were asked to. */
const varied = new Set<string>()
const level = (n: Node, k: string) => { const s = get<NumberSeq>(n, k), id = `${n.id} ${k}`; if (s.length > 2 || s[0]![1] !== s[1]![1]) varied.add(id); return !varied.has(id) }
/** A value over the life of a particle: one number while it stays the same, or its stops. */
function curve(m: Target, k: typeof SEQS[number], o: Parameters<typeof number>[2]) {
  const seq = () => get<NumberSeq>(now(m), k), set = (f: (s: NumberSeq) => void) => { const s = structuredClone(seq()) as NumberSeq; f(s); s.sort((a, b) => a[0] - b[0]); put(m, { [k]: s }) }, id = `${m.n.id} ${k}`
  if (level(m.n, k)) { const b = iconButton('add', `Change ${k} over the life of a particle`, () => { varied.add(id); refresh() }); return [field(k, div('pair wide', number(() => seq()[0]![1], v => set(s => { for (const x of s) x[1] = v }), o), b))] }
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); line.setAttribute('viewBox', '0 0 100 24'); line.setAttribute('preserveAspectRatio', 'none'); line.setAttribute('class', 'curve')
  refreshers.push(() => { const s = seq(), lo = Math.min(0, ...s.map(x => x[1])), hi = Math.max(k === 'Transparency' ? 1 : 1e-6, ...s.map(x => x[1])), at = ([t, v]: [number, number]) => `${t * 100},${22 - (v - lo) / (hi - lo) * 20}`; line.innerHTML = `<polyline points="${s.map(at).join(' ')}"/>` })
  const rows = seq().map((_, i) => { const end = i === 0 || i === seq().length - 1, at = end ? el('small', { textContent: i ? 'End' : 'Start' }) : number(() => (seq()[i]?.[0] ?? 0) * 100, v => { const s = seq(); set(x => { x[i]![0] = Math.max(s[i - 1]![0] + 0.001, Math.min(s[i + 1]![0] - 0.001, v / 100)) }) }, { glyph: '%', tip: 'Share of its life', min: 0, max: 100 })
    return div('stop', at, number(() => seq()[i]?.[1] ?? 0, v => set(s => { s[i]![1] = v }), o), end ? null : iconButton('remove', 'Remove stop', () => set(s => { s.splice(i, 1) }))) })
  const more = seq().length < 10 && el('button', { type: 'button', className: 'link', textContent: 'Add stop', onclick: () => set(s => { let g = 0; s.forEach((x, i) => { if (i && x[0] - s[i - 1]![0] > s[g + 1]![0] - s[g]![0]) g = i - 1 }); const t = (s[g]![0] + s[g + 1]![0]) / 2; s.splice(g + 1, 0, [t, round(along(s, t))]) }) })
  const one = el('button', { type: 'button', className: 'link', textContent: 'Same all along', onclick: () => { varied.delete(id); const v = Math[k === 'Transparency' ? 'min' : 'max'](...seq().map(x => x[1])); put(m, { [k]: [[0, v], [1, v]] }) } })
  return [field(k, line as unknown as HTMLElement), ...rows, div('links', more, one)]
}
/** The least and the most: each particle gets its own in between. */
function between(m: Target, k: string, o: Parameters<typeof number>[2] = {}) {
  const v = () => get<[number, number]>(now(m), k)
  return field(k, linked(m, k, div('pair', number(() => v()[0], x => put(m, { [k]: [x, Math.max(x, v()[1])] }), { ...o, glyph: '≥', tip: `${k} Min` }), number(() => v()[1], x => put(m, { [k]: [Math.min(x, v()[0]), x] }), { ...o, glyph: '≤', tip: `${k} Max` }))))
}
/** What makes it emit. */
const when = (n: Node): 'Always' | 'Press' | 'Open' | 'Never' => whole(n.id!)?.burst?.on ?? (get(n, 'Enabled') ? 'Always' : 'Never')
const shownGroups = new Set<string>(JSON.parse(saved('particles', '[]')))
function group(title: string, ...kids: (HTMLElement | null | false)[]) { const d = el('details', { open: shownGroups.has(title) }, el('summary', { textContent: title }), div('stroke', ...kids)); d.ontoggle = () => { d.open ? shownGroups.add(title) : shownGroups.delete(title); keep('particles', JSON.stringify([...shownGroups])) }; return d }
function particles(t: Target) {
  const own_ = mods(t.n).filter(isEmitter), groups = effectsIn(own_)
  return section('Particles', [...groups.map(g => whole_(t, g)), ...own_.filter(e => !effectOf(e.name)).map(e => single(t, e))], iconButton('add', 'Add particles or an effect', () => addParticles(t.n.id!)))
}
const TINTS: [string, string | undefined][] = [['As it was made', undefined], ['Gold', '#ffc53d'], ['Red', '#ff4a3d'], ['Pink', '#ff5cc0'], ['Purple', '#a45cff'], ['Blue', '#3d8bff'], ['Cyan', '#35dcff'], ['Green', '#4be37a']]
/** An effect: all its emitters together, and under it each by itself. */
function whole_(t: Target, g: ReturnType<typeof effectsIn>[number]) {
  const ids = g.nodes.map(n => n.id!), bursts = g.nodes.filter(n => whole(n.id!)?.burst), b = bursts.length ? whole(bursts[0]!.id!)!.burst! : undefined, key = `effect ${g.name}`
  const all = (v: Partial<Burst>, bare = false) => commit(bursts.map(n => { const { button: _, ...rest } = whole(n.id!)!.burst!; return { op: 'set', id: n.id!, burst: { ...rest, ...(b?.button && !bare ? { button: b.button } : {}), ...v } } }))
  const go = el('select', { ariaLabel: 'Emit' }, el('option', { value: 'Press', textContent: 'Burst on press' }), el('option', { value: 'Open', textContent: 'Burst when it opens' })); if (b) go.value = b.on; go.onchange = () => all({ on: go.value as 'Press' | 'Open' }, true)
  const inButton = isButton(t.n) || !!above(t.n.id!).some(isButton), waiting = b?.on === 'Open' ? waits(screens(), new Set(windows(screens()).keys())).find(w => w.n.id === bursts[0]!.id)?.window : undefined
  const now_ = () => ({ ...g, nodes: ids.flatMap(id => node(id) ?? []) }), d = el('details', { open: shownGroups.has(key) }, el('summary', { textContent: `${ids.length} layers` }), div('stroke layers', ...g.nodes.map(e => single(t, e)))); d.ontoggle = () => { d.open ? shownGroups.add(key) : shownGroups.delete(key); keep('particles', JSON.stringify([...shownGroups])) }
  return div('stroke emitter effect', div('named', el('b', { textContent: g.name }), iconButton('swap_horiz', 'Change effect', () => exchange(t.n.id!, g.nodes)), iconButton('remove', `Remove ${g.name}`, () => commit(ids.map(id => ({ op: 'delete', id }))))),
    b && field('Emit', go), b?.on === 'Press' && pickOne('Button', b.button, buttonsOf(), v => all(v ? { button: v } : {}, !v), inButton ? 'The one it is in' : 'Choose…'), b?.on === 'Open' && el('p', { className: 'about', textContent: opens(waiting) }),
    b && button('Play effect', 'play_arrow', () => tryBurst(...ids)),
    field('Size', number(() => Math.round(scaleOf(now_()) * 100), v => { const was = scaleOf(now_()) * 100; if (v > 0 && was > 0) commit(resized(now_().nodes, v / was).map(x => ({ op: 'set', ...x }))) }, { min: 10, max: 500, whole: true, glyph: '%', tip: 'How big, next to how it was made' })),
    field('Color', div('tints', ...TINTS.map(([name, c]) => { const x = el('button', { type: 'button', className: 'tint', title: name, ariaLabel: name, onclick: () => commit(recolored(now_(), c).map(x => ({ op: 'set', ...x }))) }); if (c) x.style.background = c; return x }))), d)
}
const buttonsOf = () => screens().flatMap(s => inside(s).filter(isButton).map(x => ({ n: { ...x, name: `${parent(x.id!)?.name ?? s.name} › ${x.name ?? x.class}` }, depth: 0 })))
const opens = (w: string | undefined) => w ? `Goes off when ${node(w)?.name ?? 'it'} opens.` : 'No button opens what it is in. It goes off when a script sets the attribute Open there.'
function single(t: Target, e: Node) {

    const id = e.id!, m: Target = { n: e, ids: [id] }, kind = when(e), b = whole(id)?.burst, count = () => whole(id)?.burst?.count ?? 16
    const go = el('select', { ariaLabel: 'Emit' }, ...([['Always', 'All the time'], ['Press', 'Burst on press'], ['Open', 'Burst when it opens'], ['Never', 'Only from a script']] as const).map(([k, name]) => el('option', { value: k, textContent: name }))); go.value = kind
    go.onchange = () => {
      const k = go.value as ReturnType<typeof when>; if (k !== 'Press' && k !== 'Open' && b && !layer(id)?.burst) { toast('This comes from its component: change it there'); go.value = kind; return }
      commit([{ op: 'set', id, props: { Enabled: k === 'Always' ? null : false }, burst: k === 'Press' || k === 'Open' ? { on: k, count: count() } : null }])
    }
    const set = (v: Partial<Burst>) => { if (!scrubbing) commit([{ op: 'set', id, burst: { ...whole(id)!.burst!, ...v } }]) }, inButton = isButton(t.n) || !!above(t.n.id!).some(isButton)
    const waiting = kind === 'Open' ? waits(screens(), new Set(windows(screens()).keys())).find(w => w.n.id === id)?.window : undefined
    const img = text(m, 'TextureContent'), about = el('small'); refreshers.push(() => { const v = get<string>(now(m), 'TextureContent'), p = imageOf(v); about.textContent = v === get<string>({ class: 'ParticleEmitter2D' }, 'TextureContent') ? 'Roblox’s own sparkles, drawn here as something like them.' : !v ? 'Choose an image: nothing shows without one.' : p ? `${p.name}, ${p.w} × ${p.h}. ${assetOf(p.id) ? 'On Roblox.' : 'Uploaded to Roblox when you export.'}` : ''; about.hidden = !about.textContent })
    img.onblur = () => { const v = img.value.trim(), u = /^\d+$/.test(v) ? `rbxassetid://${v}` : v; if (u !== get(now(m), 'TextureContent')) put(m, { TextureContent: u }); img.value = u }
    const layout = get<string>(e, 'FlipbookLayout')
    return div('stroke emitter', div('named', el('b', { textContent: effectOf(e.name) ? e.name!.slice(effectOf(e.name)!.length + 2) : e.name ?? e.class }), !effectOf(e.name) && iconButton('swap_horiz', 'Change preset', () => changePreset(id)), iconButton('remove', `Remove ${e.name ?? 'particles'}`, () => commit([{ op: 'delete', id }]))),
      field('Emit', go), kind === 'Always' && field('Rate', num(m, 'Rate', { min: 0, tip: 'Rate: particles per second' })),
      (kind === 'Press' || kind === 'Open') && field('Count', number(count, v => set({ count: v }), { min: 1, max: 500, whole: true, tip: 'How many at once' })),
      (kind === 'Press' || kind === 'Open') && field('Delay', number(() => whole(id)?.burst?.delay ?? 0, v => { const { delay: _, ...rest } = whole(id)!.burst!; if (!scrubbing) commit([{ op: 'set', id, burst: v ? { ...rest, delay: v } : rest }]) }, { min: 0, max: 10, step: 0.05, glyph: 's', tip: 'Seconds until it goes off' })),
      kind === 'Press' && pickOne('Button', b?.button, buttonsOf(), v => { const { button: _, ...rest } = b!; commit([{ op: 'set', id, burst: v ? { ...rest, button: v } : rest }]) }, inButton ? 'The one it is in' : 'Choose…'),
      kind === 'Open' && el('p', { className: 'about', textContent: opens(waiting) }),
      kind !== 'Always' && button('Play burst', 'play_arrow', () => tryBurst(id)),
      field('Lifetime', between(m, 'Lifetime', { min: 0, max: 20, step: 0.1 }).lastElementChild as HTMLElement),
      group('Look', div('pair wide', img, chooser(v => put(m, { TextureContent: v }))), about, el('small', { textContent: 'Color over its life, on top of the image’s own' }), ...ramp(m, 'srgb'), ...curve(m, 'Size', { min: 0, tip: 'Size: half of the width, in pixels' }), ...curve(m, 'Transparency', { min: 0, max: 1, step: 0.05, glyph: '◐', tip: 'Transparency (0 = opaque, 1 = invisible)' }), ...curve(m, 'Squash', { min: -3, max: 3, step: 0.1, tip: 'Squash: over 0 is taller, under 0 is wider' }), field('Blend', num(m, 'Blend', { min: 0, max: 1, step: 0.05, tip: 'Blend: 0 covers what is behind it, 1 adds light to it' })), field('Brightness', num(m, 'Brightness', { min: 0, step: 0.1, tip: 'Brightness' })), field('LightInfluence', num(m, 'LightInfluence', { min: 0, max: 1, step: 0.05, tip: 'LightInfluence: only in a SurfaceGui or BillboardGui' })), field('ZIndex', num(m, 'ZIndex', { tip: 'ZIndex: higher is in front of the other emitters here' }))),
      group('Emission', field('EmissionMode', choice(m, 'EmissionMode', { BoundingBox: 'Bounding box' })), field('EmissionOffset', vec(m, 'EmissionOffset', { step: 0.05, tip: 'EmissionOffset: in shares of the element’s size' })), field('EmissionSpread', vec(m, 'EmissionSpread', { step: 0.05, tip: 'EmissionSpread: added to the area, in shares of the element’s size' })), field('EmissionAngle', num(m, 'EmissionAngle', { glyph: '°', tip: 'EmissionAngle: 0 is up, 90 is right' })), field('SpreadAngle', num(m, 'SpreadAngle', { glyph: '°', min: 0, max: 360, tip: 'SpreadAngle: 360 is every direction' }))),
      group('Motion', between(m, 'Speed', {}), field('Acceleration', vec(m, 'Acceleration', { step: 10, tip: 'Acceleration: Y over 0 falls' })), field('Drag', num(m, 'Drag', { step: 0.1, tip: 'Drag: how fast it slows down' })), between(m, 'Rotation', {}), between(m, 'RotSpeed', {}), field('TimeScale', num(m, 'TimeScale', { min: 0, max: 1, step: 0.05, tip: 'TimeScale: the speed of the whole effect' })), toggle(m, 'LockedToParent')),
      group('Flipbook', field('FlipbookLayout', choice(m, 'FlipbookLayout')), ...(layout === 'None' ? [] : [layout === 'Custom' && field('Columns, rows', num(m, 'FlipbookSizeX', { min: 1, glyph: 'X', tip: 'FlipbookSizeX' }), num(m, 'FlipbookSizeY', { min: 1, glyph: 'Y', tip: 'FlipbookSizeY' })), field('FlipbookMode', choice(m, 'FlipbookMode')), between(m, 'FlipbookFramerate', { min: 0 }), toggle(m, 'FlipbookStartRandom'), toggle(m, 'FlipbookBlendFrames')])))
}
export type { Kind }
setRefresh(() => { shape = ''; refresh() })
watch(show)
