import { studio } from '../scripts/studio.ts'
const c = await studio()
const id = JSON.parse(((await c.callTool({ name: 'list_roblox_studios', arguments: {} })) as any).content[0].text).studios[0].id
const lua = async (code: string) => ((await c.callTool({ name: 'execute_luau', arguments: { code, datamodel_type: 'Edit', studio_id: id } })) as any).content[0].text
const T = `local g=Instance.new("ScreenGui") g.Parent=game:GetService("StarterGui") local out={}
for _,s in {8,10,12,13,14,16,18,20,24,28,32,36,48,64,90} do local l=Instance.new("TextLabel") l.AutomaticSize=Enum.AutomaticSize.XY l.TextSize=s l.FontFace=Font.new("rbxasset://fonts/families/PressStart2P.json") l.Text=string.rep("A",200) l.Parent=g task.wait() table.insert(out,s..":"..string.format("%.3f",l.TextBounds.X/200/s)) end g:Destroy() return workspace.CurrentCamera.ViewportSize.X.." "..table.concat(out," ")`
const S = 'local S=game:GetService("StudioDeviceSimulatorService")'
console.log('plain   ', await lua(T))
for (const [w, h, d] of [[1000, 540, 0], [2000, 1080, 0], [1920, 1080, 96], [2532, 1170, 460]]) {
  await lua(`${S} S:SetDeviceAsync(S:GetDeviceListAsync()[1]) task.wait(.3) S:SetResolutionAsync(${w},${h}) ${d ? `S:SetPixelDensityAsync(${d})` : ''} task.wait(.8) return 1`)
  console.log(w, h, d, await lua(T))
}
await lua(`${S} S:StopSimulationAsync() return 1`)
process.exit(0)
