import { writeFileSync, mkdirSync } from 'node:fs'
import { check } from '../src/core/model.ts'
import { toRbxlx, toRbxmx } from '../src/core/export.ts'
import { scenes, shopScene } from './scenes.ts'
const bad = scenes.flatMap(s => check(s)); if (bad.length) throw new Error(bad.join('\n'))
mkdirSync('spike/out', { recursive: true })
writeFileSync('spike/out/fidelity.rbxlx', toRbxlx(scenes)); writeFileSync('spike/out/shop.rbxmx', toRbxmx([shopScene]))
console.log('ok')
