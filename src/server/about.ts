// What a project keeps about itself, in project.json: its place on Roblox and its cover. Each is written without touching the other.

import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const at = (folder: string) => join(folder, 'project.json')
export function about(folder: string): Record<string, any> { try { const r = JSON.parse(readFileSync(at(folder), 'utf8')); return r && typeof r === 'object' && !Array.isArray(r) ? r : {} } catch { return {} } }
/** Undefined takes a part out. */
export function keep(folder: string, part: Record<string, unknown>) { const p = at(folder); writeFileSync(p + '.tmp', JSON.stringify({ ...about(folder), ...part }, null, 1)); renameSync(p + '.tmp', p) }
