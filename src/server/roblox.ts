// Roblox's Open Cloud: whose key it is, images and packages with it, and a script that saves into a place.

import type { Owner, Uploaded } from '../core/images.ts'
import type { Settings } from './settings.ts'

const API = process.env.RBXUI_ROBLOX_API ?? 'https://apis.roblox.com'
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms))

export interface KeyInfo { /** It may upload. */ ready: boolean; /** It may run a script in a place. */ places?: boolean; note: string; name?: string; owner?: Owner }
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
  const places = (j.scopes ?? []).some((x: any) => /luau-execution-session$/.test(x?.name ?? '') && x.operations?.includes('write'))
  const asset = (j.scopes ?? []).filter((x: any) => x?.name === 'asset'), ops = asset.flatMap((x: any) => x.operations ?? [])
  if (!ops.includes('write') || !ops.includes('read')) return { ready: false, places, name, note: `“${name}” may not upload. Give it the Assets API system, with Read and Write.` }
  if (!group && !/^\d+$/.test(user)) return { ready: false, places, name, note: `“${name}” belongs to a group. Give the group's id below.` }
  return { ready: true, places, name, owner: group ? `group:${group}` : `user:${user}`, note: `“${name}”. Uploads belong to ${group ? `group ${group}` : `user ${user}`}.` }
}

async function ask(key: string, method: string, path: string, body?: FormData | object, needs = 'Assets read and write'): Promise<any> {
  for (let i = 0; ; i++) {
    const r = await fetch(API + path, { method, headers: { 'x-api-key': key, ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}) }, body: body instanceof FormData ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(60_000) }), t = await r.text()
    if (r.ok) return t ? JSON.parse(t) : {}
    // Too many at once is said before anything was made, so it is safe to say again.
    if (r.status === 429 && i < 4) { await wait(Math.min(20_000, (Number(r.headers.get('retry-after')) || 2 ** (i + 1)) * 1000)); continue }
    let said = ''; try { const j = JSON.parse(t); said = j.message ?? j.errors?.[0]?.message ?? '' } catch { /* not JSON */ }
    throw new Error(r.status === 401 ? 'Roblox turned the key down. Check it in Settings.' : r.status === 403 ? `Roblox does not allow this key to do that${said ? `: ${said}` : ''}. Check that it has ${needs}${/group/i.test(said) ? ' for that group' : ''}.` : r.status === 429 ? 'Roblox is getting too many requests. Try again in a minute.' : `Roblox said: ${said || `${r.status} ${r.statusText}`}`)
  }
}

/** One image up. An image on Roblox can never be changed, so new art is always a new id. */
export async function upload(s: Settings, name: string, file: Buffer, ext: 'png' | 'jpg'): Promise<{ owner: Owner; uploaded: Uploaded }> {
  const info = await keyInfo(s); if (!info.ready) throw new Error(info.note)
  const key = s.robloxKey, [kind, id] = info.owner!.split(':') as ['user' | 'group', string]
  const form = new FormData()
  form.set('request', JSON.stringify({ assetType: 'Image', displayName: name.slice(0, 50), description: 'UI image', creationContext: { creator: { [`${kind}Id`]: id } } }))
  form.set('fileContent', new Blob([file as BlobPart], { type: ext === 'png' ? 'image/png' : 'image/jpeg' }), `image.${ext}`)
  const r = await finish(key, await ask(key, 'POST', '/assets/v1/assets', form))
  return { owner: info.owner!, uploaded: { id: String(r.assetId), at: Date.now(), state: r.moderationResult?.moderationState } }
}
async function finish(key: string, op: any): Promise<any> {
  const oid = op.operationId ?? op.path?.split('/').pop()
  for (let i = 0; !op.done && i < 40; i++) { await wait(i < 5 ? 1000 : 2000); op = await ask(key, 'GET', `/assets/v1/operations/${encodeURIComponent(oid)}`) }
  if (!op.done) throw new Error('Roblox has not finished with it after a minute. It may still arrive in your inventory.')
  if (!op.response?.assetId) throw new Error(`Roblox turned it down: ${op.error?.message ?? 'no reason given'}`)
  return op.response
}
/** What moderation has decided since. */
export async function moderation(s: Settings, id: string): Promise<string | undefined> { return (await ask(s.robloxKey, 'GET', `/assets/v1/assets/${id}`)).moderationResult?.moderationState }

