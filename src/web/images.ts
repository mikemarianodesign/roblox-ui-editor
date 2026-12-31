// The person's own pictures: choosing, bringing in, making and uploading them.

import { localId, LOCAL, shown, used, type Picture } from '../core/images.ts'
import { projectOf } from '../core/names.ts'
import { iconButton } from './icons.ts'
import { ask, app, commit, node, select, single } from './state.ts'
import { svgToPng } from './svg.ts'
import type { Aim } from './view.ts'
import { settings } from './settings.ts'
import { $, ask as prompt, attempt, button, confirm, el, menu, toast } from './ui.ts'

export let library: Picture[] = [], owner: string | null = null
const watchers = new Set<() => void>()
/** Those of the project whose file is open. */
export async function loadImages() { const p = projectOf(app.name), r = await ask(p === null ? 'images' : `images?project=${encodeURIComponent(p)}`); if (projectOf(app.name) !== p) return; library = r.images; owner = r.owner; for (const f of watchers) f() }
export const imageOf = (v: string) => { const id = localId(v); return id ? library.find(p => p.id === id) : undefined }
/** Roblox's id for an image, for whoever uploads belong to now. Without a key, any upload will do. */
export const assetOf = (id: string): string | undefined => { const u = library.find(p => p.id === id)?.uploads; return u && (owner ? u[owner] : Object.values(u).at(-1))?.id }
const state = (p: Picture) => { const u = owner ? p.uploads[owner] : Object.values(p.uploads).at(-1); return !u ? { say: 'Not on Roblox', cls: '' } : /reject/i.test(u.state ?? '') ? { say: 'Rejected by moderation', cls: 'bad' } : /approved/i.test(u.state ?? '') ? { say: 'On Roblox', cls: 'good' } : { say: 'On Roblox, in review', cls: 'good' } }
const src = (p: Picture) => `/api/picture?id=${p.id}`

/** An agent asks for its own project, which may not be the one that is open here. */
export async function approveOf(ids: string[], project: string | null, drop: AbortSignal) { const r = await ask(project === null ? 'images' : `images?project=${encodeURIComponent(project)}`); owner = r.owner; return approve(ids, `Your agent wants to upload to Roblox${project === null ? '' : `, for ${project}`}`, drop, r.images) }

