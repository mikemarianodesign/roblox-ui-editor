// Load an uploaded package and image back from Roblox, in a Studio that has the test place open.
import { readFileSync, writeFileSync } from 'node:fs'
import { studio } from '../scripts/studio.ts'
import { shopScene } from './scenes.ts'
import type { Node } from '../src/core/model.ts'
const [pkg, img] = process.argv.slice(2)
const c = await studio()
const id = JSON.parse(((await c.callTool({ name: 'list_roblox_studios', arguments: {} })) as any).content[0].text).studios[0].id
const r: any = await c.callTool({ name: 'execute_luau', arguments: { studio_id: id, datamodel_type: 'Edit', code: `
local out={} local ok,o=pcall(function() return game:GetObjects("rbxassetid://${pkg}") end) if not ok then return "LOAD FAILED "..tostring(o) end
for _,g in game:GetService("StarterGui"):GetChildren() do g:Destroy() end
local r=o[1] local n=0 local wrap=r.ClassName
local g=r:IsA("ScreenGui") and r or r:FindFirstChildWhichIsA("ScreenGui",true)
out.root=wrap out.name=g.Name out.count=#g:GetDescendants()+1 out.packageLink=g:FindFirstChildWhichIsA("PackageLink",true)~=nil
out.buy=g:FindFirstChild("Buy",true).Text out.fontOk=g:FindFirstChild("Heading",true).FontFace.Family
g.Enabled=true g.Parent=game:GetService("StarterGui")
local art=g:FindFirstChild("Art",true) art.Image="rbxassetid://${img}" art.ImageColor3=Color3.new(1,.8,.2)
local C=game:GetService("ContentProvider") local st C:PreloadAsync({art},function(_,s) st=tostring(s) end) out.image=st task.wait(1)
return game:GetService("HttpService"):JSONEncode(out)` } }, undefined, { timeout: 50000 })
console.log(r.content[0].text)
const count = (n: Node): number => 1 + (n.children ?? []).reduce((a, x) => a + count(x), 0)
console.log('sent', count(shopScene), 'instances')
const s: any = await c.callTool({ name: 'screen_capture', arguments: { studio_id: id, datamodel_type: 'Edit', capture_id: 'roundtrip' } }, undefined, { timeout: 30000 })
const p = s.content.find((x: any) => x.type === 'image'); if (p) writeFileSync('spike/out/roundtrip.jpeg', Buffer.from(p.data, 'base64'))
process.exit(0)
