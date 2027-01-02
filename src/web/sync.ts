// Sending the file to Roblox: as instances or as code, into an open Studio, a place or a folder.

import { slim } from '../core/components.ts'
import { fontName } from '../core/fonts.ts'
import type { Done, Trouble } from '../core/sync.ts'
import { isToken, type Value } from '../core/model.ts'
import type { Change } from '../core/studio.ts'
import type { LiveAnswer, Look, State } from '../server/sync.ts'
import type { Open } from '../server/studio.ts'
import type { Target, Views, Written } from '../server/views.ts'
import { WAYS, type Way } from '../core/views.ts'
import { ready } from './images.ts'
import { settings } from './settings.ts'
import { leafOf, projectOf } from '../core/names.ts'
import { app, ask, settled } from './state.ts'
import { tick } from './steps.ts'
import { $, ago, attempt, button, el, toast } from './ui.ts'

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`
export const troubles = (t: Trouble): string[] => [
  ...(t.stale ? ['This place is older than the last sync. Someone may have gone back to an earlier version, or removed the screens. Syncing saves on top of what Roblox has now.'] : []),
  ...(t.replace.length ? [`${t.replace.map(n => `“${n}”`).join(', ')} in StarterGui did not come from this file. Syncing replaces ${t.replace.length === 1 ? 'it' : 'them'}, and keeps the scripts in ${t.replace.length === 1 ? 'it' : 'them'}.`] : []),
  ...(t.lost.length ? [`Added in Studio to elements this file does not have any more, so syncing deletes: ${t.lost.join(', ')}.`] : []),
  ...(t.sounds ? [`${t.sounds === 'own' ? 'This place has its own RbxCharacterSounds in StarterPlayerScripts.' : 'If this place has its own RbxCharacterSounds in StarterPlayerScripts, copy it first.'} Roblox puts its default script in its place whenever a place is saved from outside Studio. Other scripts are not affected.${t.sounds === 'unsure' ? ' This is asked once for each place.' : ''}`] : []),
]
export const said = (d: Done & { ok: true }, name: string, publish: boolean) => `${publish ? 'Published to' : 'Saved in'} “${name}”: ${[d.added.length ? `${d.added.join(', ')} added` : '', d.updated.length ? `${d.updated.join(', ')} updated` : ''].filter(Boolean).join(', ')}${d.kept ? `. Kept ${some(d.kept, 'thing')} added in Studio` : ''}${d.left.length ? `. Not in this file any more, but still in the place: ${d.left.join(', ')}` : ''}`

/** What sending to an open Studio would cost. */
const over = (t: Trouble & { changes?: Change[]; unknown?: string[] }): string[] => [
  ...(t.changes?.length ? [`${some(t.changes.length, 'change')} made in Studio will be replaced with what this file has: ${t.changes.slice(0, 6).map(c => `${c.who.split(' › ').slice(-2).join(' › ')} ${c.what}`).join(', ')}${t.changes.length > 6 ? ` and ${t.changes.length - 6} more` : ''}.`] : []),
  ...(t.unknown?.length ? [`${t.unknown.join(', ')} was last synced before the editor kept track of what it sent, so it can’t tell whether properties were changed in Studio since. Any that were are replaced.`] : []),
  ...troubles({ ...t, stale: false }).map(x => x.replace(/\bSyncing\b/g, 'Sending').replace(/\bsyncing\b/g, 'sending')), 'One undo in Studio takes it back.']
const words = (v: Value | 'default' | undefined): string => v === undefined ? 'not set' : isToken(v) ? v.token : Array.isArray(v) ? v.length > 4 || Array.isArray(v[0]) ? `${v.length} stops` : v.length === 4 && typeof v[0] === 'number' ? `{${v[0]}, ${v[1]}}, {${v[2]}, ${v[3]}}` : v.join(', ') : typeof v === 'object' ? `${fontName(v.family)}${v.weight ? ` ${v.weight}` : ''}${v.italic ? ' Italic' : ''}` : String(v) === '' ? 'none' : String(v).length > 60 ? `${String(v).slice(0, 58)}…` : String(v)
const chip = (v: Value | 'default' | undefined) => { const s = el('span', { textContent: words(v) }); if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) { const i = el('i'); i.style.background = v; s.prepend(i) } return s }

const shut = (d: HTMLDialogElement) => { if (d.contains($('toast'))) $('stage').append($('toast')); d.remove() }
function question(title: string, lines: string[], yes: string, bad = false, drop?: AbortSignal): Promise<boolean> {
  return new Promise(resolve => {
    const d = el('dialog'); let ok = false
    d.append(el('h2', { textContent: title }), ...lines.map(l => el('p', { textContent: l })), el('menu', {}, button('Cancel', '', () => d.close()), el('button', { type: 'button', className: bad ? 'danger' : 'primary', textContent: yes, onclick: () => { ok = true; d.close() } })))
    const gone = () => d.close(); drop?.addEventListener('abort', gone); d.onclose = () => { drop?.removeEventListener('abort', gone); shut(d); resolve(ok) }; document.body.append(d); d.showModal()
  })
}
/** What writing over the views that are there would cost. */
const costs = (a: { name: string; why: string[] }[]) => a.flatMap(x => x.why.map(w => `${x.name}: ${w}.`))
const again = (r?: 'place' | 'folder' | 'open') => r ? [`If you agree, agents won’t ask again for this ${r === 'folder' ? 'folder' : 'place'}${r === 'open' ? ' while it is open' : ''}, unless something would be added to the game or lost. You can change that in Settings.`] : []
/** An agent wants to sync. */
export const approveSync = (m: { file: string; to: 'studio' | 'place' | 'views'; where: string; trouble?: Trouble & { unknown?: string[] }; costs?: { name: string; why: string[] }[]; /** A yes counts from now on, for what this is. */ remember?: 'place' | 'folder' | 'open' }, drop: AbortSignal) => m.to === 'views' ? m.costs ? question(`Write “${m.file}” anyway?`, costs(m.costs), 'Write anyway', true, drop) : question('Your agent wants to write views', [`It writes the screens of “${m.file}” for ${m.where}. Your own code is not touched.`, ...again(m.remember)], 'Write', false, drop) : m.to === 'studio' ? question(`Send “${m.file}” to “${m.where}” anyway?`, over(m.trouble!), 'Send anyway', true, drop) : m.trouble
  ? question(`Sync “${m.file}” anyway?`, troubles(m.trouble), 'Sync anyway', true, drop)
  : question('Your agent wants to sync to Roblox', [`It saves “${m.file}” in the place “${m.where}”. Players don’t see it until you publish the place.`, ...again(m.remember)], 'Sync', false, drop)

type As = 'Instances' | Way
type To = 'studio' | 'place' | 'folder'
const AS: [As, string][] = [['Instances', 'Roblox instances'], ...WAYS.map(w => [w, w] as [As, string])]
const SAY: Record<As, string> = { Instances: 'Ready-made screens, in StarterGui.', React: 'Code for a game that uses React.', Vide: 'Code for a game that uses Vide.', Fusion: 'Code for a game that uses Fusion.', Facet: 'Native elements, to use in a game with Facet.' }
const and = (a: string[]) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`