const isSvgFile = (f: File) => f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)
export const takes = (f: File) => /^image\//.test(f.type) || isSvgFile(f)
/** What came in. An SVG has a size of its own, which is not that of the bitmap made of it. */
export type Brought = Picture & { own?: [number, number] }
/** Into the open file's project, or another. */
export async function bring(files: Iterable<File>, project = projectOf(app.name)): Promise<Brought[]> {
  const out: Brought[] = []
  for (const f of files) {
    if (!takes(f)) continue
    if (f.size > 20e6) { toast(`${f.name} is over 20 MB, which is the most Roblox takes`); continue }
    const name = f.name.replace(/\.\w+$/, '')
    if (isSvgFile(f)) { await attempt(async () => { const s = await svgToPng(await f.text()); out.push({ ...await ask<Picture>('import', { name, data: s.png, project }), own: [s.w, s.h] }) }); continue }
    const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1] ?? ''); r.onerror = () => no(new Error(`${f.name} could not be read`)); r.readAsDataURL(f) })
    await attempt(async () => { out.push(await ask<Picture>('import', { name, data, project })) })
  }
  await loadImages(); return out
}
/** Upload, and say how it went. */
export async function upload(ids: string[]): Promise<boolean> {
  if (!owner) { await loadImages(); if (!owner) { toast('Add your Roblox API key first'); void settings(); return false } }
  toast(ids.length === 1 ? 'Uploading to Roblox…' : `Uploading ${ids.length} images to Roblox…`, true)
  const r = await ask<{ name: string; error?: string }[]>('upload', { ids }), bad = r.filter(x => x.error); await loadImages()
  toast(bad.length ? `${bad.map(b => b.name).join(', ')}: ${bad[0]!.error}` : ids.length === 1 ? 'Uploaded to Roblox' : `Uploaded ${r.length} images to Roblox`, bad.length > 0); return !bad.length
}
const whose = () => owner?.startsWith('group:') ? `group ${owner.slice(6)}` : 'your Roblox account'
/** Before anything of theirs leaves this computer. */
export function approve(ids: string[], title: string, drop?: AbortSignal, from = library): Promise<boolean> {
  return new Promise(resolve => {
    const d = el('dialog', { className: 'pictures' }), ps = ids.map(id => from.find(p => p.id === id)).filter(p => !!p); let yes = false
    d.append(el('h2', { textContent: title }), el('div', { className: 'grid small' }, ...ps.map(p => el('figure', {}, el('img', { src: src(p), alt: '' }), el('figcaption', { textContent: p.name })))),
      el('p', { textContent: `${ps.length === 1 ? 'It goes' : 'They go'} to ${whose()}, where Roblox moderates ${ps.length === 1 ? 'it' : 'them'}. An upload can’t be undone here.` }),
      el('menu', {}, button('Not now', '', () => d.close()), el('button', { type: 'button', className: 'primary', textContent: ps.length === 1 ? 'Upload image' : `Upload ${ps.length} images`, onclick: () => { yes = true; d.close() } })))
    const gone = () => d.close(); drop?.addEventListener('abort', gone)
    d.onclose = () => { drop?.removeEventListener('abort', gone); if (d.contains($('toast'))) $('stage').append($('toast')); d.remove(); resolve(yes) }
    document.body.append(d); d.showModal()
  })
}
/** No key, so its images can't go up: what to do with a file that has some. */
function keyless(n: number): Promise<'key' | 'without' | false> {
  return new Promise(resolve => {
    const d = el('dialog'); let what: 'key' | 'without' | false = false; const go = (w: typeof what) => () => { what = w; d.close() }
    d.append(el('h2', { textContent: `${n === 1 ? 'An image is' : `${n} images are`} not on Roblox yet` }), el('p', { textContent: 'To upload them you need a Roblox API key, which is free. Or go on without them: everything else is there, and the images stay empty until you send it again.' }),
      el('menu', {}, button('Cancel', '', () => d.close()), button('Add a key', '', go('key')), el('button', { type: 'button', className: 'primary', textContent: 'Go on without images', onclick: go('without') })))
    d.onclose = () => { if (d.contains($('toast'))) $('stage').append($('toast')); d.remove(); resolve(what) }; document.body.append(d); d.showModal()
  })
}
/** What an export needs on Roblox and is not there yet. Answers whether to go on; with `loose`, also without them. */
export async function ready(roots: Parameters<typeof used>[0], loose = false): Promise<boolean | 'without'> {
  await loadImages(); const ids = used(roots).filter(id => !assetOf(id)); if (!ids.length) return true
  if (ids.some(id => !library.some(p => p.id === id))) { toast('An image this uses is not in Images any more. Choose another for it.', true); return false }
  if (!owner && loose) { const w = await keyless(ids.length); return w === 'key' ? (void settings(), false) : w }
  if (!owner) return upload(ids)
  return await approve(ids, 'Roblox needs these images first') && await upload(ids)
}

