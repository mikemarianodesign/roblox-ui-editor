// Where Roblox Studio is on this computer. On Windows each version has a folder of its own, and an update makes a new
// one and empties the old, so it is looked for again when it is gone.

import { existsSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface Computer { platform: string; home: string; env: Record<string, string | undefined>; /** Applications on a Mac. */ apps: string }
const here = (): Computer => ({ platform: process.platform, home: homedir(), env: process.env, apps: '/Applications' })
const FONTS = join('fonts', 'families')

/** Windows: folders of versions, the newest first, and those of Studio before those of the player. Either may hold the fonts. */
function versions(c: Computer): string[] {
  const local = c.env.LOCALAPPDATA ?? join(c.home, 'AppData', 'Local'), out: { dir: string; studio: boolean; at: number }[] = []
  for (const base of [local, c.env['ProgramFiles(x86)'], c.env.ProgramFiles]) {
    if (!base) continue
    const all = join(base, 'Roblox', 'Versions'); let names: string[] = []; try { names = readdirSync(all) } catch { continue }
    for (const n of names) { const dir = join(all, n); try { out.push({ dir, studio: existsSync(join(dir, 'RobloxStudioBeta.exe')), at: statSync(dir).mtimeMs }) } catch { /* gone meanwhile */ } }
  }
  return out.sort((a, b) => Number(b.studio) - Number(a.studio) || b.at - a.at).map(x => x.dir)
}
const bundles = (c: Computer) => [c.apps, join(c.home, 'Applications')].map(a => join(a, 'RobloxStudio.app', 'Contents'))

/** Its folder of fonts and built-in images. */
export function contentFolder(c = here()): string | null {
  if (c.env.RBX_CONTENT) return existsSync(join(c.env.RBX_CONTENT, FONTS)) ? c.env.RBX_CONTENT : null
  const all = c.platform === 'win32' ? versions(c).map(d => join(d, 'content')) : c.platform === 'darwin' ? bundles(c).map(b => join(b, 'Resources', 'content')) : []
  return all.find(d => existsSync(join(d, FONTS))) ?? null
}
/** The program that connects to an open Studio. Roblox documents mcp.bat for Windows; the program itself comes first, as mcp.bat has failed on user names with a space. */
export function connector(c = here()): { command: string; args: string[] } | null {
  if (c.env.RBXUI_STUDIO_MCP) return { command: c.env.RBXUI_STUDIO_MCP, args: [] }
  if (c.platform === 'darwin') { const p = bundles(c).map(b => join(b, 'MacOS', 'StudioMCP')).find(existsSync); return p ? { command: p, args: [] } : null }
  if (c.platform !== 'win32') return null
  const exe = versions(c).map(d => join(d, 'StudioMCP.exe')).find(existsSync); if (exe) return { command: exe, args: [] }
  const bat = join(c.env.LOCALAPPDATA ?? join(c.home, 'AppData', 'Local'), 'Roblox', 'mcp.bat')
  return existsSync(bat) ? { command: 'cmd.exe', args: ['/c', bat] } : null
}

let known: string | null = null
/** Found once, and again only when it is no longer there. */
export function content(): string | null { if (!known || !existsSync(join(known, FONTS))) known = contentFolder(); return known }
