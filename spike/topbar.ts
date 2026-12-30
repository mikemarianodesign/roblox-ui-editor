import { runner } from '../scripts/studio.ts'
const { lua, call, id } = await runner()
const S = 'local S=game:GetService("StudioDeviceSimulatorService")'
const play = (is_start: boolean) => call('start_stop_play', { is_start, studio_id: id })
await lua(`local sg=game:GetService("StarterGui") for _,k in {"None","DeviceSafeInsets","CoreUISafeInsets","TopbarSafeInsets"} do local g=Instance.new("ScreenGui") g.Name="I_"..k g.ScreenInsets=Enum.ScreenInsets[k] local f=Instance.new("Frame") f.Name="F" f.Size=UDim2.fromScale(1,1) f.BackgroundTransparency=1 f.BorderSizePixel=0 f.Parent=g g.Parent=sg end return 1`)
for (const [d, o] of [['iphone_16_pro', 'LandscapeRight'], ['iphone_16_pro', 'Portrait'], ['hd_1080', ''], ['ipad_10th_generation', 'LandscapeRight']]) {
  try {
    await lua(`${S} S:SetDeviceAsync("${d}") task.wait(.2) ${o ? `S:SetOrientationAsync(Enum.ScreenOrientation.${o})` : ''} return 1`)
    await play(true)
    await new Promise(r => setTimeout(r, 2500))
    const r = await call('execute_luau', { studio_id: id, datamodel_type: 'Client', code: `local pg=game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui",4) local o={} for _,k in {"None","DeviceSafeInsets","CoreUISafeInsets","TopbarSafeInsets"} do local f=pg:WaitForChild("I_"..k,3).F table.insert(o,k.." "..tostring(f.AbsolutePosition).." "..tostring(f.AbsoluteSize)) end table.insert(o,"TopbarInset "..tostring(game:GetService("GuiService").TopbarInset)) return table.concat(o," | ")` })
    console.log(d, o, r.content.map((x: any) => x.text ?? '').join(''))
  } catch (e) { console.log(d, o, String(e).slice(0, 300)) }
  await play(false); await new Promise(r => setTimeout(r, 800))
}
await lua(`${S} S:StopSimulationAsync() for _,g in game:GetService("StarterGui"):GetChildren() do if g.Name:sub(1,2)=="I_" then g:Destroy() end end return 1`)
process.exit(0)
