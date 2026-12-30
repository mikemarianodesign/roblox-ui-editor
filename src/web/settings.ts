// Agents, Roblox and image making. Keys go to the server and never come back.

import { ago, attempt, button, $, el, toast } from './ui.ts'
import { ask } from './state.ts'
import { loadImages } from './images.ts'

export async function settings() {
  if (document.querySelector('dialog.settings')) return
  const d = el('dialog', { className: 'settings' }), body = el('div'), at = `${location.origin.replace(/127\.0\.0\.1/, 'localhost')}/mcp`
  const line = (what: string, code: string) => el('div', { className: 'code' }, el('small', { textContent: what }), el('code', { textContent: code }), button('Copy', 'content_copy', () => attempt(async () => { await navigator.clipboard.writeText(code); toast('Copied') })))
  const check = (on: boolean, say: string, key: string) => { const i = el('input', { type: 'checkbox', checked: on }); i.onchange = () => save({ [key]: i.checked }); return el('label', { className: 'check' }, i, say) }
  const secret = (has: boolean, key: string, name: string) => {
    const i = el('input', { type: 'password', placeholder: has ? 'Saved. Paste a new one to replace it' : 'Paste it here', autocomplete: 'off', ariaLabel: name }); i.onchange = () => { if (i.value.trim()) save({ [key]: i.value }) }
    return el('div', { className: 'pair wide' }, i, ...(has ? [button('Remove', '', () => save(key === 'robloxKey' ? { robloxKey: '', robloxKeyFile: '' } : { [key]: '' }))] : []))
  }
  const said = (ready: boolean, note: string) => el('p', { className: ready ? 'note good' : 'note', textContent: note })
  const save = (v: object) => attempt(async () => { try { show(await ask('settings', v)); toast('Saved') } catch (e) { show(await ask('settings')); throw e } finally { void loadImages().catch(() => {}) } })
  const show = (s: any) => {
    const group = el('input', { value: s.group, placeholder: 'Your own account', inputMode: 'numeric', ariaLabel: 'Group ID' }); group.onchange = () => save({ group: group.value })
    const by = el('select', { ariaLabel: 'Image generation' }, new Option('Whichever is set up', 'auto'), new Option('ChatGPT', 'chatgpt'), new Option('OpenAI API key', 'openai'), new Option('Off', 'off')); by.value = s.images; by.onchange = () => save({ images: by.value })
    body.replaceChildren(
      el('section', {}, el('h3', { textContent: 'Agents' }), check(s.agents, 'Let agents see and edit my files', 'agents'),
        ...(s.agents ? [line('Claude Code: run this in a terminal', `claude mcp add --transport http --scope user roblox-ui-web ${at}`), line('ChatGPT, through Codex: run this in a terminal', `codex mcp add roblox-ui-web --url ${at}`), line('Any other agent: add this as an HTTP MCP server', at),
          el('p', { className: 'note', textContent: s.agentAt ? `An agent was last here ${ago(s.agentAt)}.` : 'Start a new session after adding it. The ChatGPT website can’t reach tools on your computer; Codex can.' })] : [])),
      el('section', {}, el('h3', { textContent: 'Roblox' }), said(s.roblox.ready, s.roblox.note), el('label', { className: 'stack' }, 'Open Cloud API key', secret(s.has.roblox, 'robloxKey', 'Roblox API key')), ...(s.keyFile ? [el('small', { textContent: `Read from ${s.keyFile}` })] : []),
        el('label', { className: 'stack' }, 'Upload for a group (its ID)', group), check(s.uploads, 'Let agents upload images without asking me', 'uploads'), check(s.syncs, 'Let agents sync without asking me', 'syncs')),
      el('section', {}, el('h3', { textContent: 'Image generation' }), el('label', { className: 'stack' }, 'Generate with', by), said(s.maker.chatgpt.ready, `ChatGPT: ${s.maker.chatgpt.note}`), el('label', { className: 'stack' }, 'OpenAI API key', secret(s.has.openai, 'openaiKey', 'OpenAI API key')), said(s.maker.openai.ready, s.maker.openai.note)))
  }
  d.append(el('h2', { textContent: 'Settings' }), body, el('menu', {}, button('Done', '', () => d.close())))
  d.onclose = () => { if (d.contains($('toast'))) $('stage').append($('toast')); d.remove() }; body.append(el('p', { textContent: 'Checking…' })); document.body.append(d); d.showModal()
  await attempt(async () => show(await ask('settings')))
}
