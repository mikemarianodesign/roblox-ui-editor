// The Files page: everything there is. Projects are folders of files, one for each game, shown first; a file in one is named
// "Project/File". It works like the one in Media Stitch Web.

import { leafOf, projectOf } from '../core/names.ts'
import type { Doc } from '../core/edits.ts'
import type { Picture } from '../core/images.ts'
import { icon, iconButton } from './icons.ts'
import { app, ask as api } from './state.ts'
import { bring } from './images.ts'
import { $, ago, ask, attempt, button, confirm, el, menu, putToastBack, toast, topmost } from './ui.ts'
import { cover } from './view.ts'
import { called } from './welcome.ts'
import { draw as drawTabs } from './tabs.ts'

interface File { name: string; project: string | null; changed: number; thumbnail: number | null }
interface Project { name: string; files: number; changed: number | null; place: string | null; agents: string[]; cover: { file: string } | { image: string; w: number; h: number } | null }

const screen = $<HTMLDialogElement>('browser'), grid = $('filegrid'), find = $<HTMLInputElement>('findfile'), DRAG = 'application/x-rbxui-file'
let files: File[] = [], projects: Project[] = []
/** The project being looked in; null at the top. */
let here: string | null = null
/** What a new file is made in: the project on screen, or else the one the open file is in. */
export const newFileProject = () => screen.open ? here : projectOf(app.name)
let does: { newFile: (under: HTMLElement) => void; open: (name: string) => Promise<unknown> }

export function startFiles(d: typeof does) {
  does = d
  $('browse').onclick = () => showFiles(); $('closefiles').onclick = () => screen.close()
  $('newfile').onclick = () => does.newFile($('newfile')); $('newproject').onclick = () => attempt(async () => { const p = await newProject('Create'); if (p !== null) go(p) })
  // With no file there is nothing to go back to. A browser may close it all the same, at a second Escape.
  screen.onclose = () => { putToastBack(screen); behind(false); if (!app.name) showFiles(here) }
  // It is under the tabs, which go on working, so it is not a modal, and Escape is ours to do.
  addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || !screen.open || !app.name || topmost() !== screen || document.querySelector('.menu')) return; if (document.activeElement === find && find.value) return; e.preventDefault(); screen.close() })
  find.oninput = draw
}
const behind = (off: boolean) => { for (const e of document.querySelectorAll<HTMLElement>('body > :is(header, aside, main, #grip, #phonetabs)')) e.inert = off }
function go(to: string | null) { here = to; find.value = ''; draw(); $('browsetitle').focus() }
async function newProject(yes: string): Promise<string | null> { const name = await ask('New project', '', yes); if (!name) return null; const r = await api<{ name: string }>('newproject', { name }); await refresh(); return r.name }

export function showFiles(at: string | null = projectOf(app.name)) {
  if (!screen.open) { find.value = ''; files = []; projects = []; here = at; grid.replaceChildren(); $('closefiles').hidden = !app.name; screen.show(); behind(true); drawTabs(); $('browsetitle').focus() }
  void attempt(refresh)
}
let timer = 0
/** Something was made, moved or taken away. */
export function filesChanged() { if (screen.open) { clearTimeout(timer); timer = window.setTimeout(() => void attempt(refresh), 150) } }

let asked = 0
async function refresh() {
  const mine = ++asked, r = await api<{ files: File[]; projects: Project[] }>('browse'); if (mine !== asked) return
  files = r.files; projects = r.projects; if (here !== null && !projects.some(p => p.name === here)) here = null
  if (screen.open) draw()
  void pictures(mine)
}
/** Those that are missing, or from before the last change. This tab draws them, what is on screen first. */
async function pictures(mine: number) {
  for (const f of [...files].sort((a, b) => Number(b.project === here) - Number(a.project === here))) {
    if (f.thumbnail !== null) continue; if (mine !== asked || !screen.open) return
    try { const { doc } = await api<{ doc: Doc }>(`file?name=${encodeURIComponent(f.name)}`); await api('thumbnail', { name: f.name, changed: f.changed, data: await cover(doc) }) } catch { continue }
    f.thumbnail = f.changed; card(f.name)?.querySelector('.fthumb > .icon')?.replaceWith(image(f))
    if (f.project !== null && here === null) { const p = projects.find(p => p.name === f.project), c = card(`${f.project}/`); if (p && c && !c.contains(document.activeElement)) c.replaceWith(folder(p)) }
  }
}
const card = (name: string) => [...grid.children].find(c => (c as HTMLElement).dataset.name === name)
const image = (f: File) => el('img', { src: `/api/thumbnail?name=${encodeURIComponent(f.name)}&at=${f.thumbnail}`, alt: '', draggable: false })

