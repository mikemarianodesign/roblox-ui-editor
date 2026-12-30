import { writeFileSync } from 'node:fs'
import { runner } from '../scripts/studio.ts'
const { lua } = await runner()
const S = 'local S=game:GetService("StudioDeviceSimulatorService") local H=game:GetService("HttpService")'
await lua(`local sg=game:GetService("StarterGui") for _,g in sg:GetChildren() do if g:IsA("ScreenGui") then g.Enabled=false end end for _,k in {"None","DeviceSafeInsets","CoreUISafeInsets","TopbarSafeInsets"} do local g=Instance.new("ScreenGui") g.Name="I_"..k g.ScreenInsets=Enum.ScreenInsets[k] local f=Instance.new("Frame") f.Name="F" f.Size=UDim2.fromScale(1,1) f.BackgroundTransparency=1 f.BorderSizePixel=0 f.Parent=g g.Parent=sg end return 1`)
const out: any[] = []
for (const id of ['iphone_7', 'iphone_16_pro', 'iphone_16_pro_max', 'samsung_galaxy_a16', 'ipad_10th_generation', 'ipad_pro_M5_13in', 'average_windows', 'hd_1080', 'xbox']) {
  for (const o of /iphone|samsung|ipad/.test(id) ? ['LandscapeRight', 'Portrait'] : ['']) {
    try {
      const r = JSON.parse(await lua(`${S} S:SetDeviceAsync("${id}") task.wait(.25) ${o ? `S:SetOrientationAsync(Enum.ScreenOrientation.${o}) task.wait(.45)` : 'task.wait(.3)'} local r={name=S:GetDeviceInfoAsync("${id}").Name} for _,k in {"None","DeviceSafeInsets","CoreUISafeInsets","TopbarSafeInsets"} do local f=game:GetService("StarterGui")["I_"..k].F r[k]={f.AbsolutePosition.X,f.AbsolutePosition.Y,f.AbsoluteSize.X,f.AbsoluteSize.Y} end return H:JSONEncode(r)`))
      const [x, y] = r.None, rel = (a: number[]) => [a[0]! - x, a[1]! - y, a[2], a[3]].map(v => Math.round(v! * 10) / 10)
      out.push({ id, o, name: r.name, full: rel(r.None), device: rel(r.DeviceSafeInsets), core: rel(r.CoreUISafeInsets), topbar: rel(r.TopbarSafeInsets) })
      console.log(JSON.stringify(out.at(-1)))
    } catch (e) { console.log(id, o, String(e).slice(0, 200)) }
  }
}
writeFileSync('spike/out/insets.json', JSON.stringify(out))
await lua(`${S} S:SetOrientationAsync(Enum.ScreenOrientation.LandscapeRight) S:StopSimulationAsync() return 1`).catch(() => lua(`${S} S:StopSimulationAsync() return 1`))
console.log(await lua(`local sg=game:GetService("StarterGui") for _,g in sg:GetChildren() do if g.Name:sub(1,2)=="I_" then g:Destroy() end end
local g=Instance.new("ScreenGui") g.ScreenInsets=Enum.ScreenInsets.None g.Parent=sg local out={}
local function T(name,setup) local s=Instance.new("ScrollingFrame") s.BorderSizePixel=0 s.Size=UDim2.fromOffset(200,100) s.Parent=g local c=Instance.new("Frame") c.Size=UDim2.new(.5,0,.5,0) c.Position=UDim2.new(.5,0,.5,0) c.Parent=s setup(s,c) task.wait(.1)
 local p=s.AbsolutePosition table.insert(out,name..": window "..tostring(s.AbsoluteWindowSize).." canvas "..tostring(s.AbsoluteCanvasSize).." child "..tostring(c.AbsolutePosition-p).." "..tostring(c.AbsoluteSize)) s:Destroy() end
T("canvas 0",function(s) s.CanvasSize=UDim2.new() end) T("default 2x",function(s) end) T("canvas 300 offset",function(s) s.CanvasSize=UDim2.fromOffset(0,300) end) T("canvas 300 scrolled 40",function(s) s.CanvasSize=UDim2.fromOffset(0,300) s.CanvasPosition=Vector2.new(0,40) end)
T("inset scrollbar",function(s) s.CanvasSize=UDim2.fromOffset(0,300) s.VerticalScrollBarInset=Enum.ScrollBarInset.ScrollBar end) T("inset always, small",function(s) s.CanvasSize=UDim2.new() s.VerticalScrollBarInset=Enum.ScrollBarInset.Always end)
T("auto Y off 150+120",function(s,c) s.CanvasSize=UDim2.new() s.AutomaticCanvasSize=Enum.AutomaticSize.Y c.Position=UDim2.fromOffset(0,150) c.Size=UDim2.new(1,0,0,120) end)
T("auto Y list pad",function(s,c) s.CanvasSize=UDim2.new() s.AutomaticCanvasSize=Enum.AutomaticSize.Y local l=Instance.new("UIListLayout",s) l.Padding=UDim.new(0,10) local p=Instance.new("UIPadding",s) p.PaddingTop=UDim.new(0,8) p.PaddingBottom=UDim.new(0,8) p.PaddingRight=UDim.new(0,12) c.Size=UDim2.new(1,0,0,120) local d=c:Clone() d.Parent=s end)
T("pad scale",function(s,c) s.CanvasSize=UDim2.fromOffset(0,300) local p=Instance.new("UIPadding",s) p.PaddingTop=UDim.new(.1,0) end)
g:Destroy() return table.concat(out,"\\n")`))
process.exit(0)