/** What to send and where it goes are two choices. All that follows from them is said in a line or two, and there is one button. */
export async function sync() {
  if (document.querySelector('dialog.sync')) return
  const file = app.name, home = projectOf(file) ?? file, d = el('dialog', { className: 'sync' }), form = el('fieldset'), acts = el('menu'), seen = `rbxui.studio.${home}`, kept = `rbxui.sync.${home}`
  let as: As = 'Instances', to: To = 'studio', busy = false, studios: Open[] = [], studio = '', lack = '', look: Look | null = null, v: Views | null = null, cloud: { s: State; k: any } | null = null, open = false
  try { const was = JSON.parse(localStorage.getItem(kept) ?? '{}'); if (AS.some(([a]) => a === was.as)) as = was.as; if (['studio', 'place', 'folder'].includes(was.to)) to = was.to } catch { /* nothing chosen yet */ }
  const fits = () => { if (as === 'Instances' ? to === 'folder' : to === 'place') to = 'studio' }, here = () => studios.find(s => s.id === studio); fits()

  // MARK: what is there
  const find = async () => {
    lack = ''; try { studios = (await ask<{ studios: Open[] }>('studios', {})).studios } catch (e) { studios = []; lack = (e as Error).message }
    if (!here()) studio = (studios.find(s => s.name === localStorage.getItem(seen)) ?? studios[0])?.id ?? ''
  }
  const load = async (more: object = {}) => {
    look = v = cloud = null; await find()
    if (as !== 'Instances') v = await ask<Views>('views', { name: file, to: { way: as, to, ...more }, studio })
    else if (to === 'studio') look = here() && !here()!.playing ? await ask<Look>('studiolook', { name: file, studio }) : null
    else { const [s, k] = await Promise.all([ask<State>(`sync?name=${encodeURIComponent(file)}`), ask('settings')]); cloud = { s, k: k.roblox } }
  }
  /** One thing at a time. What is shown is looked up again after it, unless it says what there is now. */
  const run = (say: string, f: () => Promise<unknown>, after = true) => attempt(async () => {
    if (busy) return; busy = true; toast(say, true); form.disabled = true; for (const b of acts.querySelectorAll<HTMLButtonElement>('.go')) b.disabled = true; const at = (document.activeElement as HTMLElement | null)?.ariaLabel
    try { await f(); if (after) await load() } catch (e) { if (after && d.isConnected) await load().catch(() => {}); throw e } finally { busy = false; form.disabled = false; if (d.isConnected) { paint(); if (at) form.querySelector<HTMLElement>(`[aria-label="${CSS.escape(at)}"]`)?.focus() } }
  })
  const check = (more: object = {}) => run('Checking…', async () => { await load(more); $('toast').hidden = true }, false)
  const pick = (f: () => void) => { f(); fits(); localStorage.setItem(kept, JSON.stringify({ as, to })); paint(false); void check() }

  // MARK: sending
  const place = (publish: boolean, name: string) => attempt(async () => {
    await settled(); if (!await ready(app.doc)) return
    if (publish && !await question(`Publish “${name}”?`, ['Players get the place as it is on Roblox now, with these screens in it. That includes anything else saved there and not yet published.'], 'Publish')) return
    const go = (anyway: boolean) => run(publish ? 'Publishing to the place…' : 'Saving in the place…', async () => {
      const r = await ask<{ done: Done & { ok: true } } | { trouble: Trouble }>('syncplace', { name: file, publish, anyway })
      if ('done' in r) toast(said(r.done, name, publish), r.done.left.length > 0); else { $('toast').hidden = true; again = r.trouble }
    })
    let again = null as Trouble | null; await go(false)
    if (again) { const mild = again.sounds === 'unsure' && !again.stale && !again.replace.length && !again.lost.length; if (await question(mild ? `First sync to “${name}”` : 'Sync anyway?', troubles(again), mild ? 'Sync' : 'Sync anyway', !mild)) await go(true) }
  })
  const send = () => attempt(async () => {
    await settled(); const images = await ready(app.doc, true); if (!images) return
    const name = here()!.name; let trouble = null as (Trouble & { changes: Change[]; unknown: string[] }) | null
    const go = (anyway: boolean) => run('Sending to Studio…', async () => {
      const r = await ask<LiveAnswer>('studiosend', { name: file, anyway, studio, without: images === 'without' }); if ('trouble' in r) { $('toast').hidden = true; trouble = r.trouble; return }
      trouble = null; tick('studio'); localStorage.setItem(seen, name); const { done } = r; toast(`${said(done, name, false).replace('Saved in', 'Sent to')}${r.views ? `. The script that showed them with ${r.views} is gone` : ''}`, done.left.length > 0)
      // Not read again: that would put a step of its own before this one in Studio's undo.
      look = { ...(look?.views && !r.views ? { views: look.views } : {}), studio: here()!, screens: app.doc.screens.map(s => ({ screen: s.id!, name: s.name ?? 'ScreenGui', there: true, unknown: false })), same: true, changes: [] }
    }, false)
    await go(false); if (trouble && await question(trouble.changes.length ? 'Replace the changes made in Studio?' : 'Send anyway?', over(trouble), trouble.changes.length ? 'Replace them' : 'Send anyway', true)) await go(true)
  })
  const bring = (keys: string[], from: 'studiobring' | 'bringviews' = 'studiobring') => run('Bringing in changes…', async () => {
    await settled(); const r = await ask<{ brought: Change[]; left: Change[] }>(from, { name: file, keys, studio }); toast(`Brought in ${some(r.brought.length, 'change')}. Undo takes ${r.brought.length === 1 ? 'it' : 'them'} back.`)
  })
  const write = (on: string[], starter: boolean, replace: boolean) => attempt(async () => {
    await settled(); const images = await ready(slim(app.doc, app.doc.screens.filter(s => on.includes(s.id!))), true); if (!images) return; let cost = null as { name: string; why: string[] }[] | null
    const go = (anyway: boolean) => run('Sending…', async () => {
      const r = await ask<{ written: string[]; where: string; added?: string; starter?: string; replaced?: string[] } | { ask: { name: string; why: string[] }[] }>('sendviews', { name: file, anyway, without: images === 'without', starter, replace, studio })
      if ('ask' in r) { $('toast').hidden = true; cost = r.ask; return }
      cost = null; if (to === 'studio' && here()) localStorage.setItem(seen, here()!.name)
      toast([r.written.length ? `Sent ${some(r.written.filter(f => f !== 'Runtime.luau').length, 'screen')}` : '', r.added ? `Added ${r.added}` : '', r.replaced ? `Took ${some(r.replaced.length, 'screen')} out of StarterGui` : '', r.starter ? 'Press Play to see them' : ''].filter(Boolean).join('. ') || 'Nothing has changed since the last time')
    })
    await go(false); if (cost && await question('Send anyway?', costs(cost), 'Send anyway', true)) await go(true)
  })

  // MARK: what is shown
  const note = (textContent: string, kind = '') => el('p', { className: `note ${kind}`.trim(), textContent }), act = (text: string, go: () => void, kind = 'primary', off = false) => el('button', { type: 'button', className: `go ${kind}`.trim(), textContent: text, disabled: off, onclick: go })
  const shown = (): { rows: Node[]; go: HTMLButtonElement[] } => {
    if (to === 'studio') {
      if (!studios.length) return { rows: [note(lack || 'No place is open in Studio. Open one, and turn the connection on there: Assistant, then … > Manage MCP Servers > Enable Studio as MCP server.')], go: [] }
      if (here()?.playing) return { rows: [note('It is playing. Stop the playtest first.')], go: [] }
    }
    return v ? coded(v) : to === 'studio' ? instances() : onRoblox()
  }
  /** What was changed by hand, to choose from, and the button that brings it in. */
  const choices = (c: Change[], from: 'studiobring' | 'bringviews') => {
    const can = c.filter(x => !x.no), boxes = new Map<string, HTMLInputElement>(), take = act('', () => void bring([...boxes].filter(([, b]) => b.checked).map(([k]) => k), from))
    const count = () => { const n = [...boxes.values()].filter(b => b.checked).length; take.textContent = `Bring in ${some(n, 'change')}`; take.disabled = !n }
    const row = (x: Change) => {
      const box = el('input', { type: 'checkbox', checked: !x.no && x.here === undefined && !x.unsure, disabled: !!x.no, onchange: count }); if (!x.no) boxes.set(x.key, box)
      return el('label', { className: 'change' }, box, el('span', {}, el('b', { textContent: x.who }), ` ${x.what}`), ...(x.from !== undefined || x.to !== undefined ? [el('small', {}, chip(x.from), ' → ', chip(x.to))] : []), ...(x.here !== undefined ? [el('small', { className: 'bad' }, 'Also changed here, to ', chip(x.here), '. Bringing it in replaces that.')] : []), ...(x.no ? [el('small', { textContent: x.no })] : []))
    }
    const rows = [...can, ...c.filter(x => x.no)].map(row); count(); return { list: el('div', { className: 'changes' }, ...rows), take: can.length ? [take] : [] }
  }
  const instances = () => {
    if (!look) return { rows: [], go: [] }
    const c = look.changes, { list, take } = choices(c, 'studiobring'), there = look.screens.some(s => s.there), lost = look.screens.filter(s => s.unknown).map(s => s.name)
    return { rows: [note(c.length ? `${some(c.length, 'change')} made in Studio since the last send.` : lost.length ? `Can’t tell what was changed in ${lost.join(', ')}: it was synced before the editor kept track.` : look.same ? 'Up to date.' : there ? 'This file has changes to send.' : `${some(look.screens.length, 'screen')} to send.`, look.same ? 'good' : ''), ...(look.views ? [note(look.views.goes ? `They take the place of the ones that ${look.views.way} shows: the script Screens goes. Your code can still use the views.` : `The script Screens shows these with ${look.views.way} too. Delete it there, or they show twice.`, look.views.goes ? '' : 'bad')] : []), ...(c.length ? [list] : [])], go: take.length ? [act('Send', () => void send(), ''), ...take] : [act(look.same ? 'Send again' : 'Send', () => void send(), look.same ? '' : 'primary')] }
  }
  const onRoblox = () => {
    const { s, k } = cloud!, p = s.place, which = el('input', { value: p?.place ?? '', placeholder: 'Place ID or its address', autocomplete: 'off', ariaLabel: 'Place ID' })
    which.onchange = () => run('Looking for the place…', async () => { await ask('syncto', { name: file, place: which.value }); $('toast').hidden = true })
    const need = !k.name ? k.note.replace('paste it here', 'paste it in Settings') : k.places ? '' : `“${k.name}” may not change places. In the Creator Dashboard, give the key the luau-execution-sessions API system with Write, for this experience.`
    return { rows: [el('label', { className: 'pair' }, el('span', { textContent: 'Place ID' }), which), ...(p ? [note(`“${p.name}”. ${!p.at ? 'Not synced yet.' : p.same ? `Up to date, ${p.published ? 'published' : 'saved'} ${ago(p.at)}.` : `Changed since the last sync, ${ago(p.at)}.`}`, p.same ? 'good' : '')] : []),
      ...(need ? [note(need), button('Settings…', 'settings', () => { d.close(); void settings() })] : p ? [el('small', { textContent: 'Players see it once the place is published. Close the place in Studio first, since an open Team Create session blocks the save.' })] : [])], go: need || !p ? [] : [act('Publish…', () => void place(true, p.name), ''), act('Save to place', () => void place(false, p.name))] }
  }
  const coded = (v: Views) => {
    const set = (to: Partial<Target>) => void check(to), text = (value: string, label: string, placeholder: string, f: (s: string) => void) => { const i = el('input', { value, placeholder, autocomplete: 'off' as const, spellcheck: false, ariaLabel: label, onchange: () => f(i.value) }); return i }
    const where = v.to === 'folder' ? [el('label', { className: 'pair' }, el('span', { textContent: 'Folder' }), text(v.folder, 'Folder', '~/Games/MyGame/src/shared/Views', folder => set({ folder })))] : []
    if (v.to === 'folder' && !v.folder) return { rows: [...where, note('A folder of your Rojo project. Each screen becomes a file in it.')], go: [] }
    const on = v.views.filter(x => x.on), due = on.filter(x => x.state !== 'same'), bad = on.flatMap(x => x.trouble.map(t => `${x.name}: ${t}.`)), script = el('input', { type: 'checkbox', checked: !!v.starter?.make, onchange: () => tell() }), swap = el('input', { type: 'checkbox', checked: !!v.replace?.make, onchange: () => tell() })
    const scripted = () => !!v.starter && script.checked && !script.disabled, swapped = () => !!v.replace && swap.checked, sum = note(''), go = act('Send', () => void write(on.map(x => x.screen), scripted(), swapped()))
    /** What pressing the button does, in a line or two. */
    const tell = () => {
      script.disabled = !!v.starter && !v.starter.alone && !swap.checked; const adds = [...(v.adds ? [v.adds] : []), ...(scripted() ? [v.starter!.again ? '' : 'a script that shows them when you press Play'] : [])].filter(Boolean), more = on.length > 0 && (adds.length > 0 || scripted() || swapped() || v.runtime !== 'same'), idle = !due.length && !more
      sum.textContent = [!on.length ? 'No screen is chosen. Choose some under Options.' : due.length ? `${some(due.length, 'screen')} to send.` : idle ? 'Up to date.' : 'The screens are up to date.', adds.length ? `Adds ${and(adds)}.` : '', scripted() && v.starter!.again ? `Makes the script Screens anew, to show them with ${v.way}.` : '', swapped() ? `Takes the place of ${v.replace!.names.length > 1 ? `the ${v.replace!.names.length} screens` : v.replace!.names[0]} in StarterGui.` : ''].filter(Boolean).join(' ')
      sum.classList.toggle('good', on.length > 0 && idle); go.textContent = idle && on.length ? 'Up to date' : 'Send'; go.disabled = !!v.problem || bad.length > 0 || idle
    }; tell()
    const row = (x: Written) => { const box = el('input', { type: 'checkbox', checked: x.on, onchange: () => set({ skip: v.views.filter(y => y === x ? !box.checked : !y.on).map(y => y.screen) }) }); return el('label', { className: 'change' }, box, el('span', {}, el('b', { textContent: x.name }), ` ${!x.on ? 'is not sent' : x.state === 'new' ? 'is new' : x.state === 'same' ? 'is up to date' : 'has changes'}`), ...(x.on && x.fresh.length ? [el('small', { textContent: `New: ${x.fresh.join(', ')}. ${x.fresh.length > 1 ? 'They' : 'It'} can be left out.` })] : [])) }
    const less = v.problem ? [] : [el('div', { className: 'changes' }, ...v.views.map(row), ...(v.starter ? [el('label', { className: 'change' }, script, el('span', {}, 'Make a script that shows them'), el('small', { textContent: `${v.starter.at}. It is yours to change: after that, it is left as it is.` }))] : []), ...(v.replace ? [el('label', { className: 'change' }, swap, el('span', {}, 'Take the place of the screens in StarterGui'), el('small', { textContent: `${v.replace.names.join(', ')}. ${v.replace.make ? 'What was changed in them in Studio goes too.' : 'Something in this game may use them, so look at that first.'} Without this they stay, and the script leaves them out.` }))] : [])),
      ...v.aside.map(n => el('small', { textContent: `${n}.` })), ...(v.adds ? [el('small', { textContent: `${v.adds} is downloaded from ${v.way === 'Facet' ? 'GitHub, with Compose' : 'Wally'}${v.also ? `, and ${v.also} ${v.also.includes(' and ') ? 'get' : 'gets'} a line for it` : ''}.` })] : []), ...(v.left.length ? [el('small', { textContent: `No longer in this file, but still there: ${v.left.join(', ')}.` })] : [])]
    const extra = el('details', { open, ontoggle: () => { open = extra.open } }, el('summary', { textContent: 'Options' }), el('div', {}, ...less, el('label', { className: 'pair' }, el('span', { textContent: `${v.way} is at` }), text(v.package, `Where ${v.way} is`, '', lib => set({ package: lib })))))
    const c = v.changes, mine = choices(c, 'bringviews'), code = c.filter(x => x.no).length; if (mine.take.length) go.classList.remove('primary')
    const hand = c.length ? [note(`${some(c.length, 'change')} made by hand in the code.${code && code < c.length ? ` ${code} can’t come back.` : ''}${v.unsure.length ? ` ${and(v.unsure)} ${v.unsure.length > 1 ? 'were' : 'was'} sent from another computer, so some of these may be changes made here.` : ''}`), mine.list] : []
    return { rows: [...where, ...(v.problem ? [note(`${v.problem}.`, 'bad')] : [sum, ...hand, ...bad.map(t => note(t, 'bad')), ...v.notes.map(n => note(`${n}.`))]), extra], go: [go, ...(v.problem ? [] : mine.take)] }
  }
  const paint = (known = true) => {
    const kind = el('select', { ariaLabel: 'Send as', onchange: () => pick(() => { as = kind.value as As }) }, ...AS.map(([a, name]) => new Option(name, a))), group = (label: string, all: [string, string][]) => { const g = el('optgroup', { label }); g.append(...all.map(([x, name]) => new Option(name, x))); return g }; kind.value = as
    const p = cloud?.s.place, goal = el('select', { ariaLabel: 'To', onchange: () => pick(() => { const [t, ...id] = goal.value.split(' '); to = t as To; if (t === 'studio') studio = id.join(' ') }) }, group('Open in Studio', studios.length ? studios.map(s => [`studio ${s.id}`, s.name.replace(/ \(placeId: \d+\)$/, '')]) : [['studio ', 'No place is open']]), as === 'Instances' ? group('On Roblox', [['place', p ? `${p.name}, on Roblox` : 'A place, by its ID']]) : group('Files', [['folder', 'A folder, for Rojo']])); goal.value = to === 'studio' ? `studio ${studio}` : to
    const again = button('', 'sync', () => void check()); again.title = again.ariaLabel = 'Check again'
    const { rows, go } = known ? shown() : { rows: [], go: [] }; form.replaceChildren(el('label', { className: 'pair' }, el('span', { textContent: 'Send as' }), kind), el('small', { className: 'under', textContent: SAY[as] }), el('div', { className: 'pair' }, el('span', { textContent: 'To' }), goal, again), ...rows)
    acts.replaceChildren(button('Close', '', () => d.close()), ...go)
  }
  d.append(el('h2', { textContent: `Sync “${leafOf(file)}”` }), form, acts); d.onclose = () => shut(d)
  paint(false); document.body.append(d); d.showModal(); await settled(); await check()
}
