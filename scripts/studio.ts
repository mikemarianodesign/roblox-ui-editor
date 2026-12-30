// Studio, through the MCP server it ships with. Studio must be open.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

export async function studio() {
  const c = new Client({ name: 'roblox-ui-web', version: '0.0.1' })
  await c.connect(new StdioClientTransport({ command: '/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP' }))
  return c
}
