// Sending the file to Roblox without Studio: into a place, or as packages.

import { slim } from '../core/components.ts'
import { fontName } from '../core/fonts.ts'
import type { Done, Trouble } from '../core/sync.ts'
import { isToken, type Value } from '../core/model.ts'
import type { Change } from '../core/studio.ts'
import type { LiveAnswer, Look, State } from '../server/sync.ts'
import type { Open } from '../server/studio.ts'
import type { Target, Views, Written } from '../server/views.ts'
import { ready } from './images.ts'
import { settings } from './settings.ts'
import { projectOf } from '../core/names.ts'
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
/** An agent wants to sync. */
export const approveSync = (m: { file: string; to: 'studio' | 'place' | 'packages' | 'views'; where: string; trouble?: Trouble & { unknown?: string[] }; costs?: { name: string; why: string[] }[] }, drop: AbortSignal) => m.to === 'views' ? m.costs ? question(`Write “${m.file}” anyway?`, costs(m.costs), 'Write anyway', true, drop) : question('Your agent wants to write views', [`It writes the screens of “${m.file}” for ${m.where}. Your own code is not touched.`], 'Write', false, drop) : m.to === 'studio' ? question(`Send “${m.file}” to “${m.where}” anyway?`, over(m.trouble!), 'Send anyway', true, drop) : m.trouble
  ? question(`Sync “${m.file}” anyway?`, troubles(m.trouble), 'Sync anyway', true, drop)
  : question('Your agent wants to sync to Roblox', [m.to === 'place' ? `It saves “${m.file}” in the place “${m.where}”. Players don’t see it until you publish the place.` : `It sends “${m.file}” to Roblox as ${m.where}. Places that use an earlier version get this one when they are opened in Studio, if AutoUpdate is on.`], 'Sync', false, drop)

