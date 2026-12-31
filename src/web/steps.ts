// First steps: a small list on the canvas that ticks itself off. Kept in this browser.

import { icon, iconButton } from './icons.ts'
import { app, keep, saved, watch } from './state.ts'
import { $, el } from './ui.ts'
import { playing } from './view.ts'

const STEPS = { change: 'Change something', play: 'Press Play', agent: 'Connect an agent', studio: 'Send it to Studio' }
export type Step = keyof typeof STEPS
const done = new Set(saved('steps', '').split(' ').filter(Boolean)), card = el('div', { id: 'steps', hidden: true })
let run: Record<Step, () => void>

export const stepping = () => !card.hidden
export function tick(s: Step) { if (done.has(s)) return; done.add(s); keep('steps', [...done].join(' ')); draw() }
export function showSteps(on: boolean) { keep('showsteps', on ? '1' : ''); draw() }
function draw() {
  card.hidden = saved('showsteps', '') !== '1'; if (card.hidden) return
  const all = Object.keys(STEPS) as Step[], n = all.filter(s => done.has(s)).length, hide = iconButton('close', 'Hide first steps', () => showSteps(false))
  card.replaceChildren(el('header', {}, el('b', { textContent: n === all.length ? 'That’s everything' : 'First steps' }), el('small', { textContent: `${n} of ${all.length}` }), hide),
    ...all.map(s => { const b = el('button', { type: 'button', className: done.has(s) ? 'done' : '', onclick: () => { b.blur(); run[s]() } }, el('i', { className: 'tick' }, ...(done.has(s) ? [icon('check')] : [])), STEPS[s]); b.ariaLabel = `${STEPS[s]}${done.has(s) ? ', done' : ''}`; return b }))
}
/** What each one does when it is clicked. */
export function beginSteps(does: Record<Step, () => void>) {
  run = does; $('stage').append(card); draw()
  // The canvas takes every press on it that nothing else does.
  card.addEventListener('pointerdown', e => e.stopPropagation())
  watch(() => { if (app.canUndo) tick('change'); if (playing()) tick('play') })
}
