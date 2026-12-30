import { writeFileSync } from 'node:fs'
import { runner } from '../scripts/studio.ts'
const { lua, call, id } = await runner()
await lua(`for _,g in game:GetService("StarterGui"):GetChildren() do if g:IsA("ScreenGui") then g.Enabled=g.Name=="Parts" end end return 1`)
await call('start_stop_play', { is_start: true, studio_id: id }); await new Promise(r => setTimeout(r, 3500))
const shot = await call('screen_capture', { capture_id: 'bars', datamodel_type: 'Client', studio_id: id }), img = shot.content.find((x: any) => x.type === 'image')
if (img) writeFileSync('spike/out/bars.jpeg', Buffer.from(img.data, 'base64')); else console.log(JSON.stringify(shot).slice(0, 300))
await call('start_stop_play', { is_start: false, studio_id: id }); process.exit(0)