export async function sync() {
  if (document.querySelector('dialog.sync')) return
  const d = el('dialog', { className: 'sync' }), live = el('section'), code = el('section'), body = el('div'), file = app.name, seen = `rbxui.studio.${projectOf(file) ?? file}`; let busy = false
  const run = (say: string, f: () => Promise<unknown>) => attempt(async () => {
    if (busy) return; busy = true; toast(say, true); for (const b of d.querySelectorAll<HTMLButtonElement>('section button')) b.disabled = true
    try { await f() } finally { busy = false; if (d.isConnected) { for (const b of d.querySelectorAll<HTMLButtonElement>('section button')) b.disabled = b.dataset.off === 'yes'; await load() } }
  })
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
  const packages = (screens?: string[]) => attempt(async () => {
    await settled(); if (!await ready(app.doc)) return
    await run('Sending to Roblox…', async () => {
      const r = await ask<{ name: string; version?: string; made?: boolean; same?: boolean; error?: string }[]>('syncpackages', { name: file, screens }), bad = r.find(x => x.error), sent = r.filter(x => !x.error && !x.same)
      toast(bad ? `${bad.name}: ${bad.error}` : !sent.length ? 'Nothing has changed since the last sync' : sent.map(x => x.made ? `Created the package ${x.name}` : `Updated ${x.name} to version ${x.version}`).join('. '), !!bad)
    })
  })
  // MARK: an open Studio
  let studios: Open[] = [], studio = '', look: Look | null = null
  const here = () => studios.find(s => s.id === studio)
  const check = () => live.isConnected ? run('Checking Studio…', async () => { look = null; await find(); if (here() && !here()!.playing) look = await ask<Look>('studiolook', { name: file, studio }); $('toast').hidden = true; paint() }) : undefined
  const find = async () => { studios = (await ask<{ studios: Open[] }>('studios', {})).studios; if (!here()) studio = (studios.find(s => s.name === localStorage.getItem(seen)) ?? studios[0])?.id ?? '' }
  const send = () => attempt(async () => {
    await settled(); const images = await ready(app.doc, true); if (!images) return
    const name = here()!.name; let trouble = null as (Trouble & { changes: Change[]; unknown: string[] }) | null
    const go = (anyway: boolean) => run('Sending to Studio…', async () => {
      const r = await ask<LiveAnswer>('studiosend', { name: file, anyway, studio, without: images === 'without' }); if ('trouble' in r) { $('toast').hidden = true; trouble = r.trouble; return }
      trouble = null; tick('studio'); localStorage.setItem(seen, name); const { done } = r; toast(said(done, name, false).replace('Saved in', 'Sent to'), done.left.length > 0)
      // Not read again: that would put a step of its own before this one in Studio's undo.
      look = { studio: here()!, screens: app.doc.screens.map(s => ({ screen: s.id!, name: s.name ?? 'ScreenGui', there: true, unknown: false })), same: true, changes: [] }; paint()
    })
    await go(false); if (trouble && await question(trouble.changes.length ? 'Replace the changes made in Studio?' : 'Send anyway?', over(trouble), trouble.changes.length ? 'Replace them' : 'Send anyway', true)) await go(true)
  })
  const bring = (keys: string[]) => run('Bringing in changes…', async () => {
    await settled(); const r = await ask<{ brought: Change[]; left: Change[] }>('studiobring', { name: file, keys, studio }); look = await ask<Look>('studiolook', { name: file, studio }); paint(); toast(`Brought in ${some(r.brought.length, 'change')}. Undo takes ${r.brought.length === 1 ? 'it' : 'them'} back.`)
  })
  const paint = () => {
    const at = here(), pick = el('select', { ariaLabel: 'Open place', onchange: () => { studio = pick.value; void check() } }, ...studios.map(s => new Option(s.name, s.id))); pick.value = studio
    const act = (text: string, icon: string, go: () => void, primary = false, off = false) => { const b = button(text, icon, go); if (primary) b.className = 'primary'; b.disabled = off; b.dataset.off = off ? 'yes' : ''; return b }
    const c = look?.changes ?? [], can = c.filter(x => !x.no), boxes = new Map<string, HTMLInputElement>(), take = act('', '', () => void bring([...boxes].filter(([, b]) => b.checked).map(([k]) => k)))
    const count = () => { const n = [...boxes.values()].filter(b => b.checked).length; take.textContent = `Bring in ${some(n, 'change')}`; take.disabled = !n; take.dataset.off = n ? '' : 'yes' }
    const row = (x: Change) => {
      const box = el('input', { type: 'checkbox', checked: !x.no && x.here === undefined, disabled: !!x.no, onchange: count }); if (!x.no) boxes.set(x.key, box)
      return el('label', { className: 'change' }, box, el('span', {}, el('b', { textContent: x.who }), ` ${x.what}`), ...(x.from !== undefined || x.to !== undefined ? [el('small', {}, chip(x.from), ' → ', chip(x.to))] : []), ...(x.here !== undefined ? [el('small', { className: 'bad' }, 'Also changed here, to ', chip(x.here), '. Bringing it in replaces that.')] : []), ...(x.no ? [el('small', { textContent: x.no })] : []))
    }
    const there = look?.screens.filter(s => s.there).length ?? 0, lost = look?.screens.filter(s => s.unknown).map(s => s.name) ?? []
    const state = !look ? '' : c.length ? `${some(c.length, 'change')} made in Studio since the last send.` : lost.length ? `Can’t tell what was changed in ${lost.join(', ')}: it was synced before the editor kept track.` : look.same ? 'Up to date.' : there ? 'This file has changes to send. Nothing was changed in Studio.' : 'Not sent yet.'
    live.replaceChildren(el('h3', { textContent: 'Open Studio place' }), el('p', { className: 'note', textContent: 'Puts the screens in StarterGui of a place that is open in Studio on this computer, and brings back what you change there. No plugin needed. The place is not saved, and one undo in Studio takes a send back.' }),
      ...(!studios.length ? [el('p', { className: 'note', textContent: 'No place is open in Studio. If one is, turn the connection on in Studio: Assistant, then … > Manage MCP Servers > Enable Studio as MCP server.' })] : [studios.length > 1 ? el('label', { className: 'stack' }, 'Place', pick) : el('p', { className: 'note', textContent: `“${at!.name}”` })]),
      ...(at?.playing ? [el('p', { className: 'note', textContent: 'It is playing. Stop the playtest first.' })] : []), ...(state ? [el('p', { className: look!.same ? 'note good' : 'note', textContent: state })] : []),
      ...(c.length ? [el('div', { className: 'changes' }, ...c.map(row))] : []),
      el('div', { className: 'bar' }, ...(can.length ? [take] : []), act('Send to Studio', '', () => void send(), !can.length, !at || at.playing), act('Check again', 'sync', () => void check())))
    if (can.length) take.className = 'primary'; count()
  }

  // MARK: views for React or Vide
  const views = (v: Views) => {
    const set = (to: Partial<Target>) => run('Looking there…', async () => { await ask('views', { name: file, to, studio }); $('toast').hidden = true })
    const choose = <T extends string>(all: readonly (readonly [T, string])[], now: T, go: (x: T) => void) => el('div', { className: 'segments words' }, ...all.map(([x, name]) => el('button', { type: 'button', className: 'plain', textContent: name, ariaPressed: String(x === now), onclick: () => { if (x !== now) go(x) } })))
    const folder = el('input', { value: v.folder, placeholder: '~/Games/MyGame/src/shared/Views', autocomplete: 'off', spellcheck: false, ariaLabel: 'Folder', onchange: () => void set({ folder: folder.value }) }), lib = el('input', { value: v.package, autocomplete: 'off', spellcheck: false, ariaLabel: `Where ${v.way} is`, onchange: () => void set({ package: lib.value }) })
    const on = v.views.filter(x => x.on), due = on.filter(x => x.state !== 'same'), bad = on.some(x => x.trouble.length), script = el('input', { type: 'checkbox', checked: !!v.starter?.make, onchange: () => name() }), swap = el('input', { type: 'checkbox', checked: !!v.replace?.make, onchange: () => name() }), go = el('button', { type: 'button', className: 'primary', onclick: () => void write(on.map(x => x.screen), scripted(), swap.checked) }), scripted = () => script.checked && !script.disabled
    const name = () => { script.disabled = !!v.starter && !v.starter.alone && !swap.checked; const more = on.length && (v.adds || v.starter && scripted() || v.replace && swap.checked || v.runtime !== 'same'); go.textContent = due.length ? `Write ${some(due.length, 'view')}` : !on.length ? 'Write' : v.adds ? `Add ${v.way}` : v.starter && scripted() ? 'Make the script' : v.replace && swap.checked ? 'Replace them' : more ? 'Write the runtime' : 'Up to date'; go.disabled = !!v.problem || bad || !due.length && !more; go.dataset.off = go.disabled ? 'yes' : '' }; name()
    const row = (x: Written) => {
      const box = el('input', { type: 'checkbox', checked: x.on, onchange: () => void set({ skip: v.views.filter(y => y === x ? !box.checked : !y.on).map(y => y.screen) }) })
      return el('label', { className: 'change' }, box, el('span', {}, el('b', { textContent: x.name }), ` ${!x.on ? 'is not written' : x.state === 'new' ? 'is new' : x.state === 'same' ? 'is up to date' : 'has changes'}`), ...(x.on && x.fresh.length ? [el('small', { textContent: `New: ${x.fresh.join(', ')}. ${x.fresh.length > 1 ? 'They' : 'It'} can be left out.` })] : []), ...(x.on ? [...x.trouble, ...x.ask].map(t => el('small', { className: 'bad', textContent: `${t}.` })) : []))
    }
    const open = !v.problem && v.views.length, more = [...(v.adds ? [el('label', { className: 'change' }, el('input', { type: 'checkbox', checked: true, disabled: true }), el('span', {}, el('b', { textContent: v.adds }), ' is added'), el('small', { textContent: `The game does not have it yet. It is downloaded from Wally${v.also ? `, and ${v.also} ${v.also.includes(' and ') ? 'get' : 'gets'} a line for it` : ''}.` }))] : []), ...(v.starter ? [el('label', { className: 'change' }, script, el('span', {}, el('b', { textContent: 'Screens' }), ' is a script that shows them'), el('small', { textContent: `${v.starter.at}. It is made once and is yours to change.` }))] : []), ...(v.replace ? [el('label', { className: 'change' }, swap, el('span', {}, 'Take the same screens ', el('b', { textContent: 'out of StarterGui' })), el('small', { textContent: `${v.replace.names.join(', ')}. ${v.replace.make ? 'Send to Studio put them there, and the views take their place. What was changed in them in Studio goes too.' : 'A script in this game may use them, so look at that first.'} Without this they stay, and the script leaves them out.` }))] : [])]
    code.replaceChildren(el('h3', { textContent: 'React or Vide' }), el('p', { className: 'note', textContent: 'For a game whose UI is written in React or Vide. Writes each screen as a view that your code can use. Your own code is not touched.' }), choose([['React', 'React'], ['Vide', 'Vide']], v.way, way => void set({ way })), choose([['studio', 'Open Studio place'], ['folder', 'Folder, for Rojo']], v.to, to => void set({ to })),
      ...(v.to === 'folder' ? [el('label', { className: 'stack' }, 'Folder', folder)] : v.studio ? [el('p', { className: 'note', textContent: `“${v.studio}”, in ${v.base ?? 'ReplicatedStorage.Views'}` })] : []), ...(v.problem && (v.to === 'studio' || v.folder) ? [el('p', { className: 'note bad', textContent: `${v.problem}.` })] : []),
      ...(open ? [el('div', { className: 'changes' }, ...v.views.map(row), ...more)] : []), ...v.notes.map(n => el('small', { textContent: `${n}.` })), ...(v.left.length ? [el('small', { textContent: `No longer in this file, but still there: ${v.left.join(', ')}.` })] : []),
      ...(v.to === 'studio' || v.folder ? [el('details', {}, el('summary', { textContent: `Where ${v.way} is` }), lib), el('div', { className: 'bar' }, go)] : []))
  }
  const write = (on: string[], starter: boolean, replace: boolean) => attempt(async () => {
    await settled(); const images = await ready(slim(app.doc, app.doc.screens.filter(s => on.includes(s.id!))), true); if (!images) return; let cost = null as { name: string; why: string[] }[] | null
    const go = (anyway: boolean) => run('Writing the views…', async () => {
      const r = await ask<{ written: string[]; where: string; added?: string; starter?: string; replaced?: string[] } | { ask: { name: string; why: string[] }[] }>('sendviews', { name: file, anyway, without: images === 'without', starter, replace, studio })
      if ('ask' in r) { $('toast').hidden = true; cost = r.ask } else toast([r.written.length ? `Wrote ${some(r.written.filter(f => f !== 'Runtime.luau').length, 'view')}` : '', r.added ? `Added ${r.added}` : '', r.replaced ? `Took ${some(r.replaced.length, 'screen')} out of StarterGui` : '', r.starter ? 'Made the script Screens. Press Play to see it' : ''].filter(Boolean).join('. ') || 'Nothing has changed since the last time')
    })
    await go(false); if (cost && await question('Write anyway?', costs(cost), 'Write anyway', true)) await go(true)
  })

  const show = (s: State, k: any) => {
    const which = el('input', { value: s.place?.place ?? '', placeholder: 'Place ID or its address', autocomplete: 'off', ariaLabel: 'Place ID' }), p = s.place
    which.onchange = () => run('Looking for the place…', async () => { await ask('syncto', { name: file, place: which.value }); $('toast').hidden = true })
    const need = !k.name ? k.note : k.places ? '' : `“${k.name}” may not change places. In the Creator Dashboard, give the key the luau-execution-sessions API system with Write, for this experience.`
    const act = (text: string, go: () => void, primary = false, off = false) => { const b = button(text, '', go); if (primary) b.className = 'primary'; b.disabled = off; b.dataset.off = off ? 'yes' : ''; return b }
    const sent = s.packages.filter(x => x.id), changed = s.packages.filter(x => !x.same)
    body.replaceChildren(
      el('section', {}, el('h3', { textContent: 'Place on Roblox' }), el('p', { className: 'note', textContent: 'Puts the screens in StarterGui of a place on Roblox. Studio is not needed. Scripts, attributes and tags you add to them in Studio are kept.' }), ...(s.project === null ? [] : [el('p', { className: 'note', textContent: `All files in ${s.project} go to this place.` })]),
        el('label', { className: 'stack' }, 'Place ID', which),
        ...(p ? [el('p', { className: p.same ? 'note good' : 'note', textContent: `“${p.name}”. ${!p.at ? 'Not synced yet.' : p.same ? `Up to date, ${p.published ? 'published' : 'saved'} ${ago(p.at)}.` : `Changed since the last sync, ${ago(p.at)}.`}` })] : []),
        ...(need ? [el('p', { className: 'note', textContent: need }), button('Settings…', 'settings', () => { d.close(); void settings() })] : p ? [el('div', { className: 'bar' }, act('Save to place', () => void place(false, p.name), true), act('Publish…', () => void place(true, p.name))), el('small', { textContent: 'Saving is not live: players see it once the place is published. Close the place in Studio first, since an open Team Create session blocks the save.' })] : [])),
      el('section', {}, el('h3', { textContent: 'Packages' }), el('p', { className: 'note', textContent: 'Makes each screen a package, to use in several places or with your team. Insert it once in Studio, from Toolbox › Inventory › My Packages. With AutoUpdate on, copies that were not changed update when a place is opened in Studio.' }),
        ...s.packages.map(x => el('div', { className: 'code' }, el('span', {}, el('b', { textContent: x.name }), el('br'), el('small', { textContent: x.id ? `${x.id}${x.version ? ` · version ${x.version}` : ''} · ${x.same ? `up to date, ${ago(x.at!)}` : 'changed since the last sync'}` : 'Not on Roblox' })), ...(x.id ? [button('Copy ID', 'content_copy', () => attempt(async () => { await navigator.clipboard.writeText(x.id!); toast('Copied') }))] : []))),
        k.ready ? el('div', { className: 'bar' }, act(!changed.length ? 'Up to date' : sent.length ? changed.length > 1 ? `Update ${changed.length} packages` : 'Update package' : changed.length > 1 ? `Create ${changed.length} packages` : 'Create package', () => void packages(), false, !changed.length)) : el('p', { className: 'note', textContent: k.note })))
  }
  const load = async (first = false) => {
    await Promise.all([Promise.all([ask<State>(`sync?name=${encodeURIComponent(file)}`), ask('settings')]).then(([s, k]) => show(s, k.roblox)),
      // Once it is known which places are open.
      first ? undefined : ask<Views>('views', { name: file, studio }).then(views)])
  }
  d.append(el('h2', { textContent: `Sync “${file}”` }), live, code, body, el('menu', {}, button('Done', '', () => d.close())))
  d.onclose = () => shut(d); body.append(el('p', { textContent: 'Checking…' })); document.body.append(d); d.showModal(); await attempt(async () => { await settled(); await load(true) }); code.append(el('h3', { textContent: 'React or Vide' })); live.append(el('h3', { textContent: 'Open Studio place' }), el('p', { className: 'note', textContent: 'Looking for Studio…' })); await check(); if (!look && live.isConnected && !live.querySelector('.bar')) paint()
}
