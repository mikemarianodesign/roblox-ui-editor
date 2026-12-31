// The first screen: is Studio here, and what to start from. Connecting an agent is a dialog of its own, also reached from
// the list of first steps.

import { find } from '../core/agent.ts'
import { DEVICE } from '../core/devices.ts'
import { STARTERS, type Starter } from '../core/starters.ts'
import { icon } from './icons.ts'
import { app, ask } from './state.ts'
import { ago, attempt, button, copyRow, el, putToastBack } from './ui.ts'
import { shoot } from './view.ts'

export interface Start { studio: boolean; system: string; agents: boolean; agentAt: number; agentName: string }
export const about = () => ask<Start>('start')

/** Agents give the name of their program. */
const called = (s: string) => /claude/i.test(s) ? 'Claude' : /codex|openai|chatgpt/i.test(s) ? 'Codex' : s || 'An agent'
const INSTALL = 'https://create.roblox.com/docs/studio/setup'

function studioLine(s: Start) {
  if (s.studio) return el('p', { className: 'status good' }, icon('check'), 'Roblox Studio found: its fonts and images are ready')
  const linux = s.system !== 'darwin' && s.system !== 'win32'
  return el('div', { className: 'status bad' }, icon('close'), el('div', {}, el('b', { textContent: 'Roblox Studio was not found' }), el('p', { textContent: linux ? 'Studio is made for Windows and Mac. Text and built-in images come from its content folder: set RBX_CONTENT to a copy of it and start again.' : 'Text and built-in images come from it. Install Studio, open it once, then check again. If it is somewhere unusual, set RBX_CONTENT to its content folder.' }),
    el('div', { className: 'row' }, ...(linux ? [] : [el('a', { href: INSTALL, target: '_blank', rel: 'noreferrer', textContent: 'Get Studio' })]), button('Check again', 'restart_alt', () => attempt(async () => { if ((await about()).studio) location.reload(); else throw new Error('Still not found') })))))
}

const shots = new Map<string, Promise<string>>()
/** What an example looks like on a phone, once its window is open. */
const shot = (s: Starter) => { let p = shots.get(s.name); if (!p) { const doc = s.doc(); shots.set(s.name, p = shoot(doc, DEVICE.iphone_16_pro!, false, null, false, null, undefined, [find(doc, s.press).id!]).then(r => `data:image/png;base64,${r.png}`)) } return p }

/** Answers once something was chosen, or it was closed. */
export function welcome(start: (name: string, doc?: object) => Promise<unknown>, connect = () => agents()): Promise<void> {
  if (document.querySelector('dialog.welcome')) return Promise.resolve()
  return new Promise(over => {
    const d = el('dialog', { className: 'welcome' }), status = el('div'), go = (f: () => Promise<unknown>) => attempt(async () => { await f(); d.close() })
    const cards = STARTERS.map(s => {
      const pic = el('div', { className: 'pic' }); void shot(s).then(src => pic.append(el('img', { src, alt: '' })), () => pic.remove())
      return el('button', { type: 'button', className: 'choice', onclick: () => void go(() => start(s.name, s.doc())) }, pic, el('b', { textContent: s.name }), el('small', { textContent: s.about }))
    })
    d.append(el('h2', { textContent: 'Roblox UI Editor' }), el('p', { textContent: 'Design Roblox UI here, try it on every screen size, then send it to Studio.' }), status,
      el('h3', { textContent: 'Start from an example' }), el('div', { className: 'choices' }, ...cards),
      el('div', { className: 'others' },
        el('button', { type: 'button', onclick: () => void go(() => start('Untitled')) }, icon('note_add'), el('span', {}, el('b', { textContent: 'Blank file' }), el('small', { textContent: 'One empty ScreenGui' }))),
        el('button', { type: 'button', onclick: () => connect() }, icon('smart_toy'), el('span', {}, el('b', { textContent: 'Connect your agent' }), el('small', { textContent: 'Claude Code, Codex and others can edit with you' })))),
      ...(app.name ? [el('menu', {}, button('Close', '', () => d.close()))] : []))
    d.onclose = () => { putToastBack(d); d.remove(); over() }
    document.body.append(d); d.showModal()
    void attempt(async () => status.replaceChildren(studioLine(await about())))
  })
}

export const agentRows = (at = `${location.origin.replace(/127\.0\.0\.1/, 'localhost')}/mcp`) => [
  copyRow('Claude Code: run this in a terminal', `claude mcp add --transport http --scope user roblox-ui-editor ${at}`), copyRow('ChatGPT, through Codex: run this in a terminal', `codex mcp add roblox-ui-editor --url ${at}`), copyRow('Any other agent: add this as an HTTP MCP server', at)]
const light = (s: Pick<Start, 'agentAt' | 'agentName'>) => el('p', { className: `light${s.agentAt ? ' on' : ''}`, role: 'status' }, el('i'), s.agentAt ? `${called(s.agentName)} is connected${Date.now() - s.agentAt > 60_000 ? `, last here ${ago(s.agentAt)}` : ''}` : 'Waiting for an agent…')

let relight = (_: Start) => {}
/** An agent was just here. */
export const agentHere = (name: string) => relight({ studio: true, system: '', agents: true, agentAt: Date.now(), agentName: name })

export function agents() {
  if (document.querySelector('dialog.agents')) return
  const d = el('dialog', { className: 'agents' }), body = el('div')
  const show = (s: Start) => {
    if (!s.agents) return body.replaceChildren(el('p', { textContent: 'Agents are turned off.' }), button('Let agents see and edit my files', '', () => attempt(async () => { await ask('settings', { agents: true }); show(await about()) })))
    const on = light(s); relight = s => { on.replaceChildren(...light(s).childNodes); on.className = 'light on' }
    body.replaceChildren(on, el('section', {}, el('h3', { textContent: '1. Add this editor to your agent' }), ...agentRows()),
      el('section', {}, el('h3', { textContent: '2. Start a new session and try this' }), copyRow('', app.name ? `In Roblox UI Editor, open “${app.name}” and add a Pets button that opens a window with six pet cards. Match the colors that are there, and check it on a phone and on a computer.` : 'In Roblox UI Editor, make a new file with a Pets button that opens a window with six pet cards. Check it on a phone and on a computer.'),
        el('p', { className: 'note', textContent: 'Keep this tab open: you see each change as it is made, and Undo takes it back. The ChatGPT website can’t reach tools on your computer; Codex can.' })))
  }
  d.append(el('h2', { textContent: 'Connect your agent' }), body, el('menu', {}, button('Done', '', () => d.close())))
  d.onclose = () => { relight = () => {}; putToastBack(d); d.remove() }; document.body.append(d); d.showModal()
  void attempt(async () => show(await about()))
}
