// npm start. Plain JavaScript, so that an old Node can still read this far and say what is wrong.

import { existsSync } from 'node:fs'

const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`Roblox UI Editor needs Node 22.18 or newer, and this is ${process.versions.node}. Get the LTS version from https://nodejs.org, open a new terminal and run npm start again.`)
  process.exit(1)
}
if (!existsSync(new URL('./node_modules/vite', import.meta.url))) {
  console.error('Run npm install first, then npm start again.')
  process.exit(1)
}
process.env.RBXUI_OPEN ??= '1'
await import('./src/server/main.ts')
