// Sending the file to Roblox without Studio: into a place, or as packages.

import type { Done, Trouble } from '../core/sync.ts'
import type { State } from '../server/sync.ts'
import { ready } from './images.ts'
import { settings } from './settings.ts'
import { app, ask, settled } from './state.ts'
import { $, ago, attempt, button, el, toast } from './ui.ts'

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`
export const troubles = (t: Trouble): string[] => [
  ...(t.stale ? ['This place is older than the last sync. Someone may have gone back to an earlier version, or removed the screens. Syncing saves on top of what Roblox has now.'] : []),
  ...(t.replace.length ? [`${t.replace.map(n => `“${n}”`).join(', ')} in StarterGui did not come from this file. Syncing replaces ${t.replace.length === 1 ? 'it' : 'them'}, and keeps the scripts in ${t.replace.length === 1 ? 'it' : 'them'}.`] : []),
  ...(t.lost.length ? [`Added in Studio to elements this file does not have any more, so syncing deletes: ${t.lost.join(', ')}.`] : []),
  ...(t.sounds ? [`${t.sounds === 'own' ? 'This place has its own RbxCharacterSounds in StarterPlayerScripts.' : 'If this place has its own RbxCharacterSounds in StarterPlayerScripts, copy it first.'} Roblox puts its default script in its place whenever a place is saved from outside Studio. Other scripts are not affected.${t.sounds === 'unsure' ? ' This is asked once for each place.' : ''}`] : []),
]
export const said = (d: Done & { ok: true }, name: string, publish: boolean) => `${publish ? 'Published to' : 'Saved in'} “${name}”: ${[d.added.length ? `${d.added.join(', ')} added` : '', d.updated.length ? `${d.updated.join(', ')} updated` : ''].filter(Boolean).join(', ')}${d.kept ? `. Kept ${some(d.kept, 'thing')} added in Studio` : ''}${d.left.length ? `. Not in this file any more, but still in the place: ${d.left.join(', ')}` : ''}`

const shut = (d: HTMLDialogElement) => { if (d.contains($('toast'))) $('stage').append($('toast')); d.remove() }
function question(title: string, lines: string[], yes: string, bad = false, drop?: AbortSignal): Promise<boolean> {
  return new Promise(resolve => {
    const d = el('dialog'); let ok = false
    d.append(el('h2', { textContent: title }), ...lines.map(l => el('p', { textContent: l })), el('menu', {}, button('Cancel', '', () => d.close()), el('button', { type: 'button', className: bad ? 'danger' : 'primary', textContent: yes, onclick: () => { ok = true; d.close() } })))
    const gone = () => d.close(); drop?.addEventListener('abort', gone); d.onclose = () => { drop?.removeEventListener('abort', gone); shut(d); resolve(ok) }; document.body.append(d); d.showModal()
  })
}
/** An agent wants to sync. */
export const approveSync = (m: { file: string; to: 'place' | 'packages'; where: string; trouble?: Trouble }, drop: AbortSignal) => m.trouble
  ? question(`Sync “${m.file}” anyway?`, troubles(m.trouble), 'Sync anyway', true, drop)
  : question('Your agent wants to sync to Roblox', [m.to === 'place' ? `It saves “${m.file}” in the place “${m.where}”. Players don’t see it until you publish the place.` : `It sends “${m.file}” to Roblox as ${m.where}. Places that use an earlier version get this one when they are opened in Studio, if AutoUpdate is on.`], 'Sync', false, drop)

export async function sync() {
  if (document.querySelector('dialog.sync')) return
  const d = el('dialog', { className: 'sync' }), body = el('div'), file = app.name; let busy = false
  const run = (say: string, f: () => Promise<unknown>) => attempt(async () => {
    if (busy) return; busy = true; toast(say, true); for (const b of d.querySelectorAll<HTMLButtonElement>('section button')) b.disabled = true
    try { await f() } finally { busy = false; if (d.isConnected) await load() }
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
  const show = (s: State, k: any) => {
    const which = el('input', { value: s.place?.place ?? '', placeholder: 'Place ID or its address', autocomplete: 'off', ariaLabel: 'Place ID' }), p = s.place
    which.onchange = () => run('Looking for the place…', async () => { await ask('syncto', { name: file, place: which.value }); $('toast').hidden = true })
    const need = !k.name ? k.note : k.places ? '' : `“${k.name}” may not change places. In the Creator Dashboard, give the key the luau-execution-sessions API system with Write, for this experience.`
    const act = (text: string, go: () => void, primary = false, off = false) => { const b = button(text, '', go); if (primary) b.className = 'primary'; b.disabled = off; return b }
    const sent = s.packages.filter(x => x.id), changed = s.packages.filter(x => !x.same)
    body.replaceChildren(
      el('section', {}, el('h3', { textContent: 'Place' }), el('p', { className: 'note', textContent: 'Puts the screens in StarterGui of a place on Roblox. Studio is not needed. Scripts, attributes and tags you add to them in Studio are kept.' }),
        el('label', { className: 'stack' }, 'Place ID', which),
        ...(p ? [el('p', { className: p.same ? 'note good' : 'note', textContent: `“${p.name}”. ${!p.at ? 'Not synced yet.' : p.same ? `Up to date, ${p.published ? 'published' : 'saved'} ${ago(p.at)}.` : `Changed since the last sync, ${ago(p.at)}.`}` })] : []),
        ...(need ? [el('p', { className: 'note', textContent: need }), button('Settings…', 'settings', () => { d.close(); void settings() })] : p ? [el('div', { className: 'bar' }, act('Save to place', () => void place(false, p.name), true), act('Publish…', () => void place(true, p.name))), el('small', { textContent: 'Saving is not live: players see it once the place is published. Close the place in Studio first, since an open Team Create session blocks the save.' })] : [])),
      el('section', {}, el('h3', { textContent: 'Packages' }), el('p', { className: 'note', textContent: 'Makes each screen a package, to use in several places or with your team. Insert it once in Studio, from Toolbox › Inventory › My Packages. With AutoUpdate on, copies that were not changed update when a place is opened in Studio.' }),
        ...s.packages.map(x => el('div', { className: 'code' }, el('span', {}, el('b', { textContent: x.name }), el('br'), el('small', { textContent: x.id ? `${x.id}${x.version ? ` · version ${x.version}` : ''} · ${x.same ? `up to date, ${ago(x.at!)}` : 'changed since the last sync'}` : 'Not on Roblox' })), ...(x.id ? [button('Copy ID', 'content_copy', () => attempt(async () => { await navigator.clipboard.writeText(x.id!); toast('Copied') }))] : []))),
        k.ready ? el('div', { className: 'bar' }, act(!changed.length ? 'Up to date' : sent.length ? changed.length > 1 ? `Update ${changed.length} packages` : 'Update package' : changed.length > 1 ? `Create ${changed.length} packages` : 'Create package', () => void packages(), false, !changed.length)) : el('p', { className: 'note', textContent: k.note })))
  }
  const load = async () => { const [s, k] = await Promise.all([ask<State>(`sync?name=${encodeURIComponent(file)}`), ask('settings')]); show(s, k.roblox) }
  d.append(el('h2', { textContent: `Sync “${file}” to Roblox` }), body, el('menu', {}, button('Done', '', () => d.close())))
  d.onclose = () => shut(d); body.append(el('p', { textContent: 'Checking…' })); document.body.append(d); d.showModal(); await attempt(async () => { await settled(); await load() })
}
