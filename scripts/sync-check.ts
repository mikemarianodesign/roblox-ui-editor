// Do the three ways into Roblox work with a plain API key? Studio is not involved.
//   node scripts/sync-check.ts image                      upload a picture
//   node scripts/sync-check.ts package                    upload the shop screen as a package, then a second version of it
//   node scripts/sync-check.ts place --yes                write the shop screen into the TEST place, and read it back
// The key comes from the macOS Keychain (service roblox-open-cloud) ROBLOX_API_KEY, or the file named by keyFile
// in spike/sync.json, which holds the rest too.

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { shopScene } from '../spike/scenes.ts'
import { toLuau, toRbxmx } from '../src/core/export.ts'
import type { Node } from '../src/core/model.ts'

const API = 'https://apis.roblox.com'
const SETUP = 'spike/sync.json'
if (!existsSync(SETUP)) { writeFileSync(SETUP, JSON.stringify({ userId: '', groupId: '', universeId: '', placeId: '', keyFile: '' }, null, 2) + '\n'); console.log(`Fill in ${SETUP}: userId (or groupId) owns the uploads; universeId and placeId are an empty TEST place.`); process.exit(1) }
const setup = JSON.parse(readFileSync(SETUP, 'utf8')) as Record<string, string>
const key = process.env.ROBLOX_API_KEY || (() => { try { return execFileSync('security', ['find-generic-password', '-s', 'roblox-open-cloud', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return setup.keyFile && existsSync(setup.keyFile) ? readFileSync(setup.keyFile, 'utf8').trim() : '' } })()
if (!key) { console.log('No API key in the Keychain (service roblox-open-cloud) or ROBLOX_API_KEY.'); process.exit(1) }
const [what, ...flags] = process.argv.slice(2)
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms))
const need = (...names: string[]) => { for (const n of names) if (!/^\d+$/.test(setup[n] ?? '')) throw new Error(`${SETUP} needs ${n}`) }

async function ask(method: string, path: string, body?: FormData | object): Promise<any> {
  const form = body instanceof FormData
  const r = await fetch(API + path, { method, headers: { 'x-api-key': key, ...(body && !form ? { 'content-type': 'application/json' } : {}) }, body: form ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(30_000) })
  const t = await r.text()
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${t.slice(0, 500)}`)
  return t ? JSON.parse(t) : {}
}

async function upload(assetType: 'Image' | 'Model', name: string, file: Buffer | string, type: string, assetId?: string) {
  if (!setup.groupId) need('userId')
  const creator = setup.groupId ? { groupId: setup.groupId } : { userId: setup.userId }
  const form = new FormData()
  form.set('request', JSON.stringify({ assetType, ...(assetId ? { assetId } : { displayName: name, description: 'Roblox UI web editor sync test', creationContext: { creator } }) }))
  form.set('fileContent', new Blob([file as BlobPart], { type }), assetType === 'Image' ? 'picture.png' : 'screen.rbxmx')
  const t0 = Date.now()
  let op = await ask(assetId ? 'PATCH' : 'POST', `/assets/v1/assets${assetId ? `/${assetId}` : ''}`, form)
  const id = op.operationId ?? op.path?.split('/').pop()
  for (let i = 0; !op.done && i < 25; i++) { await wait(1500); op = await ask('GET', `/assets/v1/operations/${id}`) }
  if (!op.done) throw new Error(`Still not finished: operation ${id}`)
  if (!op.response) throw new Error(`Refused: ${JSON.stringify(op.error ?? op.status ?? op)}`)
  console.log(`${assetType} ${assetId ? 'updated' : 'created'}: asset ${op.response.assetId}, version ${op.response.revisionId}, moderation ${op.response.moderationResult?.moderationState ?? 'not said'}, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  return op.response.assetId as string
}

async function luau(script: string): Promise<any> {
  need('universeId', 'placeId')
  const t = await ask('POST', `/cloud/v2/universes/${setup.universeId}/places/${setup.placeId}/luau-execution-session-tasks`, { script, timeout: '60s' })
  for (let i = 0; i < 30; i++) {
    await wait(2000)
    const s = await ask('GET', `/cloud/v2/${t.path}`)
    if (s.state === 'COMPLETE') return s.output?.results?.[0]
    if (s.state === 'FAILED' || s.state === 'CANCELLED') throw new Error(`Task ${s.state}: ${JSON.stringify(s.error)}`)
  }
  throw new Error('The task did not finish in a minute')
}

const count = (n: Node): number => 1 + (n.children ?? []).reduce((a, c) => a + count(c), 0)

if (what === 'image') {
  await upload('Image', 'UI sync test', readFileSync('/Applications/RobloxStudio.app/Contents/Resources/content/textures/ui/RoundedRect8px.png'), 'image/png')
} else if (what === 'package') {
  const id = await upload('Model', 'UI sync test shop', toRbxmx([shopScene]), 'model/x-rbxm')
  await upload('Model', 'UI sync test shop', toRbxmx([{ ...shopScene, name: 'ShopV2' }]), 'model/x-rbxm', id)
} else if (what === 'place') {
  if (!flags.includes('--yes')) { console.log(`This saves over place ${setup.placeId || '(none set)'}. Use an empty test place, then add --yes.`); process.exit(1) }
  // Looks first: a place that already holds something is left alone.
  const before = await luau('local n=0 for _,i in workspace:GetDescendants() do if i:IsA("BasePart") and not i:IsA("Terrain") then n+=1 end end return {parts=n,scripts=#game:GetService("ServerScriptService"):GetDescendants()}')
  console.log('in the place now:', before)
  if (before.parts > 5 || before.scripts > 0) throw new Error('That is not an empty test place, so nothing was changed')
  const name = 'SyncTestShop'
  await luau(`local ui=(function() ${toLuau({ ...shopScene, name })} end)()
local sg=game:GetService("StarterGui") local old=sg:FindFirstChild("${name}") if old then old:Destroy() end
ui.Parent=sg game:GetService("AssetService"):SavePlaceAsync({SaveWithoutPublish=true}) return "saved"`)
  const after = await luau(`local g=game:GetService("StarterGui"):FindFirstChild("${name}") return {found=g~=nil,instances=g and #g:GetDescendants()+1 or 0,version=game.PlaceVersion}`)
  console.log('a fresh task sees:', after, 'expected', count(shopScene), after.instances === count(shopScene) ? 'OK' : '(a save without publishing may not be what a new task opens)')
} else console.log('Say which: image, package, or place --yes')
