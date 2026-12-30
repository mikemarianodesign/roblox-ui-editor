// Do full-size backgrounds reach past the safe area? One picture on an iPhone, by ScreenInsets.
import { writeFileSync } from 'node:fs'
import { runner } from '../scripts/studio.ts'
const { lua, call, id } = await runner()
const S = 'local S=game:GetService("StudioDeviceSimulatorService")'
await lua(`${S} S:SetDeviceAsync("iphone_16_pro") task.wait(.4) for _,g in game:GetService("StarterGui"):GetChildren() do if g:IsA("ScreenGui") then g.Enabled=false end end return 1`)
for (const [how, compat] of [['DeviceSafeInsets', 'FullscreenExtension'], ['CoreUISafeInsets', 'FullscreenExtension'], ['CoreUISafeInsets', 'None']]) {
  await lua(`local sg=game:GetService("StarterGui") local g=Instance.new("ScreenGui") g.Name="BleedTest" g.ScreenInsets=Enum.ScreenInsets.${how} g.SafeAreaCompatibility=Enum.SafeAreaCompatibility.${compat}
  local f=Instance.new("Frame") f.BorderSizePixel=0 f.Size=UDim2.fromScale(1,1) f.BackgroundColor3=Color3.new(1,0,0) f.Parent=g
  local n=Instance.new("Frame") n.BorderSizePixel=0 n.Size=UDim2.fromScale(1,.5) n.BackgroundColor3=Color3.new(0,0,1) n.Parent=f
  local m=Instance.new("Frame") m.BorderSizePixel=0 m.Size=UDim2.new(1,-2,.2,0) m.Position=UDim2.fromScale(0,.8) m.BackgroundColor3=Color3.new(0,1,0) m.Parent=g
  g.Parent=sg task.wait(.5) return 1`)
  const shot = await call('screen_capture', { capture_id: 'bleed', datamodel_type: 'Edit', studio_id: id }), img = shot.content.find((x: any) => x.type === 'image')
  writeFileSync(`spike/out/bleed-${how}-${compat}.jpeg`, Buffer.from(img.data, 'base64'))
  await lua('game:GetService("StarterGui").BleedTest:Destroy() return 1')
}
await lua(`${S} S:StopSimulationAsync() return 1`); process.exit(0)
