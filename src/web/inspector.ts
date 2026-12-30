// The panel on the right: the properties of what is selected, under the names Roblox gives them.

import { flowOf, newId, type Edit } from '../core/edits.ts'
import { child, CLASSES, ENUMS, get, isGui, isImage, isText, type ColorSeq, type FontFace, type Kind, type Node, type NumberSeq, type UDim2, type Value, type Vec2 } from '../core/model.ts'
import { addModifier, setAll } from './actions.ts'
import { icon, iconButton } from './icons.ts'
import { assetOf, chooser, imageOf } from './images.ts'
import { ICON } from './layers.ts'
import { elementMenu } from './main.ts'
import { app, ask, chosen, commit, node, parent, preview, rewind, watch } from './state.ts'
import { $, el } from './ui.ts'
import { align, boxOf, imageUrl, kept, picture, restated } from './view.ts'

const panel = $('inspector')
/** Fields refresh in place; the panel is rebuilt only when it should hold other fields. */
let refreshers: (() => void)[] = [], shape = ''
let fonts: { family: string; name: string; weights: number[]; italic: boolean }[] = []
export const loadFonts = async () => { fonts = await ask('fonts'); shape = '' }

const mods = (n: Node) => (n.children ?? []).filter(c => !isGui(c))
function show() {
  const all = chosen(), n = all[0]
  const next = JSON.stringify([app.name, fonts.length, all.map(x => x.id), n && [mods(n).map(m => [m.id, m.class, seqLength(m), child(m, 'UIGradient')?.id]), parent(n.id!)?.id, flowOf(parent(n.id!))?.class, isImage(n) && get(n, 'ScaleType'), n.class === 'ScrollingFrame', isText(n) && [get(n, 'TextScaled'), get<any>(n, 'FontFace').family]]])
  if (next !== shape) { shape = next; refreshers = []; const top = panel.scrollTop; panel.replaceChildren(...(n ? build(all, n) : nothing())); panel.scrollTop = top }
  for (const r of refreshers) r()
}
const seqLength = (m: Node) => m.class === 'UIGradient' ? get<ColorSeq>(m, 'Color').length : 0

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
function section(title: string, kids: (HTMLElement | null | false)[], ...actions: HTMLElement[]) { return el('section', {}, el('h3', {}, el('span', { textContent: title }), ...actions), ...kids.filter((k): k is HTMLElement => !!k)) }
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
const num = (t: Target, k: string, o: Parameters<typeof number>[2] = {}) => number(() => get<number>(now(t), k), v => put(t, { [k]: v }), { whole: CLASSES[t.n.class]![k] === 'int', mixed: () => mixed(t, k), ...o })
const part = (t: Target, k: string, i: number, o: Parameters<typeof number>[2] = {}) => number(() => get<number[]>(now(t), k)[i]!, v => putPart(t, k, i, v), { mixed: () => mixed(t, k, i), ...o })
/** Clearness from 0 to 1, as Roblox has it. */
const clear = (t: Target, k: string) => num(t, k, { glyph: '◐', tip: `${k} (0 = opaque, 1 = invisible)`, min: 0, max: 1, step: 0.05 })
/** A share of the parent and pixels, side by side. */
const udim = (t: Target, k: string, at: number, glyph: string, name: string) => div('pair', part(t, k, at, { glyph, tip: `${name} Scale (fraction of parent)`, step: 0.01 }), part(t, k, at + 1, { glyph: 'px', tip: `${name} Offset (pixels)` }))
const vec = (t: Target, k: string, o: Parameters<typeof number>[2] = {}) => div('pair', part(t, k, 0, { glyph: 'X', tip: `${k} X`, ...o }), part(t, k, 1, { glyph: 'Y', tip: `${k} Y`, ...o }))

