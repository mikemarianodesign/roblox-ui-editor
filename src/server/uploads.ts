// Which images Roblox has, for every project on this computer: an upload belongs to an account or a group, not to a project or a place.
// Each project keeps its own list too, which goes along with its folder. This one is made from those, so it may be lost.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Owner, Picture, Uploaded } from '../core/images.ts'
import { stamp } from './disk.ts'

type Of = Record<Owner, Uploaded>
const fine = (owner: string, u: any): u is Uploaded => /^(user|group):\d+$/.test(owner) && /^\d+$/.test(u?.id) && typeof u.at === 'number'

export class Uploads {
  private path: string; private all = new Map<string, Of>(); private seen = ''
  /** Another one for each change. */ turn = 0
  constructor(path: string) { this.path = path; this.fresh() }
  /** Read again when another editor wrote it. */
  fresh() {
    const now = stamp(this.path); if (now === this.seen) return; this.seen = now; this.turn++
    try { const raw = JSON.parse(readFileSync(this.path, 'utf8')); this.all = new Map(Object.entries(raw as Record<string, Of>).filter(([id]) => /^[a-z0-9]{12}$/.test(id)).map(([id, of]) => [id, Object.fromEntries(Object.entries(of ?? {}).filter(([o, u]) => fine(o, u)))])) } catch { this.all = new Map() }
  }
  of(id: string): Of { return this.all.get(id) ?? {} }
  /** What a project knows. What is here already stays. */
  learn(list: Picture[]) { this.fresh(); let more = false; for (const p of list) for (const [o, u] of Object.entries(p.uploads)) if (fine(o, u) && !this.of(p.id)[o]) { this.all.set(p.id, { ...this.of(p.id), [o]: { ...u } }); more = true } if (more) this.save() }
  set(id: string, owner: Owner, u: Uploaded) { this.fresh(); this.all.set(id, { ...this.of(id), [owner]: { ...u } }); this.save() }
  private save() { mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 }); writeFileSync(this.path + '.tmp', JSON.stringify(Object.fromEntries(this.all), null, 1), { mode: 0o600 }); renameSync(this.path + '.tmp', this.path); this.seen = stamp(this.path); this.turn++ }
}
