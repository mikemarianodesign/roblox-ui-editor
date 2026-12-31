// The designs in examples/: a file for each, a preview, and the images they use.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Doc } from '../core/edits.ts'
import { EXAMPLES } from '../core/examples.ts'
import { LOCAL, used } from '../core/images.ts'
import { joined } from '../core/names.ts'
import type { Library } from './library.ts'
import type { Snapshot, Store } from './store.ts'

export const FOLDER = fileURLToPath(new URL('../../examples', import.meta.url))
const known = (name: unknown) => { const e = EXAMPLES.find(x => x.name === name); if (!e) throw new Error('There is no such example'); return e }
export const doc = (name: string): Doc => JSON.parse(readFileSync(join(FOLDER, `${known(name).name}.json`), 'utf8'))
export const preview = (name: string) => readFileSync(join(FOLDER, `${known(name).name}.jpg`))
interface Pic { id: string; name: string; ext: string; /** One of the particle textures, which come with the app anyway. */ texture?: true }
const path = (p: Pic) => p.texture ? fileURLToPath(new URL(`../particles/${p.name}.png`, import.meta.url)) : join(FOLDER, 'Images', `${p.id}.${p.ext}`)
export const pictures = (): Pic[] => JSON.parse(readFileSync(join(FOLDER, 'Images', 'images.json'), 'utf8'))

/** A copy of an example among the person's files, with its images among theirs. */
export function start(name: string, store: Store, library: Library, project: string | null = null): Snapshot {
  let text = JSON.stringify(doc(name))
  for (const id of used(JSON.parse(text))) {
    const p = pictures().find(x => x.id === id); if (!p || !existsSync(path(p))) throw new Error(`The example is missing an image: ${id}`)
    const own = library.add(p.name, readFileSync(path(p))).id; if (own !== id) text = text.replaceAll(LOCAL + id, LOCAL + own)
  }
  return store.create(joined(project, name), JSON.parse(text))
}
