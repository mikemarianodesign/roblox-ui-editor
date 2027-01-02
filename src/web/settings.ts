// Agents, Roblox and image making. Keys go to the server and never come back.

import { ago, attempt, button, el, putToastBack, toast } from './ui.ts'
import { ask, keep, paintPlaying, PLAYING, saved } from './state.ts'
import { loadImages } from './images.ts'
import { agentRows } from './welcome.ts'

/** Buttons under Help, from the page. */
let help: () => Node[] = () => []
export const setHelp = (f: () => Node[]) => { help = f }
export async function settings() {
  if (document.querySelector('dialog.settings')) return
  const d = el('dialog', { className: 'settings' }), body = el('div')
  const check = (on: boolean, say: string, key: string) => { const i = el('input', { type: 'checkbox', checked: on }); i.onchange = () => save({ [key]: i.checked }); return el('label', { className: 'check' }, i, say) }
  const secret = (has: boolean, key: string, name: string) => {
    const i = el('input', { type: 'password', placeholder: has ? 'Saved. Paste a new one to replace it' : 'Paste it here', autocomplete: 'off', ariaLabel: name }); i.onchange = () => { if (i.value.trim()) save({ [key]: i.value }) }
    return el('div', { className: 'pair wide' }, i, ...(has ? [button('Remove', '', () => save(key === 'robloxKey' ? { robloxKey: '', robloxKeyFile: '' } : { [key]: '' }))] : []))
  }
  const said = (ready: boolean, note: string) => el('p', { className: ready ? 'note good' : 'note', textContent: note })
  const save = (v: object) => attempt(async () => { try { show(await ask('settings', v)); toast('Saved') } catch (e) { show(await ask('settings')); throw e } finally { void loadImages().catch(() => {}) } })
  const show = (s: any) => {
    const group = el('input', { value: s.group, placeholder: 'Your own account', inputMode: 'numeric', ariaLabel: 'Group ID' }); group.onchange = () => save({ group: group.value })
    const by = el('select', { ariaLabel: 'Image generation' }, new Option('Whichever is set up', 'auto'), new Option('ChatGPT', 'chatgpt'), new Option('OpenAI API key', 'openai'), new Option('Gemini API key', 'gemini'), new Option('Off', 'off')); by.value = s.images; by.onchange = () => save({ images: by.value })
    // Kept in this browser, as the open panels are.
    const pick = el('input', { type: 'color', ariaLabel: 'Canvas color in Play' }), hex = el('input', { type: 'text', spellcheck: false, maxLength: 7, ariaLabel: 'Canvas color in Play, as hex' })
    const shown = () => { pick.value = saved('playing', PLAYING); hex.value = pick.value.toUpperCase() }, use = (v: string) => { keep('playing', v); paintPlaying(); shown() }
    pick.oninput = () => use(pick.value); hex.onfocus = () => hex.select(); shown()
    hex.onchange = () => { let v = hex.value.trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map(x => x + x).join(''); if (/^#[0-9a-f]{6}$/i.test(v)) use(v.toLowerCase()); else shown() }
    body.replaceChildren(
      el('section', {}, el('h3', { textContent: 'Play' }), el('div', { className: 'stack' }, 'Canvas color while playing', el('div', { className: 'pair wide' }, el('div', { className: 'swatch' }, pick, hex), button('Reset', '', () => use(PLAYING))))),
      el('section', {}, el('h3', { textContent: 'Agents' }), check(s.agents, 'Let agents see and edit my files', 'agents'),
        ...(s.agents ? [...agentRows(),
          el('p', { className: 'note', textContent: s.agentAt ? `An agent was last here ${ago(s.agentAt)}.` : 'Start a new session after adding it. The ChatGPT website can’t reach tools on your computer; Codex can.' })] : [])),
      el('section', {}, el('h3', { textContent: 'Roblox' }), said(s.roblox.ready, s.roblox.note), el('label', { className: 'stack' }, 'Open Cloud API key', secret(s.has.roblox, 'robloxKey', 'Roblox API key')), ...(s.keyFile ? [el('small', { textContent: `Read from ${s.keyFile}` })] : []),
        el('label', { className: 'stack' }, 'Upload for a group (its ID)', group), check(s.uploads, 'Let agents upload images without asking me', 'uploads'), check(s.syncs, 'Let agents sync without asking me', 'syncs'),
        ...(!s.syncs && s.letIn.length ? [el('div', { className: 'stack' }, el('small', { textContent: `Agents may already write to ${s.letIn.join(', ')}.` }), button('Ask me again', '', () => save({ places: {} })))] : [])),
      el('section', {}, el('h3', { textContent: 'Image generation' }), el('label', { className: 'stack' }, 'Generate with', by), said(s.maker.chatgpt.ready, `ChatGPT: ${s.maker.chatgpt.note}`), el('label', { className: 'stack' }, 'OpenAI API key', secret(s.has.openai, 'openaiKey', 'OpenAI API key')), said(s.maker.openai.ready, s.maker.openai.note),
        el('label', { className: 'stack' }, 'Gemini API key', secret(s.has.gemini, 'geminiKey', 'Gemini API key')), said(s.maker.gemini.ready, s.maker.gemini.note)),
      el('section', {}, el('h3', { textContent: 'Help' }), el('div', { className: 'pair wide helps' }, ...help().map(b => { b.addEventListener('click', () => d.close()); return b }))))
  }
  d.append(el('h2', { textContent: 'Settings' }), body, el('menu', {}, button('Done', '', () => d.close())))
  d.onclose = () => { putToastBack(d); d.remove() }; body.append(el('p', { textContent: 'Checking…' })); document.body.append(d); d.showModal()
  await attempt(async () => show(await ask('settings')))
}