function draw() {
  // Finding looks everywhere. Otherwise it is the projects and the files in none, or one project's files.
  const words = find.value.trim().toLowerCase(), shown = files.filter(f => words ? f.name.toLowerCase().includes(words) : f.project === here), folders = words || here !== null ? [] : projects
  $('closefiles').hidden = !app.name; $('newproject').hidden = here !== null; title()
  // Focus would be lost with the card it was on.
  const on = document.activeElement?.closest<HTMLElement>('.fcard')?.dataset.name
  grid.replaceChildren(...folders.map(folder), ...shown.map(make))
  if (!shown.length && !folders.length) grid.append(el('p', { className: 'none', textContent: words ? 'No files match.' : here !== null ? 'No files in this project yet. Press New file, or ask your agent to make one here.' : 'No files yet. Press New file, or ask your agent to make something.' }))
  if (on) card(on)?.querySelector<HTMLElement>('.open')?.focus()
}
/** Files, or Files › the project, where Files goes back up and takes a file that is dropped on it. */
function title() {
  const t = $('browsetitle'); if (here === null) return t.replaceChildren('Files')
  const up = el('button', { type: 'button', className: 'crumb', textContent: 'Files', onclick: () => go(null) }), p = projects.find(p => p.name === here); drops(up, null)
  t.replaceChildren(up, el('span', { className: 'sep', textContent: '›' }), here, ...(p?.place ? [el('small', { textContent: `Goes to “${p.place}”` })] : []))
}

/** Somewhere a dragged file can be let go of, to move it there. */
function drops(on: HTMLElement, project: string | null) {
  on.ondragover = e => { if (e.dataTransfer?.types.includes(DRAG)) { e.preventDefault(); on.classList.add('drop') } }
  on.ondragleave = () => on.classList.remove('drop')
  on.ondrop = e => { on.classList.remove('drop'); const name = e.dataTransfer?.getData(DRAG); if (name) { e.preventDefault(); void attempt(() => moveTo(name, project)) } }
}
async function moveTo(name: string, project: string | null) {
  if (projectOf(name) === project) return
  const r = await api<{ name: string; note?: string }>('move', { name, to: project }); await refresh(); toast(`${project === null ? `Moved ${leafOf(r.name)} out of its project` : `Moved ${leafOf(r.name)} to ${project}`}${r.note ? `. ${r.note}` : ''}`, !!r.note)
}
/** Where a file can go: any other project, or out of the one it is in. */
export async function moveMenu(name: string, under: HTMLElement) {
  await refresh(); const from = projectOf(name)
  menu(under, [
    ...projects.filter(p => p.name !== from).map(p => ['folder_open', p.name, () => void attempt(() => moveTo(name, p.name))] as [string, string, () => void]),
    ...(from !== null ? [['close', 'Out of the project', () => void attempt(() => moveTo(name, null))] as [string, string, () => void]] : []),
    ...(projects.some(p => p.name !== from) || from !== null ? [null] : []),
    ['add', 'New project…', () => void attempt(async () => { const p = await newProject('Create and move'); if (p !== null) await moveTo(name, p) })],
  ])
}
export async function removeFile(name: string) {
  const f = files.find(f => f.name === name)
  if (await confirm(`Move “${leafOf(name)}” to Trash?`, `${f ? `Changed ${ago(f.changed)}. ` : ''}It goes in the Trash folder next to your files, so you can still get it back.`, 'Move to Trash')) await api('trash', { name })
}

/** An image as a cover. A wide one fills the card; an icon or a logo is shown whole. */
const picture = (c: { image: string; w: number; h: number }) => el('img', { src: `/api/picture?id=${c.image}`, alt: '', draggable: false, className: c.w / c.h < 1.4 ? 'whole' : '' })

/** Choose what a project is shown by: one of its files, one of its images, or its latest files again. */
async function chooseCover(name: string) {
  const [r] = await Promise.all([api<{ images: Picture[] }>(`images?project=${encodeURIComponent(name)}`), refresh()]), p = projects.find(p => p.name === name); if (!p) return
  const d = el('dialog', { className: 'pictures covers' }), on = p.cover, file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/svg+xml', hidden: true })
  const set = (what: { file?: string; image?: string }) => attempt(async () => { await api('cover', { name, ...what }); d.close(); await refresh() })
  const one = (label: string, thumb: HTMLElement, now: boolean, what: { file?: string; image?: string }) => el('button', { type: 'button', className: now ? 'cover on' : 'cover', ariaPressed: String(now), onclick: () => void set(what) }, thumb, el('span', { textContent: label }))
  const mine = files.filter(f => f.project === name), latest = mine.filter(f => f.thumbnail !== null).slice(0, 4)
  file.onchange = () => { const f = file.files!; void attempt(async () => { const [i] = await bring(f, name); if (i) await set({ image: i.id }) }) }
  d.append(el('h2', { textContent: `Cover for “${name}”` }),
    el('div', { className: 'grid' },
      one('Automatic', el('span', { className: 'fthumb folder' }, ...(latest.length ? latest.map(image) : [icon('folder_open')])), !on, {}),
      ...mine.map(f => one(leafOf(f.name), el('span', { className: 'fthumb' }, f.thumbnail === null ? icon('screen') : image(f)), !!on && 'file' in on && on.file === f.name, { file: f.name })),
      ...r.images.map(i => one(i.name, el('span', { className: 'fthumb' }, picture({ image: i.id, w: i.w, h: i.h })), !!on && 'image' in on && on.image === i.id, { image: i.id }))),
    file, el('menu', {}, button('Add image…', 'add', () => file.click()), el('span', { className: 'grow' }), button('Cancel', '', () => d.close())))
  d.onclose = () => { putToastBack(d); d.remove() }; document.body.append(d); d.showModal(); d.querySelector('.on')?.scrollIntoView({ block: 'nearest' })
}

