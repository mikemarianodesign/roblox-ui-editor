// Open the exported place in a Studio that is on its start page.
import { resolve } from 'node:path'
import { studio } from './studio.ts'
const c = await studio()
for (let i = 0; i < 12; i++) {
  const l = JSON.parse(((await c.callTool({ name: 'list_roblox_studios', arguments: {} })) as any).content[0].text).studios
  // Never one that has a place open: that is the person's own.
  const s = l?.find((x: any) => !x.name); if (s) { const r: any = await c.callTool({ name: 'open_place', arguments: { studio_id: s.id, file_path: resolve(process.argv[2] ?? 'spike/out/fidelity.rbxlx') } }, undefined, { timeout: 60000 }); console.log(r.content[0].text.slice(0, 120)); if (!r.isError) process.exit(0) }
  await new Promise(ok => setTimeout(ok, 1500))
}
process.exit(1)
