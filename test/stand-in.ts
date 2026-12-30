// Roblox's Open Cloud, as far as this tool asks it for anything. Also by itself, to try the editor by hand:
//   node test/stand-in.ts 47700, then npm start with RBXUI_ROBLOX_API=http://127.0.0.1:47700 and folders of its own
import { createServer } from 'node:http'

export interface StandIn { port: number; packages: { method: string; asset?: string; body: string }[]; scripts: string[]; /** What the next scripts return, in turn: a result, or an error. */ next: (object | string)[]; scopes: { name: string; operations: string[] }[]; close: () => void }
export async function standIn(port = 0): Promise<StandIn> {
  const assets = new Map<string, number>(), me: StandIn = { port, packages: [], scripts: [], next: [], scopes: [{ name: 'asset', operations: ['read', 'write'] }, { name: 'universe.place.luau-execution-session', operations: ['write'] }], close: () => { s.close(); s.closeAllConnections() } }
  const s = createServer((q, r) => {
    const b: Buffer[] = []; q.on('data', d => b.push(d)).on('end', () => {
      const send = (v: object, code = 200) => r.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(v)), body = Buffer.concat(b).toString('utf8'), u = q.url!
      if (u.endsWith('/introspect')) return send({ name: 'Test key', authorizedUserId: 77, enabled: true, expired: false, scopes: me.scopes })
      if (/^\/universes\/v1\/places\/\d+\/universe$/.test(u)) return send({ universeId: u.includes('/404/') ? null : 5 })
      if (!q.headers['x-api-key']) return send({ message: 'no key' }, 401)
      if (/luau-execution-session-tasks$/.test(u) && q.method === 'POST') { me.scripts.push(JSON.parse(body).script); return send({ path: `${u.slice('/cloud/v2/'.length).replace(/\/luau.*/, '')}/luau-execution-sessions/a-1/tasks/b-${me.scripts.length}`, state: 'PROCESSING' }) }
      if (/\/tasks\/b-\d+$/.test(u)) { const v = me.next.shift() ?? { ok: true, added: [], updated: ['Hud'], kept: 0, left: [], version: 4 }; return send(typeof v === 'string' ? { state: 'FAILED', error: { code: 'SCRIPT_ERROR', message: v } } : { state: 'COMPLETE', output: { results: [v] } }) }
      if (/^\/cloud\/v2\/universes\/5\/places\/\d+$/.test(u)) return send({ displayName: 'Hat Game' })
      if (q.method === 'GET' && /^\/assets\/v1\/assets\/\d+$/.test(u)) return send({ revisionId: '3', assetType: 'Place' })
      const m = /^\/assets\/v1\/assets(?:\/(\d+))?$/.exec(u)
      if (m && q.method !== 'GET') { const id = m[1] ?? String(9000 + assets.size); assets.set(id, (assets.get(id) ?? 0) + 1); me.packages.push({ method: q.method!, ...(m[1] ? { asset: m[1] } : {}), body }); return send({ operationId: `op${id}`, done: false }) }
      const op = /operations\/op(\d+)$/.exec(u); if (op) return send({ done: true, response: { assetId: op[1], revisionId: String(assets.get(op[1]!)), moderationResult: { moderationState: 'Approved' } } })
      send({ message: `not here: ${u}` }, 404)
    })
  }); await new Promise<void>(ok => s.listen(port, '127.0.0.1', ok)); me.port = (s.address() as { port: number }).port; return me
}
if (import.meta.main) { const s = await standIn(Number(process.argv[2] ?? 47700)); s.next.push({ ok: false, stale: false, replace: ['Shop'], lost: ['LocalScript StarterGui.Shop.Window.Old.Script'] }); console.log(`Stand-in for Roblox on ${s.port}`) }
