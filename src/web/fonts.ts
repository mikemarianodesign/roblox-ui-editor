// The font picker: every family drawn in itself, found by name or kind, and tried on the canvas before it is chosen.

import { fontName, KINDS, nearest, type Family, type FontKind } from '../core/fonts.ts'
import { face, loadFont } from '../render/fonts.ts'
import { icon } from './icons.ts'
import { app, ask } from './state.ts'
import { el, size, topmost } from './ui.ts'

export let families: Family[] = []
export const loadFamilies = async () => { if (!families.length) families = await ask('fonts') }
export const familyNamed = (family: string) => families.find(f => f.family === family)
const weightNames: Record<number, string> = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Heavy' }

/** The weights to choose from. One that the family lacks stays there while it is set: the engine then uses 400 or 700, or makes a bold. */
export const weightOptions = (family: string, now: number) => { const has = familyNamed(family)?.weights ?? [now]; return [...new Set([...has, now])].sort((a, b) => a - b).map(w => el('option', { value: String(w), textContent: `${weightNames[w] ?? w}${has.includes(w) ? '' : ' (not in this font)'}` })) }

/** Above this a name is only drawn in its font once it is picked: those hold tens of thousands of characters. */
const BIG = 1500
/** Draw some text in its own font, when that has come. */
async function inItself(e: HTMLElement, f: Family) { const x = { family: f.family, weight: nearest(f.weights) }; try { await loadFont(x) } catch { return } e.style.fontFamily = `"${face(x).css}"` }

/** What the file uses, so it is found again without looking. */
function used(): Set<string> { const out = new Set<string>(); JSON.stringify(app.doc, (_, v) => { if (v && typeof v === 'object' && typeof v.family === 'string') out.add(v.family); return v }); return out }

interface Choice { now: () => string | null; pick: (f: Family) => void; /** Show it for a moment; null takes it away. */ attempt?: (f: Family | null) => void }
export function fontButton(c: Choice): { button: HTMLButtonElement; fill: () => void } {
  const name = el('span'), button: HTMLButtonElement = el('button', { type: 'button', className: 'fontname', ariaLabel: 'Font', ariaHasPopup: 'listbox', onclick: () => open(button, c) }, name, icon('keyboard_arrow_down')); let shown: string | null | undefined
  return { button, fill: () => { const v = c.now(); if (v === shown) return; shown = v; name.textContent = v === null ? 'Mixed' : familyNamed(v)?.name ?? fontName(v); name.style.fontFamily = ''; const f = v === null ? undefined : familyNamed(v); if (f) void inItself(name, f) } }
}

let kind: FontKind | null = null, close: (() => void) | null = null
function open(under: HTMLElement, c: Choice) {
  if (close) return close()
  const find = el('input', { type: 'search', placeholder: 'Find a font', ariaLabel: 'Find a font', autocomplete: 'off', spellcheck: false }), list = el('div', { className: 'fontlist', role: 'listbox', ariaLabel: 'Fonts' }), kinds = el('div', { className: 'fontkinds' }), box = el('div', { className: 'fonts' }, find, kinds, list)
  const current = c.now(), have = used(), rows = new Map<HTMLElement, Family>(); let at: HTMLElement | null = null, timer = 0, tried = false
  const look = new IntersectionObserver(all => { for (const x of all) if (x.isIntersecting) { look.unobserve(x.target); const f = rows.get(x.target as HTMLElement)!; void inItself(x.target.firstElementChild as HTMLElement, f) } }, { root: list, rootMargin: '120px' })
  const untry = () => { clearTimeout(timer); if (tried) { tried = false; c.attempt?.(null) } }
  const go = (row: HTMLElement | null, show = true) => {
    if (row === at) return; at?.classList.remove('at'); at = row; untry(); if (!row) return find.removeAttribute('aria-activedescendant')
    row.classList.add('at'); find.setAttribute('aria-activedescendant', row.id); const f = rows.get(row)!; if (show) row.scrollIntoView({ block: 'nearest' })
    if (c.attempt && f.family !== current && (f.kb ?? 0) < BIG) timer = window.setTimeout(async () => { try { await loadFont({ family: f.family, weight: nearest(f.weights) }) } catch { return } if (at === row && box.isConnected) { tried = true; c.attempt!(f) } }, 180)
  }
  const take = (row: HTMLElement) => { const f = rows.get(row)!; shut(); c.pick(f) }
  const fill = () => {
    go(null); look.disconnect(); rows.clear(); let n = 0
    const words = find.value.toLowerCase().split(/\s+/).filter(Boolean), fits = families.filter(f => (!kind || f.kind === kind) && words.every(w => `${f.name} ${f.kind}`.toLowerCase().includes(w)))
    const row = (f: Family) => {
      const big = (f.kb ?? 0) >= BIG, r = el('div', { id: `font${n++}`, role: 'option', ariaSelected: String(f.family === current) }, el('span', { textContent: f.name }), ...(big ? [el('small', { textContent: size(f.kb! * 1000), title: 'Downloaded when you pick it' })] : []), ...(f.family === current ? [icon('check')] : []))
      r.onpointermove = () => go(r, false); r.onclick = () => take(r); rows.set(r, f); if (!big) look.observe(r); return r
    }
    const part = (title: string, of: Family[]) => of.length ? [el('h4', { textContent: title }), ...of.map(row)] : []
    list.replaceChildren(...part('In this file', words.length ? [] : fits.filter(f => have.has(f.family))), ...part('Studio', fits.filter(f => f.from === 'Studio')), ...part('Creator Store', fits.filter(f => f.from === 'Creator Store')))
    if (!rows.size) list.append(el('p', { textContent: 'No font has that name.' })); list.scrollTop = 0
    if (words.length) go([...rows.keys()][0] ?? null)
    kinds.replaceChildren(...[null, ...KINDS].map(k => el('button', { type: 'button', textContent: k ?? 'All', ariaPressed: String(k === kind), onclick: () => { kind = k; fill(); find.focus() } })))
  }
  const away = (e: Event) => { const t = e.target as globalThis.Node; if (!box.contains(t) && !under.contains(t)) shut() }
  const shut = () => { untry(); look.disconnect(); box.remove(); removeEventListener('pointerdown', away, true); close = null; under.ariaExpanded = 'false' }
  find.oninput = fill; list.onpointerleave = () => go(null)
  box.onkeydown = e => {
    e.stopPropagation(); const all = [...rows.keys()], i = at ? all.indexOf(at) : -1
    if (e.key === 'Escape') { e.preventDefault(); shut(); under.focus() } else if (e.key === 'Tab') shut()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); go(all[e.key === 'ArrowDown' ? Math.min(all.length - 1, i + 1) : Math.max(0, i - 1)] ?? null) }
    else if (e.key === 'Enter') { e.preventDefault(); if (at) { take(at); under.focus() } }
  }
  ;(topmost() ?? document.body).append(box); close = shut; under.ariaExpanded = 'true'; fill()
  const r = under.getBoundingClientRect(), s = box.getBoundingClientRect()
  box.style.left = Math.max(8, Math.min(r.right - s.width, innerWidth - s.width - 8)) + 'px'; box.style.top = Math.max(8, r.bottom + 4 + s.height < innerHeight - 8 ? r.bottom + 4 : Math.min(r.top - 4 - s.height, innerHeight - 8 - s.height)) + 'px'
  addEventListener('pointerdown', away, true); find.focus()
}
