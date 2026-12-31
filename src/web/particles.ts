// Particles to choose from, each shown as it moves.

import { newId, type Edit } from '../core/edits.ts'
import { LOCAL, type Picture } from '../core/images.ts'
import { CLASSES, isButton, type Node, type Value } from '../core/model.ts'
import { projectOf } from '../core/names.ts'
import { emitter, PRESETS, type Preset } from '../core/particles.ts'
import { loadImages } from './images.ts'
import { above, app, ask, commit, node, whole } from './state.ts'
import { attempt, button, el, putToastBack } from './ui.ts'
import { trailer } from './view.ts'

/** Choose a preset, or an empty one. */
export function presets(title: string, pick: (p: Preset | null) => void) {
  const d = el('dialog', { className: 'pictures presets' }), one = (name: string, about: string, p: Preset | null) => {
    const c = el('canvas'), b = el('button', { type: 'button', className: 'preset', onclick: () => { d.close(); pick(p) } }, c, el('b', { textContent: name }), el('small', { textContent: about }))
    c.style.width = '100%'; c.style.height = '96px'; if (p) requestAnimationFrame(() => attempt(() => trailer(c, p, c.clientWidth, 96))); return b
  }
  d.append(el('h2', { textContent: title }), el('div', { className: 'presetgrid' }, ...PRESETS.map(p => one(p.name, p.about, p)), one('Blank', 'Roblox’s defaults, for an image of your own', null)), el('menu', {}, button('Cancel', '', () => d.close())))
  d.onclose = () => { putToastBack(d); d.remove() }; document.body.append(d); d.showModal()
}
/** The preset's texture, as one of the images of this project. */
async function held(p: Preset): Promise<string> {
  const file = await (await fetch(`/src/particles/${p.texture}.png`)).blob(), data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1]!); r.onerror = () => no(new Error('The preset could not be read')); r.readAsDataURL(file) })
  const made = await ask<Picture>('import', { name: p.texture, data, project: projectOf(app.name) }); await loadImages(); return LOCAL + made.id
}
/** A new emitter in this element. A burst in a button goes off with it; elsewhere, when its window opens. */
export const add = (id: string) => presets('Add particles', p => attempt(async () => {
  const home = node(id); if (!home) return
  if (!p) return commit([{ op: 'add', parent: id, node: { class: 'ParticleEmitter2D', id: newId(), name: 'Particles', props: {} } }])
  const n = emitter(p, await held(p), p.burst ? { on: isButton(home) || above(id).some(isButton) ? 'Press' : 'Open', count: p.burst } : undefined); commit([{ op: 'add', parent: id, node: { ...n, id: newId() } }])
}))
/** Another preset in its place. When it goes off stays, if it already waits for something. */
export const change = (id: string) => presets('Change preset', p => attempt(async () => {
  const was = whole(id), none: Record<string, Value | null> = Object.fromEntries(Object.keys(CLASSES.ParticleEmitter2D!).map(k => [k, null])); if (!was) return
  const n: Node = p ? emitter(p, await held(p), was.burst ?? (p.burst ? { on: 'Open', count: p.burst } : undefined)) : { class: 'ParticleEmitter2D', name: 'Particles', props: {} }
  const e: Edit = { op: 'set', id, props: { ...none, ...n.props }, ...(id.includes('/') ? {} : { name: n.name! }), ...(n.burst ? { burst: n.burst } : {}) }; commit([e])
}))