/** A screen as a package: a new one, or a new version of the one with this id. */
export async function pack(s: Settings, name: string, file: string, asset?: string): Promise<{ owner: Owner; id: string; version: string }> {
  const info = await keyInfo(s); if (!info.ready) throw new Error(info.note)
  const key = s.robloxKey, [kind, id] = info.owner!.split(':') as ['user' | 'group', string], form = new FormData()
  form.set('request', JSON.stringify({ assetType: 'Model', ...(asset ? { assetId: asset } : { displayName: name.slice(0, 50), description: 'UI screen', creationContext: { creator: { [`${kind}Id`]: id } } }) }))
  form.set('fileContent', new Blob([file], { type: 'model/x-rbxm' }), 'screen.rbxmx')
  const r = await finish(key, await ask(key, asset ? 'PATCH' : 'POST', `/assets/v1/assets${asset ? `/${asset}` : ''}`, form))
  return { owner: info.owner!, id: String(r.assetId), version: String(r.revisionId ?? '') }
}

export interface Place { place: string; universe: string; name: string }
/** The place behind an id or an address from the Creator Dashboard or roblox.com. Only the id is sent. */
export async function findPlace(said: string, s: Settings): Promise<Place> {
  const t = said.trim(), place = /^\d{1,20}$/.test(t) ? t : /(?:\/places\/|\/games\/|[?&]placeId=)(\d{1,20})/i.exec(t)?.[1]
  if (!place) throw new Error('Give a place ID, or the address of the place')
  const get = async (url: string) => { const r = await fetch(url, { signal: AbortSignal.timeout(15_000) }); return r.ok ? await r.json() as any : null }
  const universe = String((await get(`${API}/universes/v1/places/${place}/universe`).catch(() => { throw new Error('Roblox could not be reached') }))?.universeId ?? ''); if (!/^\d+$/.test(universe)) throw new Error(`Roblox has no place ${place}`)
  // The public name of a private experience is hidden, but the owner's key may see it.
  let key = ''; try { key = s.robloxKey } catch { /* said in the panel */ }
  const name = key ? (await ask(key, 'GET', `/cloud/v2/universes/${universe}/places/${place}`).catch(() => null))?.displayName : ''
  return { place, universe, name: typeof name === 'string' && name.trim() ? name : `Place ${place}` }
}

export const NEEDS = 'the luau-execution-sessions API system with Write, for this experience'
/** Roblox gave up, or said nothing useful. A save may have gone through all the same: seen on a real place, Dec 30 2026. */
export class Unsure extends Error {}
/** Run a script on the place as it was last saved, published or not, and give back what it returns. */
export async function run(s: Settings, p: Place, script: string): Promise<any> {
  const key = s.robloxKey; if (!key) throw new Error((await keyInfo(s)).note)
  if (Buffer.byteLength(script) > 4e6) throw new Error('This file is too large for Roblox to take at once (4 MB)')
  // Named by its number, so a save never goes on top of an older one.
  const newest = String((await ask(key, 'GET', `/assets/v1/assets/${p.place}`)).revisionId ?? ''); if (!/^\d+$/.test(newest)) throw new Error('Roblox did not say which version of the place is the newest')
  const t = await ask(key, 'POST', `/cloud/v2/universes/${p.universe}/places/${p.place}/versions/${newest}/luau-execution-session-tasks`, { script, timeout: '120s' }, NEEDS)
  if (!/^universes\/\d+\/places\/\d+\/[\w/-]+$/.test(t.path ?? '')) throw new Error('Roblox did not start the script')
  for (let i = 0; i < 75; i++) {
    await wait(i < 5 ? 1000 : 2000); const j = await ask(key, 'GET', `/cloud/v2/${t.path}`, undefined, NEEDS)
    if (j.state === 'COMPLETE') return j.output?.results?.[0]
    if (j.state === 'FAILED' || j.state === 'CANCELLED') { const m = String(j.error?.message ?? j.error?.code ?? ''), known = failed(m); throw known ? new Error(known) : new Unsure(`Roblox could not save the place: ${m.slice(0, 300) || 'no reason given'}`) }
  }
  throw new Unsure('Roblox has not finished after two minutes. It may still save: look at the place before trying again.')
}
const failed = (m: string) => /team ?create/i.test(m) ? 'Roblox can’t save the place while someone has it open in Team Create. Close it in Studio and sync again.' : /form data is null/i.test(m) ? 'Roblox could not save the place. It does this with places over about 8 MB; use a package instead.' : ''
