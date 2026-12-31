// What Studio makes of the test screens: every property read back, every rectangle, and a picture of each.
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { studio } from './studio.ts'
import { scenes } from '../spike/scenes.ts'
import { CLASSES, type Node } from '../src/core/model.ts'
import { toLuau } from '../src/core/export.ts'

// Names of screens take only those again: node scripts/capture.ts Shade Line
const only = process.argv.slice(2).filter(a => !a.startsWith('--')), old = only.length && existsSync('spike/out/studio.json') ? JSON.parse(readFileSync('spike/out/studio.json', 'utf8')).scenes : {}
// Never leave an older run's results to be read as this one's.
rmSync('spike/out/studio.json', { force: true })
const c = await studio()
const call = async (name: string, args: object) => (await c.callTool({ name, arguments: args as any }, undefined, { timeout: 60000 })) as any
const list = JSON.parse((await call('list_roblox_studios', {})).content[0].text)
const studio_id = list.studios.find((s: any) => s.name === 'fidelity.rbxlx')?.id; if (!studio_id) throw new Error('Open spike/out/fidelity.rbxlx in Studio first')
const lua = async (code: string) => { const r = await call('execute_luau', { code, datamodel_type: 'Edit', studio_id }); const t = r.content.map((x: any) => x.text ?? '').join(''); if (r.isError) throw new Error(t); return t as string }
mkdirSync('spike/out', { recursive: true })

const place = await lua(`return game.Name .. "|" .. tostring(game:GetService("StarterGui"):FindFirstChild("Shop") ~= nil)`)
if (!place.includes('fidelity') && !process.argv.includes('--any')) console.warn('open place:', place)
// Rebuild from the Luau export, so this checks both exporters: the file opened first, then the code.
if (process.argv.includes('--rebuild')) for (const s of scenes) await lua(`local sg=game:GetService("StarterGui") local o=sg:FindFirstChild("${s.name}") if o then o:Destroy() end local g=(function() ${toLuau(s)} end)() g.Parent=sg return "ok"`)

const names: Record<string, string[]> = Object.fromEntries(Object.entries(CLASSES).map(([k, v]) => [k, Object.keys(v)]))
const READ = `
local H=game:GetService("HttpService") local P=H:JSONDecode(${JSON.stringify(JSON.stringify(names))})
local function v(x) local t=typeof(x)
 if t=="UDim" then return {x.Scale,x.Offset} elseif t=="UDim2" then return {x.X.Scale,x.X.Offset,x.Y.Scale,x.Y.Offset}
 elseif t=="Vector2" then return {x.X,x.Y} elseif t=="Color3" then return "#"..x:ToHex() elseif t=="EnumItem" then return x.Name
 elseif t=="NumberRange" then return {x.Min,x.Max} elseif t=="Content" then return x.Uri or ""
 elseif t=="Rect" then return {x.Min.X,x.Min.Y,x.Max.X,x.Max.Y} elseif t=="Font" then return {family=x.Family,weight=x.Weight.Value,italic=x.Style==Enum.FontStyle.Italic}
 elseif t=="ColorSequence" then local o={} for i,k in x.Keypoints do o[i]={k.Time,"#"..k.Value:ToHex()} end return o
 elseif t=="NumberSequence" then local o={} for i,k in x.Keypoints do o[i]={k.Time,k.Value} end return o
 elseif t=="number" and (x~=x or x==math.huge) then return 1e9 elseif t=="string" or t=="number" or t=="boolean" then return x else return tostring(x) end end
local function d(i) local r={class=i.ClassName,name=i.Name,props={},children={}}
 for _,k in P[i.ClassName] or {} do local ok,x=pcall(function() return i[k] end) if ok then r.props[k]=v(x) else r.props[k]="ERR "..tostring(x) end end
 if i:IsA("GuiObject") then r.rect={i.AbsolutePosition.X,i.AbsolutePosition.Y,i.AbsoluteSize.X,i.AbsoluteSize.Y} end
 if i:IsA("TextLabel") or i:IsA("TextButton") or i:IsA("TextBox") then r.bounds={i.TextBounds.X,i.TextBounds.Y} r.fits=i.TextFits end
 for _,c in i:GetChildren() do table.insert(r.children,d(c)) end return r end
`
// A desktop of one pixel to the point, big enough for all of a screen whatever size Studio's window is.
await lua(`local S=game:GetService("StudioDeviceSimulatorService")
 for _,id in S:GetDeviceListAsync() do local i=S:GetDeviceInfoAsync(id) if string.find(tostring(i.DeviceForm or i.DeviceType or ""),"Desktop") or string.find(string.lower(i.Name or id),"1080") then S:SetDeviceAsync(id) break end end
 if S:GetDeviceAsync()=="default" then S:SetDeviceAsync(S:GetDeviceListAsync()[1]) end
 task.wait(0.3) S:SetResolutionAsync(1000,540) task.wait(1) return S:GetDeviceAsync()`)
const viewport = JSON.parse(await lua(`local v=workspace.CurrentCamera.ViewportSize return game:GetService("HttpService"):JSONEncode({v.X,v.Y})`))
console.log('viewport', viewport)
const result: { viewport: number[]; scenes: Record<string, unknown> } = { viewport, scenes: {} }
for (const s of scenes as Node[]) {
  if (only.length && !only.includes(s.name!)) { if (old[s.name!]) result.scenes[s.name!] = old[s.name!]; continue }
  await lua(`for _,g in game:GetService("StarterGui"):GetChildren() do if g:IsA("ScreenGui") then g.Enabled=g.Name=="${s.name}" end end task.wait(0.6) return "ok"`)
  const raw = await lua(`${READ} return H:JSONEncode(d(game:GetService("StarterGui").${s.name}))`)
  result.scenes[s.name!] = JSON.parse(raw)
  const shot = await call('screen_capture', { capture_id: `ui_${s.name}`, datamodel_type: 'Edit', studio_id })
  const img = shot.content.find((x: any) => x.type === 'image')
  if (!img) { console.log(s.name, 'no picture', JSON.stringify(shot).slice(0, 300)); continue }
  writeFileSync(`spike/out/${s.name}.studio.${img.mimeType.split('/')[1]}`, Buffer.from(img.data, 'base64')); console.log(s.name, img.mimeType)
}
// The screens ignore insets, so the full screen is what the first frame covers.
const full = (result.scenes.Layout as any).children[0].rect; result.viewport = [full[2], full[3]]
writeFileSync('spike/out/studio.json', JSON.stringify(result))
await lua('game:GetService("StudioDeviceSimulatorService"):StopSimulationAsync() return 1')
process.exit(0)