function choice(t: Target, k: string, names: Record<string, string> = {}) {
  const items = Object.keys(ENUMS[CLASSES[t.n.class]![k]!.slice(5)]!), s = el('select', { ariaLabel: k }, ...items.map(v => el('option', { value: v, textContent: names[v] ?? v })))
  s.onchange = () => put(t, { [k]: s.value }); refreshers.push(() => { s.value = mixed(t, k) ? '' : get<string>(now(t), k) }); return s
}
function segments(t: Target, k: string, items: [string, string, string][]) {
  const all = items.map(([v, i, tip]) => iconButton(i, tip, () => put(t, { [k]: v }))); refreshers.push(() => all.forEach((b, i) => { b.ariaPressed = String(!mixed(t, k) && get(now(t), k) === items[i]![0]) })); return div('segments', ...all)
}
function toggle(t: Target, k: string, name = k) { const c = el('input', { type: 'checkbox', onchange: () => put(t, { [k]: c.checked }) }); refreshers.push(() => { c.checked = get<boolean>(now(t), k); c.indeterminate = mixed(t, k) }); return el('label', { className: 'check', title: k }, c, el('span', { textContent: name })) }

function swatch(read: () => string, write: (v: string) => void, name: string, mix: () => boolean = () => false) {
  const c = el('input', { type: 'color', ariaLabel: name, title: name }), h = el('input', { type: 'text', spellcheck: false, maxLength: 7, ariaLabel: `${name}, as hex` })
  refreshers.push(() => { c.value = read(); if (document.activeElement !== h) { h.value = mix() ? '' : read().toUpperCase(); h.placeholder = mix() ? 'Mixed' : '' } })
  c.oninput = () => { rewind(); scrubbing = true; write(c.value); scrubbing = false }
  c.onchange = () => { const v = c.value; rewind(); write(v) }
  const save = () => { let v = h.value.trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map(x => x + x).join(''); if (/^#[0-9a-f]{6}$/i.test(v) && (mix() || v.toLowerCase() !== read().toLowerCase())) write(v.toLowerCase()); h.value = read().toUpperCase() }
  h.onblur = save; h.onkeydown = e => { if (e.key === 'Enter') { save(); h.select() } }; h.onfocus = () => h.select()
  return div('swatch', c, h)
}
const color = (t: Target, k: string) => swatch(() => get<string>(now(t), k), v => put(t, { [k]: v }), k, () => mixed(t, k))
function text(t: Target, k: string, long = false) {
  const i = long ? el('textarea', { rows: 2, spellcheck: false }) : el('input', { type: 'text', spellcheck: false, autocomplete: 'off' }); i.ariaLabel = k
  refreshers.push(() => { if (document.activeElement !== i) { i.value = mixed(t, k) ? '' : get<string>(now(t), k); i.placeholder = mixed(t, k) ? 'Mixed' : '' } })
  const save = () => { if (mixed(t, k) ? i.value : i.value !== get(now(t), k)) put(t, { [k]: i.value }) }
  i.onblur = save; i.onkeydown = e => { const k = e as KeyboardEvent; if (k.key === 'Enter' && (!long || k.metaKey || k.ctrlKey)) { k.preventDefault(); i.blur() } }; return i
}

// MARK: the panel

const nothing = () => [el('h2', {}, el('span', { textContent: 'Nothing selected' })), el('section', {}, el('p', { className: 'about', textContent: 'Click something on the canvas or in the list to change it. Double-click goes one level in.' }))]
function build(all: Node[], n: Node): HTMLElement[] {
  const t: Target = { n, ids: all.map(x => x.id!) }, one = all.length === 1, every = (f: (n: Node) => boolean) => all.every(f), name = el('span', { textContent: one ? n.name ?? n.class : `${all.length} selected` }), more = iconButton('more_horiz', 'More', () => elementMenu(more))
  if (one) refreshers.push(() => { name.textContent = now(t).name ?? n.class })
  const head: HTMLElement = el('h2', {}, icon(ICON[n.class] ?? 'dashboard'), name, el('small', { textContent: one ? n.class : '' }), more)
  if (n.class === 'ScreenGui') return [head, section('ScreenGui', [field('ScreenInsets', choice(t, 'ScreenInsets')), field('DisplayOrder', num(t, 'DisplayOrder', { tip: 'Higher is in front' })), toggle(t, 'Enabled'), toggle(t, 'ResetOnSpawn')]), ...(one ? modifiers(t) : [])]
  if (!every(isGui)) return [head]
  const flow = flowOf(parent(n.id!)), out = [head]
  const say = (what: 'Position' | 'Size', how: 'offset' | 'scale') => () => commit(t.ids.flatMap(id => { const v = restated(id, what, how); return v ? [{ op: 'set' as const, id, props: { [what]: v } }] : [] }))
  const unit = (what: 'Position' | 'Size') => { const s = el('button', { type: 'button', className: 'unit', textContent: 'Scale', title: `Convert ${what} to Scale`, onclick: say(what, 'scale') }), p = el('button', { type: 'button', className: 'unit', textContent: 'Offset', title: `Convert ${what} to Offset`, onclick: say(what, 'offset') }); return [s, p] }
  if (!flow) out.push(section('Position', [
    div('aligns', ...([['x', 0, 'align_horizontal_left', 'Left'], ['x', 0.5, 'align_horizontal_center', 'Middle'], ['x', 1, 'align_horizontal_right', 'Right'], ['y', 0, 'align_vertical_top', 'Top'], ['y', 0.5, 'align_vertical_center', 'Center'], ['y', 1, 'align_vertical_bottom', 'Bottom']] as const).map(([k, f, i, tip]) => iconButton(i, `Align ${tip.toLowerCase()}`, () => align(k, f)))),
    udim(t, 'Position', 0, 'X', 'X'), udim(t, 'Position', 2, 'Y', 'Y'), field('AnchorPoint', anchor(t), vec(t, 'AnchorPoint', { step: 0.1 })),
  ], ...unit('Position')))
  const grid = flow?.class === 'UIGridLayout'
  out.push(section('Size', grid ? [el('p', { className: 'about', textContent: 'Set by the parent UIGridLayout (CellSize).' })] : [udim(t, 'Size', 0, 'W', 'Width'), udim(t, 'Size', 2, 'H', 'Height'), field('AutomaticSize', choice(t, 'AutomaticSize'))], ...(grid ? [] : unit('Size'))))
  out.push(section('Layout & visibility', [flow ? field('LayoutOrder', num(t, 'LayoutOrder', { tip: 'LayoutOrder' })) : null, field('Rotation', num(t, 'Rotation', { glyph: '°', tip: 'Rotation' })), field('ZIndex', num(t, 'ZIndex', { tip: 'ZIndex: higher is in front of its siblings' })), toggle(t, 'Visible'), toggle(t, 'ClipsDescendants')]))
  if (every(isText)) out.push(typed(t))
  if (every(isImage)) out.push(pictured(t))
  out.push(section('Background', [field('Color', color(t, 'BackgroundColor3')), field('Transparency', clear(t, 'BackgroundTransparency'))]))
  if (every(x => x.class === 'CanvasGroup')) out.push(section('CanvasGroup', [field('GroupTransparency', clear(t, 'GroupTransparency')), field('GroupColor3', color(t, 'GroupColor3'))]))
  if (every(x => x.class === 'ScrollingFrame')) out.push(section('Scrolling', [
    field('ScrollingDirection', choice(t, 'ScrollingDirection')), field('AutomaticCanvasSize', choice(t, 'AutomaticCanvasSize')),
    el('small', { textContent: 'CanvasSize (scale is relative to the parent)' }), udim(t, 'CanvasSize', 0, 'W', 'Canvas width'), udim(t, 'CanvasSize', 2, 'H', 'Canvas height'), field('CanvasPosition', vec(t, 'CanvasPosition', { min: 0 })),
    field('ScrollBarThickness', num(t, 'ScrollBarThickness', { min: 0, tip: 'ScrollBarThickness' })), field('ScrollBarImageColor3', color(t, 'ScrollBarImageColor3')), field('VerticalScrollBarInset', choice(t, 'VerticalScrollBarInset')),
  ]))
  if (every(x => 'AutoButtonColor' in CLASSES[x.class]!)) out.push(section('Button', [toggle(t, 'AutoButtonColor')]))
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
  const face = () => get<any>(now(t), 'FontFace') as FontFace, of = (f: string) => fonts.find(x => x.family === f)
  const fam = el('select', { ariaLabel: 'Font' }), wt = el('select', { ariaLabel: 'Weight' }), W: Record<number, string> = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Heavy' }
  fam.append(...fonts.map(f => el('option', { value: f.family, textContent: f.name }))); if (!of(face().family)) fam.append(el('option', { value: face().family, textContent: face().family }))
  const weights = of(face().family)?.weights ?? [400]; wt.append(...weights.map(w => el('option', { value: String(w), textContent: W[w] ?? String(w) })))
  fam.onchange = () => { const w = of(fam.value)?.weights ?? [400], want = face().weight ?? 400; put(t, { FontFace: { family: fam.value, weight: w.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a) } }) }
  wt.onchange = () => put(t, { FontFace: { ...face(), weight: Number(wt.value) } })
  refreshers.push(() => { fam.value = mixed(t, 'FontFace') ? '' : face().family; const w = face().weight ?? 400; wt.value = String(weights.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a)) })
  const scaled = get(t.n, 'TextScaled')
  return section('Text', [text(t, 'Text', true), t.n.class === 'TextBox' && field('PlaceholderText', text(t, 'PlaceholderText')), fam, div('pair', wt, num(t, 'TextSize', { glyph: 'px', tip: scaled ? 'TextSize: ignored while TextScaled is on' : 'TextSize', min: 1, max: 200 })),
    field('Color', color(t, 'TextColor3')), t.n.class === 'TextBox' && field('PlaceholderColor3', color(t, 'PlaceholderColor3')), field('Transparency', clear(t, 'TextTransparency')),
    div('pair', segments(t, 'TextXAlignment', [['Left', 'format_align_left', 'Left'], ['Center', 'format_align_center', 'Center'], ['Right', 'format_align_right', 'Right']]), segments(t, 'TextYAlignment', [['Top', 'align_vertical_top', 'Top'], ['Center', 'align_vertical_center', 'Middle'], ['Bottom', 'align_vertical_bottom', 'Bottom']])),
    toggle(t, 'TextWrapped'), toggle(t, 'TextScaled'), field('TextTruncate', choice(t, 'TextTruncate')), field('LineHeight', num(t, 'LineHeight', { min: 1, max: 3, step: 0.05 }))])
}
function pictured(t: Target) {
  const about = el('small'), i = text(t, 'Image')
  refreshers.push(() => { const v = get<string>(now(t), 'Image'), p = picture(v), own = imageOf(v); about.textContent = !v ? 'Choose an image, or paste an asset ID.' : own ? `${own.name}, ${own.w} × ${own.h}. ${assetOf(own.id) ? 'On Roblox.' : 'Uploaded to Roblox when you export.'}` : !imageUrl(v) ? 'This is not an asset ID, so Studio may not find it.' : v.startsWith('rbxasset://') ? p ? `${p.naturalWidth} × ${p.naturalHeight}` : 'Not found in Studio' : 'Shown here from a small preview; Studio has the full one.' })
  // A bare number is what people have on hand.
  i.onblur = () => { const v = i.value.trim(), u = /^\d+$/.test(v) ? `rbxassetid://${v}` : v; if (u !== get(now(t), 'Image') && !(mixed(t, 'Image') && !u)) put(t, { Image: u }); i.value = u }
  const how = get(t.n, 'ScaleType')
  return section('Image', [div('pair wide', i, chooser(v => put(t, { Image: v }))), about, field('ScaleType', choice(t, 'ScaleType')), ...(how === 'Slice' ? [el('small', { textContent: 'SliceCenter (source image pixels)' }), div('pair', part(t, 'SliceCenter', 0, { glyph: 'L', min: 0 }), part(t, 'SliceCenter', 1, { glyph: 'T', min: 0 })), div('pair', part(t, 'SliceCenter', 2, { glyph: 'R', min: 0 }), part(t, 'SliceCenter', 3, { glyph: 'B', min: 0 })), field('SliceScale', num(t, 'SliceScale', { min: 0, step: 0.05 }))] : how === 'Tile' ? [udim(t, 'TileSize', 0, 'W', 'Tile width'), udim(t, 'TileSize', 2, 'H', 'Tile height')] : []), field('ImageColor3', color(t, 'ImageColor3')), field('Transparency', clear(t, 'ImageTransparency'))])
}

