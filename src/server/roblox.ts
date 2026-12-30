// Roblox's Open Cloud: whose key it is, and uploading an image with it. Nothing else is asked of it.

import type { Owner, Uploaded } from '../core/images.ts'
import type { Settings } from './settings.ts'

const API = process.env.RBXUI_ROBLOX_API ?? 'https://apis.roblox.com'
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms))

export interface KeyInfo { ready: boolean; note: string; name?: string; owner?: Owner }
let seen: { key: string; group: string; at: number; info: KeyInfo } | null = null

/** What the key is and whether it can upload. Kept a minute, since the settings and every upload ask. */
export async function keyInfo(s: Settings, again = false): Promise<KeyInfo> {
  let key: string; try { key = s.robloxKey } catch (e) { return { ready: false, note: (e as Error).message } }
  const group = s.now.group
  if (!key) return { ready: false, note: 'No key yet. Make one at create.roblox.com under Open Cloud › API keys, with the Assets API system and both Read and Write, and paste it here.' }
  if (!again && seen?.key === key && seen.group === group && Date.now() - seen.at < 60_000) return seen.info
  const info = await look(key, group); seen = { key, group, at: Date.now(), info }; return info
}
async function look(key: string, group: string): Promise<KeyInfo> {
  let r: Response, j: any
  try { r = await fetch(`${API}/api-keys/v1/introspect`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ apiKey: key }), signal: AbortSignal.timeout(15_000) }); j = await r.json().catch(() => ({})) } catch { return { ready: false, note: 'Roblox could not be reached to check the key.' } }
  if (!r.ok) return { ready: false, note: r.status < 500 ? 'Roblox does not know this key. It may have been deleted or made anew.' : 'Roblox could not check the key just now.' }
  const name = typeof j.name === 'string' ? j.name : 'Key', user = String(j.authorizedUserId ?? '')
  if (j.enabled === false) return { ready: false, name, note: `“${name}” is turned off. Keys turn off after 60 days without use: switch it on again in the Creator Dashboard.` }
  if (j.expired === true) return { ready: false, name, note: `“${name}” has expired. Make it anew in the Creator Dashboard.` }
  const asset = (j.scopes ?? []).filter((x: any) => x?.name === 'asset'), ops = asset.flatMap((x: any) => x.operations ?? [])
  if (!ops.includes('write') || !ops.includes('read')) return { ready: false, name, note: `“${name}” may not upload. Give it the Assets API system, with Read and Write.` }
  if (!group && !/^\d+$/.test(user)) return { ready: false, name, note: `“${name}” belongs to a group. Give the group's id below.` }
  return { ready: true, name, owner: group ? `group:${group}` : `user:${user}`, note: `“${name}”. Uploads belong to ${group ? `group ${group}` : `user ${user}`}.` }
}

async function ask(key: string, method: string, path: string, body?: FormData): Promise<any> {
  for (let i = 0; ; i++) {
    const r = await fetch(API + path, { method, headers: { 'x-api-key': key }, body, signal: AbortSignal.timeout(60_000) }), t = await r.text()
    if (r.ok) return t ? JSON.parse(t) : {}
    // Too many at once is said before anything was made, so it is safe to say again.
    if (r.status === 429 && i < 4) { await wait(Math.min(20_000, (Number(r.headers.get('retry-after')) || 2 ** (i + 1)) * 1000)); continue }
    let said = ''; try { const j = JSON.parse(t); said = j.message ?? j.errors?.[0]?.message ?? '' } catch { /* not JSON */ }
    throw new Error(r.status === 401 ? 'Roblox turned the key down. Check it in Settings.' : r.status === 403 ? `Roblox does not allow this key to do that${said ? `: ${said}` : ''}. Check that it has Assets read and write${/group/i.test(said) ? ' for that group' : ''}.` : r.status === 429 ? 'Roblox is getting too many uploads. Try again in a minute.' : `Roblox said: ${said || `${r.status} ${r.statusText}`}`)
  }
}

/** One image up. An image on Roblox can never be changed, so new art is always a new id. */
export async function upload(s: Settings, name: string, file: Buffer, ext: 'png' | 'jpg'): Promise<{ owner: Owner; uploaded: Uploaded }> {
  const info = await keyInfo(s); if (!info.ready) throw new Error(info.note)
  const key = s.robloxKey, [kind, id] = info.owner!.split(':') as ['user' | 'group', string]
  const form = new FormData()
  form.set('request', JSON.stringify({ assetType: 'Image', displayName: name.slice(0, 50), description: 'UI image', creationContext: { creator: { [`${kind}Id`]: id } } }))
  form.set('fileContent', new Blob([file as BlobPart], { type: ext === 'png' ? 'image/png' : 'image/jpeg' }), `image.${ext}`)
  let op = await ask(key, 'POST', '/assets/v1/assets', form); const oid = op.operationId ?? op.path?.split('/').pop()
  for (let i = 0; !op.done && i < 40; i++) { await wait(i < 5 ? 1000 : 2000); op = await ask(key, 'GET', `/assets/v1/operations/${encodeURIComponent(oid)}`) }
  if (!op.done) throw new Error('Roblox has not finished with it after a minute. It may still arrive in your inventory.')
  if (!op.response?.assetId) throw new Error(`Roblox turned it down: ${op.error?.message ?? 'no reason given'}`)
  return { owner: info.owner!, uploaded: { id: String(op.response.assetId), at: Date.now(), state: op.response.moderationResult?.moderationState } }
}
/** What moderation has decided since. */
export async function moderation(s: Settings, id: string): Promise<string | undefined> { return (await ask(s.robloxKey, 'GET', `/assets/v1/assets/${id}`)).moderationResult?.moderationState }
