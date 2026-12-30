// Images of the person's own. A design names one as local://<id>; Roblox's id for it is filled in on the way out.

import type { Node } from './model.ts'

/** Whose an image is on Roblox: "user:1" or "group:2". */
export type Owner = string
export interface Uploaded { id: string; at: number; /** What Roblox's moderation says of it so far. */ state?: string }
export interface Picture { id: string; name: string; ext: 'png' | 'jpg'; w: number; h: number; bytes: number; added: number; /** What it was made from, if it was. */ prompt?: string; uploads: Record<Owner, Uploaded> }

export const LOCAL = 'local://'
export const localId = (v: unknown): string | null => typeof v === 'string' ? /^local:\/\/([a-z0-9]{12})$/.exec(v)?.[1] ?? null : null

/** The images these use, each once, in the order they are met. */
export function used(roots: Node[]): string[] {
  const out = new Set<string>()
  const walk = (n: Node) => { const id = localId(n.props?.Image); if (id) out.add(id); n.children?.forEach(walk) }
  roots.forEach(walk); return [...out]
}
/** The same tree with Roblox's ids in it. Images that are not on Roblox are left out of it, and named in `without`. */
export function resolved(roots: Node[], id: (local: string) => string | undefined): { roots: Node[]; without: string[] } {
  const without = new Set<string>()
  const walk = (n: Node): Node => {
    const local = localId(n.props?.Image), to = local && id(local), out: Node = { ...n, ...(n.children ? { children: n.children.map(walk) } : {}) }
    if (local) { const { Image: _, ...rest } = n.props!; out.props = to ? { ...rest, Image: `rbxassetid://${to}` } : rest; if (!to) without.add(local) }
    return out
  }
  return { roots: roots.map(walk), without: [...without] }
}