// MARK: what changes an element from inside it

function modifiers(t: Target): HTMLElement[] {
  const n = t.n, text_ = isText(n), screen = n.class === 'ScreenGui', kids = !text_ && !isImage(n), out: HTMLElement[] = []
  const minus = (m: Node, tip: string) => iconButton('remove', tip, () => commit([{ op: 'delete', id: m.id! }])), plus = (tip: string, run: () => void) => iconButton('add', tip, run)
  const mod = (cls: string, title: string, props: Record<string, Value>, fields: (m: Target) => (HTMLElement | null | false)[]) => { const m = child(n, cls); out.push(m ? section(title, fields({ n: m, ids: [m.id!] }), minus(m, `Remove ${title}`)) : section(title, [], plus(`Add ${title}`, () => { if (!child(now(t), cls)) addModifier(now(t), cls, props) }))) }
  if (flowOf(n) || kids) layoutOf(t, out, minus, plus)
  if (!screen && flowOf(parent(n.id!))?.class === 'UIListLayout') mod('UIFlexItem', 'UIFlexItem', { FlexMode: 'Fill' }, m => [field('FlexMode', choice(m, 'FlexMode'))])
  mod('UIPadding', 'UIPadding', { PaddingLeft: [0, 12], PaddingRight: [0, 12], PaddingTop: [0, 12], PaddingBottom: [0, 12] }, m => ([['PaddingLeft', 'L', 'Left'], ['PaddingRight', 'R', 'Right'], ['PaddingTop', 'T', 'Top'], ['PaddingBottom', 'B', 'Bottom']] as const).map(([k, g, name]) => udim(m, k, 0, g, name)))
  if (!screen) {
    mod('UICorner', 'UICorner', { CornerRadius: [0, 12] }, m => [udim(m, 'CornerRadius', 0, 'R', 'Corner')])
    const strokes = mods(n).filter(m => m.class === 'UIStroke')
    out.push(section('UIStroke', strokes.flatMap(s => { const m: Target = { n: s, ids: [s.id!] }, g = child(s, 'UIGradient'); return [div('stroke', div('pair', color(m, 'Color'), num(m, 'Thickness', { glyph: 'px', tip: 'Thickness', min: 0, max: 100, step: 0.5 })), div('pair', clear(m, 'Transparency'), choice(m, 'LineJoinMode')), text_ && choice(m, 'ApplyStrokeMode', { Contextual: 'Contextual (text)', Border: 'Border' }), g && el('small', { textContent: 'Has its own UIGradient' }), el('button', { type: 'button', className: 'link', textContent: 'Remove UIStroke', onclick: () => commit([{ op: 'delete', id: s.id! }]) }))] }), plus('Add UIStroke', () => addModifier(n, 'UIStroke', { Color: '#ffffff', Thickness: 2, ...(text_ && strokes.length ? { ApplyStrokeMode: 'Border' } : {}) }))))
    mod('UIGradient', 'UIGradient', { Color: [[0, '#ffffff'], [1, '#8a93b8']], Rotation: 90 }, m => gradient(m))
    mod('UIAspectRatioConstraint', 'UIAspectRatioConstraint', { AspectRatio: 1 }, m => [field('AspectRatio', num(m, 'AspectRatio', { min: 0.01, step: 0.05, tip: 'Width ÷ height' })), field('AspectType', choice(m, 'AspectType')), field('DominantAxis', choice(m, 'DominantAxis'))])
    mod('UISizeConstraint', 'UISizeConstraint', {}, m => [field('MinSize', vec(m, 'MinSize', { min: 0 })), field('MaxSize', vec(m, 'MaxSize', { min: 0 }))])
    if (text_) mod('UITextSizeConstraint', 'UITextSizeConstraint', { MaxTextSize: 32 }, m => [div('pair', num(m, 'MinTextSize', { glyph: '≥', tip: 'MinTextSize', min: 1, max: 100 }), num(m, 'MaxTextSize', { glyph: '≤', tip: 'MaxTextSize', min: 1, max: 100 }))])
  }
  mod('UIScale', 'UIScale', { Scale: 1 }, m => [field('Scale', num(m, 'Scale', { min: 0.01, step: 0.05, glyph: '×' }))])
  return out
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
function gradient(m: Target) {
  const stops = () => get<ColorSeq>(now(m), 'Color'), alphas = () => get<NumberSeq>(now(m), 'Transparency'), bar = div('ramp')
  refreshers.push(() => { bar.style.background = `linear-gradient(in srgb-linear 90deg, ${stops().map(([p, c]) => `${c} ${p * 100}%`).join(', ')})` })
  const set = (f: (s: ColorSeq) => void) => { const s = structuredClone(stops()) as ColorSeq; f(s); s.sort((a, b) => a[0] - b[0]); put(m, { Color: s }) }
  const rows = stops().map((_, i) => { const end = i === 0 || i === stops().length - 1, at = end ? el('small', { textContent: i ? 'End' : 'Start' }) : number(() => (stops()[i]?.[0] ?? 0) * 100, v => { const s = stops(); set(x => { x[i]![0] = Math.max(s[i - 1]![0] + 0.001, Math.min(s[i + 1]![0] - 0.001, v / 100)) }) }, { glyph: '%', tip: 'Where along it', min: 0, max: 100 })
    return div('stop', at, swatch(() => stops()[i]?.[1] ?? '#ffffff', v => set(s => { s[i]![1] = v }), `Color ${i + 1}`), end ? null : iconButton('remove', 'Remove color stop', () => set(s => { s.splice(i, 1) }))) })
  const fade = (last: boolean) => number(() => (last ? alphas().at(-1) : alphas()[0])![1], v => { const s = structuredClone(alphas()) as NumberSeq; s[last ? s.length - 1 : 0]![1] = v; put(m, { Transparency: s }) }, { glyph: '◐', tip: last ? 'Transparency at the end' : 'Transparency at the start', min: 0, max: 1, step: 0.05 })
  return [bar, ...rows, stops().length < 10 ? el('button', { type: 'button', className: 'link', textContent: 'Add color stop', onclick: () => set(s => { let g = 0; s.forEach((x, i) => { if (i && x[0] - s[i - 1]![0] > s[g + 1]![0] - s[g]![0]) g = i - 1 }); s.splice(g + 1, 0, [(s[g]![0] + s[g + 1]![0]) / 2, s[g]![1]]) }) }) : null, field('Rotation', num(m, 'Rotation', { glyph: '°' })), field('Transparency', fade(false), fade(true)), field('Offset', vec(m, 'Offset', { step: 0.05 })), el('small', { textContent: 'Multiplies with the element’s color; use white to see it as is.' })]
}
export type { Kind }
watch(show)
