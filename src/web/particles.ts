// Particles to choose from, each shown as it moves.

import { newId, type Edit } from '../core/edits.ts'
import { LOCAL, type Picture } from '../core/images.ts'
import { CLASSES, isButton, type Node, type Value } from '../core/model.ts'
import { projectOf } from '../core/names.ts'
import { EFFECTS, effectsIn, fitting, layered, type Effect } from '../core/effects.ts'
import { emitter, PRESETS, type Preset } from '../core/particles.ts'
import { loadImages } from './images.ts'
import { above, app, ask, commit, node, whole } from './state.ts'
import { attempt, button, el, putToastBack } from './ui.ts'
import { boxOf, trailer } from './view.ts'

/** Choose an effect, a preset, or an empty one. */
export function presets(title: string, pick: (p: Preset | null) => void, whole?: (e: Effect) => void) {
  const d = el('dialog', { className: 'pictures presets' }), one = (name: string, about: string, p: Preset | null, e?: Effect) => {
    const c = el('canvas'), b = el('button', { type: 'button', className: 'preset', onclick: () => { d.close(); e ? whole!(e) : pick(p) } }, c, el('b', { textContent: name }), el('small', { textContent: about }))
    c.style.width = '100%'; const h = e ? 150 : 96; c.style.height = `${h}px`; if (e || p) requestAnimationFrame(() => attempt(() => trailer(c, e ? layered(e, t => t, { on: 'Open' }) : [emitter(p!, p!.texture, p!.burst ? { on: 'Open', count: Math.round(p!.burst * 0.6) } : undefined)], c.clientWidth, h, !!e))); return b
  }
  d.append(el('h2', { textContent: title }), ...(whole ? [el('h3', { textContent: 'Effects' }), el('div', { className: 'presetgrid big' }, ...EFFECTS.map(e => one(e.name, e.about, null, e))), el('h3', { textContent: 'Particles' })] : []), el('div', { className: 'presetgrid' }, ...PRESETS.map(p => one(p.name, p.about, p)), one('Blank', 'Roblox’s defaults, for an image of your own', null)), el('menu', {}, button('Cancel', '', () => d.close())))
  d.onclose = () => { putToastBack(d); d.remove() }; document.body.append(d); d.showModal()
}
/** The preset's texture, as one of the images of this project. */
async function held(p: { texture: string }): Promise<string> {
  const file = await (await fetch(`/src/particles/${p.texture}.png`)).blob(), data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1]!); r.onerror = () => no(new Error('The preset could not be read')); r.readAsDataURL(file) })
  const made = await ask<Picture>('import', { name: p.texture, data, project: projectOf(app.name) }); await loadImages(); return LOCAL + made.id
}
/** A new emitter in this element. A burst in a button goes off with it; elsewhere, when its window opens. */
export const add = (id: string) => presets('Add particles', p => attempt(async () => {
  const home = node(id); if (!home) return
  if (!p) return commit([{ op: 'add', parent: id, node: { class: 'ParticleEmitter2D', id: newId(), name: 'Particles', props: {} } }])
  const n = emitter(p, await held(p), p.burst ? { on: goes(home), count: p.burst } : undefined); commit([{ op: 'add', parent: id, node: { ...n, id: newId() } }])
}), e => attempt(async () => {
  const home = node(id); if (home) commit((await layers(e, home, goes(home))).map(n => ({ op: 'add', parent: id, node: n })))
}))
const goes = (home: Node) => isButton(home) || above(home.id!).some(isButton) ? 'Press' as const : 'Open' as const
/** All the emitters of an effect, as big as this element wants them. A second one of the same gets a number. */
async function layers(e: Effect, home: Node, on: 'Press' | 'Open', button?: string, k?: number): Promise<Node[]> {
  const art = new Map<string, string>(); for (const p of e.parts) if (!art.has(p.texture)) art.set(p.texture, await held(p))
  const b = boxOf(home.id!), names = new Set(effectsIn(home.children ?? []).map(g => g.name)); let name = e.name; for (let i = 2; names.has(name); i++) name = `${e.name} ${i}`
  return layered(e, t => art.get(t)!, { on, ...(button ? { button } : {}) }, k ?? (b ? fitting(b.w / b.k, b.h / b.k) : 1)).map(n => ({ ...n, id: newId(), name: n.name!.replace(e.name, name) }))
}
/** Another effect in the place of this one. */
export const exchange = (id: string, was: Node[]) => presets('Change effect', p => attempt(async () => {
  const home = node(id); if (!home) return; const b = was.map(n => whole(n.id!)?.burst).find(Boolean), out: Edit[] = was.map(n => ({ op: 'delete', id: n.id! }))
  const n: Node = p ? emitter(p, await held(p), p.burst ? { on: b?.on ?? goes(home), count: p.burst, ...(b?.button ? { button: b.button } : {}) } : undefined) : { class: 'ParticleEmitter2D', name: 'Particles', props: {} }; commit([...out, { op: 'add', parent: id, node: { ...n, id: newId() } }])
}), e => attempt(async () => {
  const home = node(id); if (!home) return; const b = was.map(n => whole(n.id!)?.burst).find(Boolean), gone = new Set(was.map(n => n.id))
  commit([...was.map((n): Edit => ({ op: 'delete', id: n.id! })), ...(await layers(e, { ...home, children: home.children?.filter(c => !gone.has(c.id)) ?? [] }, b?.on ?? goes(home), b?.button)).map((n): Edit => ({ op: 'add', parent: id, node: n }))])
}))
/** Another preset in its place. When it goes off stays, if it already waits for something. */
export const change = (id: string) => presets('Change preset', p => attempt(async () => {
  const was = whole(id), none: Record<string, Value | null> = Object.fromEntries(Object.keys(CLASSES.ParticleEmitter2D!).map(k => [k, null])); if (!was) return
  const n: Node = p ? emitter(p, await held(p), was.burst ?? (p.burst ? { on: 'Open', count: p.burst } : undefined)) : { class: 'ParticleEmitter2D', name: 'Particles', props: {} }
  const e: Edit = { op: 'set', id, props: { ...none, ...n.props }, ...(id.includes('/') ? {} : { name: n.name! }), ...(n.burst ? { burst: n.burst } : {}) }; commit([e])
}))