const making = new Map<string, string>()
/** One of them, dragged to the canvas. */
export const IMAGE = 'application/x-rbxui-image'
/** All of them. With `pick`, a click chooses one and closes. */
export function images(pick?: (v: string, p?: Picture) => void) {
  const d = el('dialog', { className: 'pictures' }), grid = el('div', { className: 'grid' }), about = el('p'); let dragging = false
  const file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/svg+xml', multiple: true, hidden: true }); file.onchange = () => { void bring(file.files!).then(ps => { if (pick && ps.length === 1) { pick(LOCAL + ps[0]!.id, ps[0]); d.close() } }); file.value = '' }
  const all = button('', 'upload_file', () => attempt(async () => { const ids = library.filter(p => !assetOf(p.id)).map(p => p.id); if (!owner) return void await upload(ids); if (await approve(ids, 'Upload to Roblox?')) await upload(ids) }))
  const show = () => {
    const inUse = new Set(used(app.doc)), left = library.filter(p => !assetOf(p.id)).length
    all.hidden = !left; all.lastChild!.textContent = `Upload ${left} to Roblox`
    about.textContent = library.length || making.size ? '' : 'Drop PNG, JPEG or SVG images here, generate one from a prompt, or ask your agent for a set.'; about.hidden = !about.textContent
    grid.replaceChildren(...[...making].map(([, name]) => el('figure', { className: 'making' }, el('i'), el('figcaption', { textContent: name }), el('small', { textContent: 'Generating…' }))), ...library.map(p => {
      const s = state(p), more = iconButton('more_horiz', `More for ${p.name}`)
      more.onclick = () => menu(more, [
        ...(!assetOf(p.id) ? [['upload_file', 'Upload to Roblox', () => attempt(() => upload([p.id]))] as [string, string, () => void]] : [['content_copy', 'Copy asset ID', () => attempt(async () => { await navigator.clipboard.writeText(`rbxassetid://${assetOf(p.id)}`); toast('Copied') })] as [string, string, () => void]]),
        ...(p.prompt ? [['content_copy', 'Copy prompt', () => attempt(async () => { await navigator.clipboard.writeText(p.prompt!); toast('Copied') })] as [string, string, () => void]] : []),
        ['edit', 'Rename…', async () => { const to = await prompt('Rename image', p.name, 'Rename'); if (to) await attempt(async () => { await ask('renameimage', { id: p.id, name: to }) }) }], null,
        ['delete', 'Move to Trash', async () => { if (await confirm(`Move “${p.name}” to Trash?`, `${inUse.has(p.id) ? 'This file uses it, and would show an empty image. ' : ''}Other files may use it too. What is on Roblox stays there.`, 'Move to Trash')) await attempt(() => ask('trashimage', { id: p.id })) }, true],
      ])
      const b = el('button', { type: 'button', className: 'shot', title: pick ? `Use ${p.name}` : p.prompt ?? p.name, onclick: () => { if (pick) pick(LOCAL + p.id, p); else use(p); d.close() } }, el('img', { src: src(p), alt: p.name, loading: 'lazy' }))
      const f = el('figure', {}, b, el('figcaption', { textContent: p.name, title: p.name }), more, el('small', { className: s.cls, textContent: `${p.w} × ${p.h}${p.slice ? ' · 9-slice' : ''} · ${s.say}` }))
      if (!pick) {
        f.draggable = true; b.querySelector('img')!.draggable = false
        // The canvas is behind this window, so it closes for the drag, and is only removed after it.
        f.ondragstart = e => { e.dataTransfer!.setData(IMAGE, p.id); e.dataTransfer!.effectAllowed = 'copy'; dragging = true; setTimeout(() => d.close()) }
        f.ondragend = () => { dragging = false; d.remove() }
      }
      return f
    }))
  }
  d.append(el('h2', { textContent: pick ? 'Choose an image' : 'Images' }), el('div', { className: 'bar' }, button('Import…', 'add', () => file.click()), button('Generate…', 'palette', () => { void makeOne(show) }), all, file), grid, about, el('menu', {}, button('Close', '', () => d.close())))
  d.ondragover = e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }; d.ondrop = e => { e.preventDefault(); void bring(e.dataTransfer!.files) }
  watchers.add(show); d.onclose = () => { watchers.delete(show); if (d.contains($('toast'))) $('stage').append($('toast')); if (!dragging) d.remove() }
  show(); void attempt(loadImages); document.body.append(d); d.showModal()
}
/** Into the image that is selected, or a new one. */
function use(p: Picture) {
  const s = single()
  if (s && (s.class === 'ImageLabel' || s.class === 'ImageButton')) return commit([{ op: 'set', id: s.id!, props: shown(p) }])
  void put([p], null)
}
/** On the canvas, each as an ImageLabel no bigger than a third of the screen: where they were dropped, or in the middle. */
export async function put(ps: Brought[], at: Aim | null) {
  const a = await import('./actions.ts'), old = at?.on && ps.length === 1 ? node(at.on) : undefined
  if (old) { commit([{ op: 'set', id: old.id!, props: shown(ps[0]!) }]); select([old.id!]); return toast(`${old.name ?? old.class} now shows ${ps[0]!.name}`) }
  for (const [i, p] of ps.entries()) {
    const into = at ? node(at.into) : a.home(); if (!into) return toast('Add a screen first')
    const [w, h] = p.own ?? [p.w, p.h], k = Math.min(1, (p.slice ? 300 : 240) / Math.max(w, h), ...(at?.room && !p.slice ? [at.room.w * 0.8 / w, at.room.h * 0.8 / h] : [])), size: [number, number] = [w * k, h * k]
    a.make('ImageLabel', into, at ? { x: at.at.x - size[0] / 2 + i * 24, y: at.at.y - size[1] / 2 + i * 24 } : undefined, { name: p.name, size, props: shown(p) })
  }
}
function makeOne(changed: () => void) {
  const d = el('dialog'), name = el('input', { required: true, maxLength: 50, placeholder: 'Gold coin', autocomplete: 'off' }), what = el('textarea', { required: true, minLength: 8, rows: 4, placeholder: 'A chunky gold coin with a star on it, glossy cartoon style, thick dark outline, light from the top left' })
  const slice = el('input', { type: 'checkbox' }), clear = el('input', { type: 'checkbox', checked: true }), shape = el('select', {}, new Option('Square', 'square'), new Option('Landscape', 'landscape'), new Option('Portrait', 'portrait')), by = el('p', { textContent: 'Checking what can generate it…' }), go = el('button', { className: 'primary', textContent: 'Generate' })
  d.append(el('form', { onsubmit: e => {
    e.preventDefault(); const k = crypto.randomUUID(), n = name.value.trim(); making.set(k, n); changed(); d.close(); toast(`Generating “${n}”. It takes a minute or two.`)
    void attempt(async () => { try { const r = await ask('make', { name: n, prompt: what.value, clear: clear.checked, slice: slice.checked, shape: shape.value }); toast(r.note ?? `“${n}” is in Images`) } finally { making.delete(k); await loadImages() } })
  } }, el('h2', { textContent: 'Generate an image' }), el('label', { className: 'stack' }, 'Name', name), el('label', { className: 'stack' }, 'Prompt', what), el('label', { className: 'check' }, clear, 'Transparent background'), el('label', { className: 'check' }, slice, '9-slice frame, to stretch to any size'), el('label', { className: 'stack' }, 'Shape', shape), by, el('menu', {}, button('Cancel', '', () => d.close()), go)))
  const [icon, look] = [name.placeholder, what.placeholder]; slice.onchange = () => { clear.disabled = slice.checked; if (slice.checked) clear.checked = true; name.placeholder = slice.checked ? 'Gold frame' : icon; what.placeholder = slice.checked ? 'A fantasy panel with ornate gold corners, thin gold edges and a dark red center' : look }
  d.onclose = () => { if (d.contains($('toast'))) $('stage').append($('toast')); d.remove() }; document.body.append(d); d.showModal(); name.focus()
  ask('settings').then(s => { by.textContent = s.maker.using === 'chatgpt' ? `Generated by ChatGPT. ${s.maker.chatgpt.note}` : s.maker.using === 'openai' ? `Generated with OpenAI. ${s.maker.openai.note}` : s.maker.using === 'gemini' ? `Generated with Gemini. ${s.maker.gemini.note}` : s.maker.why; go.disabled = !s.maker.using }, e => { by.textContent = (e as Error).message })
}
/** Beside an element's Image property. */
export const chooser = (pick: (v: string, p?: Picture) => void) => button('Choose…', 'image', () => images(pick))
