// A Studio that is open on this computer, through the MCP program that comes with it. Nothing is installed in Studio.

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface Open { id: string; name: string; place?: string; playing: boolean }
export interface Studios { list(): Promise<Open[]>; /** Runs Luau in the edit view, and gives back the text it returns. */ run(id: string, code: string): Promise<string> }

const HOMES = ['/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP', join(homedir(), 'Applications/RobloxStudio.app/Contents/MacOS/StudioMCP')]
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms))
/** Said while the program is still finding the Studios that are open. */
const EARLY = /not found|no .*studio|not connected|no active/i

export class Helper implements Studios {
  private client?: Promise<Client>
  private seen = 0
  private connect(): Promise<Client> {
    if (this.client) return this.client
    const command = process.env.RBXUI_STUDIO_MCP ?? HOMES.find(existsSync); if (!command) return Promise.reject(new Error('Roblox Studio is not on this computer, or is too old to connect to'))
    const c = new Client({ name: 'roblox-ui-web', version: '0.1.0' }), pipe = new StdioClientTransport({ command, stderr: 'ignore' }), p = c.connect(pipe).then(() => c)
    // It does not stop by itself when this does.
    const stop = () => { try { if (pipe.pid) process.kill(pipe.pid) } catch { /* it had stopped */ } }; process.once('exit', stop)
    this.client = p; this.seen = 0; const gone = () => { process.off('exit', stop); if (this.client === p) delete this.client }; c.onclose = gone; p.catch(gone); return p
  }
  private async call(name: string, args: object): Promise<{ text: string; bad: boolean }> {
    const c = await this.connect(), r = await c.callTool({ name, arguments: args as Record<string, unknown> }, undefined, { timeout: 60_000 }) as { isError?: boolean; content: { text?: string }[] }
    return { text: r.content.map(x => x.text ?? '').join(''), bad: !!r.isError }
  }
  async list(): Promise<Open[]> {
    // It takes a moment to find them after it starts.
    for (let i = 0; ; i++) {
      const { text } = await this.call('list_roblox_studios', {}); let all: any[] = []; try { all = (JSON.parse(text).studios ?? []).filter((s: any) => s.mode !== 'Unavailable') } catch { /* none yet */ }
      if (all.length || i >= (this.seen ? 1 : 6)) { if (all.length) this.seen = Date.now(); return all.map(s => ({ id: String(s.id), name: String(s.name ?? s.file ?? 'Studio'), ...(s.placeId ? { place: String(s.placeId) } : {}), playing: !!s.mode && s.mode !== 'Edit' })) }
      await wait(600)
    }
  }
  /** Studio cuts what a script returns at 100,000 characters, so more than that comes in parts. */
  async run(id: string, code: string): Promise<string> {
    let out = await this.once(id, `local out=(function()\n${code}\nend)()\nif #out<=PART then return out end\n_G.UIWebOut=out\nreturn '{"part":'..#out..'}'`); const all = /^\{"part":(\d+)\}$/.exec(out); if (!all) return out
    out = ''; const n = Number(all[1]); let from = 1
    while (from <= n) { const r = JSON.parse(await this.once(id, `local s,a=_G.UIWebOut,${from}\nlocal b=math.min(#s,a+PART-1)\nwhile b<#s and string.byte(s,b+1)>=128 and string.byte(s,b+1)<192 do b-=1 end\nif b==#s then _G.UIWebOut=nil end\nreturn '{"to":'..b..'}'..string.sub(s,a,b)`, true)) as { to: number; text: string }; out += r.text; from = r.to + 1 }
    return out
  }
  private async once(id: string, code: string, part = false): Promise<string> {
    code = `local PART=80000\n${code}`
    for (let i = 0; ; i++) {
      const { text, bad } = await this.call('execute_luau', { studio_id: id, datamodel_type: 'Edit', code }), out = part ? text : text.trim()
      if (part) { const m = /^\{"to":(\d+)\}/.exec(out); if (m) return JSON.stringify({ to: Number(m[1]), text: out.slice(m[0].length) }) } else if (out.startsWith('{')) return out
      if (EARLY.test(out) && i < 6) { await wait(700); continue }
      throw new Error(`Studio ${bad ? 'refused' : 'answered'}: ${out.slice(0, 300) || 'nothing'}`)
    }
  }
}
