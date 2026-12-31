// Images of the person's own. A design names one as local://<id>; Roblox's id for it is filled in on the way out.

import type { Doc } from './edits.ts'
import type { Node, Props } from './model.ts'

/** Whose an image is on Roblox: "user:1" or "group:2". */
export type Owner = string
export interface Uploaded { id: string; at: number; /** What Roblox's moderation says of it so far. */ state?: string }
export interface Picture { id: string; name: string; ext: 'png' | 'jpg'; w: number; h: number; bytes: number; added: number; /** What it was made from, if it was. */ prompt?: string; /** SliceCenter, for a frame that is made to stretch. */ slice?: [number, number, number, number]; uploads: Record<Owner, Uploaded> }

export const LOCAL = 'local://'
export const localId = (v: unknown): string | null => typeof v === 'string' ? /^local:\/\/([a-z0-9]{12})$/.exec(v)?.[1] ?? null : null

/** What an ImageLabel needs to show it. The corners of a frame come out about 40 pixels, whatever the image's own size is. */
export function shown(p: Picture): Props {
  const s = p.slice; if (!s) return { Image: LOCAL + p.id }
  return { Image: LOCAL + p.id, ScaleType: 'Slice', SliceCenter: s, SliceScale: Math.max(0.05, Math.min(1, Math.round(800 / Math.max(s[0], s[1], p.w - s[2], p.h - s[3])) / 20)) }
}

/** The properties that hold one. */
export const HELD = ['Image', 'TextureContent'] as const
/** Every set of properties there is in these: of the elements, their variants, and what instances say. */
function* sets(nodes: Node[]): Generator<Props> { for (const n of nodes) { for (const l of [n, ...Object.values(n.over ?? {})]) { if (l.props) yield l.props; yield* Object.values(l.when ?? {}) } yield* sets(n.children ?? []) } }
const all = (d: Pick<Doc, 'screens' | 'components' | 'styles'>) => [...d.screens, ...d.components ?? [], ...d.styles ?? []]
/** The images a file uses, each once, in the order they are met. */
export function used(doc: Pick<Doc, 'screens' | 'components' | 'styles'>): string[] { const out = new Set<string>(); for (const p of sets(all(doc))) for (const k of HELD) { const id = localId(p[k]); if (id) out.add(id) } return [...out] }
/** The same file with Roblox's ids in it. Images that are not on Roblox are left out of it, and named in `without`. */
export function resolved(doc: Doc, id: (local: string) => string | undefined): { doc: Doc; without: string[] } {
  const without = new Set<string>(), out = structuredClone(doc)
  for (const p of sets(all(out))) for (const k of HELD) { const local = localId(p[k]); if (!local) continue; const to = id(local); if (to) p[k] = `rbxassetid://${to}`; else { without.add(local); delete p[k] } }
  return { doc: out, without: [...without] }
}