function folder(p: Project): HTMLElement {
  // Up to four of what is in it, so a project is known by its work and not by an icon.
  // Or the one that was chosen for it.
  const c_ = p.cover, inside = files.filter(f => f.project === p.name && f.thumbnail !== null && (!c_ || 'file' in c_ && c_.file === f.name)).slice(0, 4)
  const thumb = el('span', { className: c_ ? 'fthumb' : 'fthumb folder' }, ...(c_ && 'image' in c_ ? [picture(c_)] : inside.length ? inside.map(image) : [icon('folder_open')]))
  if (p.agents.length) thumb.append(el('span', { className: 'fbadge agent', textContent: `${[...new Set(p.agents.map(called))].join(', ')} at work` }))
  const c = el('div', { className: 'fcard project' }, el('button', { className: 'open', type: 'button', onclick: () => go(p.name) }, thumb, el('b', { textContent: p.name }), el('small', { textContent: `${p.files} file${p.files === 1 ? '' : 's'}${p.changed ? `, changed ${ago(p.changed)}` : ''}` }))), more = iconButton('more_vert', `More for ${p.name}`)
  const options = () => menu(more, [
    ['folder_open', 'Open', () => go(p.name)],
    ['edit', 'Rename…', () => void attempt(async () => { const to = await ask('Rename project', p.name, 'Rename'); if (to && to !== p.name) { await api('renameproject', { name: p.name, to }); await refresh() } })],
    ['image', 'Choose cover…', () => void attempt(() => chooseCover(p.name))],
    null,
    ['delete', 'Move to Trash', () => void attempt(async () => {
      if (!await confirm(`Move “${p.name}” to Trash?`, `${p.files ? `Its ${p.files === 1 ? 'file' : `${p.files} files`} and its images go with it. ` : ''}It goes in the Trash folder next to your files, so you can still get it back. What is on Roblox stays there.`, 'Move to Trash')) return
      await api('trashproject', { name: p.name }); await refresh(); toast(`Moved ${p.name} to Trash`)
    }), true],
  ])
  more.onclick = options; c.append(more); c.dataset.name = `${p.name}/`; c.oncontextmenu = e => { e.preventDefault(); options() }; drops(c, p.name); return c
}
function make(f: File): HTMLElement {
  const thumb = el('span', { className: 'fthumb' }, f.thumbnail === null ? icon('screen') : image(f)), leaf = leafOf(f.name), open = () => void attempt(async () => { if (f.name !== app.name) await does.open(f.name); screen.close() })
  if (f.name === app.name) thumb.append(el('span', { className: 'fbadge', textContent: 'Open' }))
  // Found from anywhere, a file says which project it is in. A link, so it can go in a tab of its own.
  const go_ = el('a', { className: 'open', href: `/?file=${encodeURIComponent(f.name)}`, draggable: false, onclick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open() } }, thumb, el('b', { textContent: leaf }), el('small', { textContent: `${f.project !== null && f.project !== here ? `${f.project}, ` : ''}changed ${ago(f.changed)}`.replace(/^c/, 'C') }))
  const more = iconButton('more_vert', `More for ${leaf}`), c = el('div', { className: f.name === app.name ? 'fcard current' : 'fcard' }, go_, more)
  const options = () => menu(more, [
    ['folder_open', 'Open', open], ['zoom_out_map', 'Open in a new tab', () => window.open(go_.href, '_blank', 'noopener')],
    ['edit', 'Rename…', () => void attempt(async () => { const to = await ask('Rename file', leaf, 'Rename'); if (to && to !== leaf) { await api('rename', { name: f.name, to }); await refresh() } })],
    ['folder_open', 'Move to project…', () => void attempt(() => moveMenu(f.name, more))],
    ...(f.project !== null ? [['image', 'Use as project cover', () => void attempt(async () => { await api('cover', { name: f.project, file: f.name }); await refresh(); toast(`${leaf} is now the cover of ${f.project}`) })] as [string, string, () => void]] : []),
    ['content_copy', 'Duplicate', () => void attempt(async () => { const r = await api<{ name: string }>('duplicate', { name: f.name }); await refresh(); toast(`Made ${leafOf(r.name)}`) })],
    null, ['delete', 'Move to Trash', () => void attempt(async () => { await removeFile(f.name); await refresh() }), true],
  ])
  more.onclick = options; c.oncontextmenu = e => { e.preventDefault(); options() }; c.dataset.name = f.name; c.draggable = true
  c.ondragstart = e => { e.dataTransfer!.setData(DRAG, f.name); e.dataTransfer!.effectAllowed = 'move' }
  return c
}
