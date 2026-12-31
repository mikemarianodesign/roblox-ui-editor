// Puts the designs of showcase.ts in examples/, small enough to come with the app. Needs ffmpeg.
// node scripts/examples.ts <files folder of showcase.ts>

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EXAMPLES } from '../src/core/examples.ts'
import { LOCAL, used } from '../src/core/images.ts'
import { FOLDER } from '../src/server/examples.ts'
import { Library } from '../src/server/library.ts'

const from = process.argv[2]!, to = join(FOLDER, 'Images'), NAMES: Record<string, string> = { 'bg-gear': 'Hangar', 'bg-relics': 'Temple garden', 'bg-pets': 'Meadow' }
mkdirSync(to, { recursive: true })
const have: { id: string; name: string; ext: string }[] = JSON.parse(readFileSync(join(from, 'Images', 'images.json'), 'utf8')), list = new Map<string, { id: string; name: string; ext: string; texture?: true }>()
const check = new Library(mkdtempSync(join(tmpdir(), 'rbxui-')), () => {}), shipped = (p: { id: string; name: string }) => { const f = new URL(`../src/particles/${p.name}.png`, import.meta.url); return existsSync(f) && check.add(p.name, readFileSync(f)).id === p.id }
for (const { name } of EXAMPLES) {
  // What stands in for the game is only for looking at: its name says so.
  let text = readFileSync(join(from, `${name}.rbxui.json`), 'utf8').replace('"name": "World"', '"name": "ExampleBackground"')
  for (const id of used(JSON.parse(text))) {
    const p = have.find(x => x.id === id)!, file = join(from, 'Images', `${id}.${p.ext}`); let now = id, ext = p.ext
    if (NAMES[p.name]) {
      const made = join(to, 'new.jpg'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-q:v', '4', made]); ext = 'jpg'
      now = createHash('sha256').update(readFileSync(made)).digest('hex').slice(0, 12); renameSync(made, join(to, `${now}.jpg`)); text = text.replaceAll(LOCAL + id, LOCAL + now)
    } else if (shipped(p)) { list.set(id, { id, name: p.name, ext, texture: true }); continue
    } else copyFileSync(file, join(to, `${id}.${ext}`))
    list.set(now, { id: now, name: NAMES[p.name] ?? p.name, ext })
  }
  writeFileSync(join(FOLDER, `${name}.json`), JSON.stringify(JSON.parse(text)))
}
// Only what they are: not whose account they were uploaded to.
writeFileSync(join(to, 'images.json'), JSON.stringify([...list.values()], null, 1))
