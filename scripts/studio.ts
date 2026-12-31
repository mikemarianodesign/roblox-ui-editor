// Studio, through the MCP server it ships with. Studio must be open.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

export async function studio() {
  const c = new Client({ name: 'roblox-ui-editor', version: '0.0.1' })
  await c.connect(new StdioClientTransport({ command: '/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP' }))
  return c
}

/** Run Luau in the edit view of the Studio that has the test place open, and no other. */
export async function runner(file = 'fidelity.rbxlx') {
  const c = await studio()
  const call = async (name: string, args: object) => (await c.callTool({ name, arguments: args as any }, undefined, { timeout: 60000 })) as any
  const id = JSON.parse((await call('list_roblox_studios', {})).content[0].text).studios?.find((s: any) => s.name === file)?.id
  if (!id) throw new Error(`Open spike/out/${file} in Studio first`)
  return { call, id, lua: async (code: string) => { const r = await call('execute_luau', { code, datamodel_type: 'Edit', studio_id: id }), t = r.content.map((x: any) => x.text ?? '').join(''); if (r.isError) throw new Error(t); return t as string } }
}
