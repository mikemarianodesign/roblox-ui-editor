import { runner } from '../scripts/studio.ts'
const { lua } = await runner()
console.log(await lua(`local g=Instance.new("ScreenGui") g.Parent=game:GetService("StarterGui") local o={}
for _,fam in {"LegacyArial","Arial","SourceSansPro","BuilderSans"} do local r={fam} for _,z in {8,10,12,14,18,20,24,28,32,40,48,60} do local l=Instance.new("TextLabel") l.Size=UDim2.fromOffset(900,200) l.FontFace=Font.new("rbxasset://fonts/families/"..fam..".json") l.Text="Label" l.TextSize=z l.Parent=g table.insert(r,z..":"..math.round(l.TextBounds.X*10)/10 .."x"..l.TextBounds.Y) end table.insert(o,table.concat(r," ")) end g:Destroy() return table.concat(o,"\\n")`)); process.exit(0)
