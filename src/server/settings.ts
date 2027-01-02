// What the person has chosen, for every file. It may hold keys, so only they can read it, and no page or agent is given one back.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { home } from './home.ts'
import { isWay } from '../core/views.ts'
import type { Target } from './views.ts'

export interface Choices {
  agents: boolean; /** Agents may upload to Roblox without asking in the browser. */ uploads: boolean; /** And sync. */ syncs: boolean
  images: 'auto' | 'chatgpt' | 'openai' | 'gemini' | 'off'; openaiKey: string; geminiKey: string
  robloxKey: string; /** A file that holds the key, instead of the key. */ robloxKeyFile: string; /** Uploads belong to this group; empty for the key's own account. */ group: string
  /** Where views go, by the folder of the project. */ views: Record<string, Target>
  /** Where the person let agents write, so they are asked once. What it is called, by what it is. */ places: Record<string, string>
}
const START: Choices = { agents: true, uploads: false, syncs: false, images: 'auto', openaiKey: '', geminiKey: '', robloxKey: '', robloxKeyFile: '', group: '', views: {}, places: {} }

export class Settings {
  now: Choices
  private path: string
  constructor(path = process.env.RBXUI_SETTINGS ?? join(home(join(homedir(), '.config'), 'roblox-ui-editor', 'roblox-ui-web'), 'settings.json')) {
    this.path = path
    let raw: unknown = {}; try { raw = JSON.parse(readFileSync(path, 'utf8')) } catch { /* none yet */ }
    this.now = { ...START, ...clean(raw) }
  }
  set(raw: unknown) {
    this.now = { ...this.now, ...clean(raw, true) }; if ((raw as Partial<Choices> | null)?.places && !Object.keys(this.now.places).length) this.brief.clear()
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    writeFileSync(this.path + '.tmp', JSON.stringify(this.now, null, 2) + '\n', { mode: 0o600 }); renameSync(this.path + '.tmp', this.path)
  }
  /** Places that are not saved yet have no name to know them by, so a yes for one of those lasts while it is open. */
  private brief = new Map<string, string>()
  let(key: string) { return Object.hasOwn(this.now.places, key) || this.brief.has(key) }
  remember(key: string, name: string, kept: boolean) { if (kept) this.set({ places: { ...this.now.places, [key]: name } }); else this.brief.set(key, name) }
  /** What agents may write to, by name. */
  get letIn() { return [...new Set([...Object.values(this.now.places), ...this.brief.values()])] }
  /** A file beside this one. */
  beside(name: string) { return join(dirname(this.path), name) }
  get robloxKey(): string {
    const { robloxKey, robloxKeyFile: f } = this.now
    if (robloxKey) return robloxKey
    if (f) { const path = f.replace(/^~(?=\/)/, homedir()); try { return readFileSync(path, 'utf8').trim() } catch { throw new Error('The file that holds the Roblox key could not be read. Choose the key again in Settings.') } }
    return process.env.ROBLOX_API_KEY?.trim() ?? ''
  }
  get openaiKey(): string { return this.now.openaiKey || process.env.OPENAI_API_KEY || '' }
  get geminiKey(): string { return this.now.geminiKey || process.env.GEMINI_API_KEY || '' }
}

/** Only what makes sense. `strict` says what does not, for what a person has just typed. */
function clean(raw: any, strict = false): Partial<Choices> {
  const out: Partial<Choices> = {}, no = (s: string) => { if (strict) throw new Error(s) }
  for (const k of ['agents', 'uploads', 'syncs'] as const) if (typeof raw?.[k] === 'boolean') out[k] = raw[k]
  if (['auto', 'chatgpt', 'openai', 'gemini', 'off'].includes(raw?.images)) out.images = raw.images
  if (typeof raw?.openaiKey === 'string') { const k = raw.openaiKey.trim(); if (!k || /^sk-[\w-]{20,}$/.test(k)) out.openaiKey = k; else no('An OpenAI key starts with sk-') }
  if (typeof raw?.geminiKey === 'string') { const k = raw.geminiKey.trim(); if (!k || /^(?!sk-)[\w.-]{30,200}$/.test(k)) out.geminiKey = k; else no('That is not a Gemini API key. Copy it from Google AI Studio') }
  if (typeof raw?.robloxKey === 'string') { const k = raw.robloxKey.trim(); if (!k || /^[\w+/=.-]{40,8000}$/.test(k)) { out.robloxKey = k; if (k) out.robloxKeyFile = '' } else no('That is not a Roblox API key: it is one long line of letters and digits') }
  if (typeof raw?.robloxKeyFile === 'string') { const f = raw.robloxKeyFile.trim(); if (!f || (isAbsolute(f) || f.startsWith('~/')) && (!strict || existsSync(f.replace(/^~(?=\/)/, homedir())))) { out.robloxKeyFile = f; if (f) out.robloxKey = '' } else no('There is no such file') }
  if (typeof raw?.group === 'string' || typeof raw?.group === 'number') { const g = String(raw.group).trim(); if (/^\d{0,20}$/.test(g)) out.group = g; else no('A group id is a number') }
  if (raw?.views && typeof raw.views === 'object' && !Array.isArray(raw.views)) out.views = Object.fromEntries(Object.entries(raw.views as Record<string, any>).filter(([, t]) => isWay(t?.way) && typeof t.folder === 'string').map(([k, t]) => [k, { way: t.way, ...(t.to === 'studio' || t.to === 'folder' ? { to: t.to } : {}), folder: t.folder, ...(typeof t.package === 'string' ? { package: t.package } : {}), ...(Array.isArray(t.skip) ? { skip: t.skip.map(String) } : {}) }]))
  if (raw?.places && typeof raw.places === 'object' && !Array.isArray(raw.places)) out.places = Object.fromEntries(Object.entries(raw.places as Record<string, unknown>).filter(([, v]) => typeof v === 'string').slice(-500)) as Record<string, string>
  return out
}
