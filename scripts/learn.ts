// What the editor knows about Roblox, read from Studio: default properties, enum numbers, and devices with their safe areas.
import { writeFileSync } from 'node:fs'
import { runner } from './studio.ts'
import { CLASSES, ENUMS } from '../src/core/model.ts'
const { lua } = await runner()
const names = Object.fromEntries(Object.entries(CLASSES).map(([k, v]) => [k, Object.keys(v)]))
const V = `local H=game:GetService("HttpService")
local function v(x) local t=typeof(x)
 if t=="UDim" then return {x.Scale,x.Offset} elseif t=="UDim2" then return {x.X.Scale,x.X.Offset,x.Y.Scale,x.Y.Offset}
 elseif t=="Vector2" then return {x.X==math.huge and 1e6 or x.X,x.Y==math.huge and 1e6 or x.Y} elseif t=="Color3" then return "#"..x:ToHex() elseif t=="EnumItem" then return x.Name
 elseif t=="NumberRange" then return {x.Min,x.Max} elseif t=="Content" then return x.Uri or ""
 elseif t=="Rect" then return {x.Min.X,x.Min.Y,x.Max.X,x.Max.Y} elseif t=="Font" then return {family=string.match(x.Family,"families/(.-)%.json"),weight=x.Weight.Value}
 elseif t=="ColorSequence" then local o={} for i,k in x.Keypoints do o[i]={k.Time,"#"..k.Value:ToHex()} end return o
 elseif t=="NumberSequence" then local o={} for i,k in x.Keypoints do o[i]={k.Time,k.Value} end return o
 elseif t=="number" then return math.round(x*1e4)/1e4 elseif t=="string" or t=="boolean" then return x else return nil end end `
const defaults = JSON.parse(await lua(`${V} local P=H:JSONDecode(${JSON.stringify(JSON.stringify(names))}) local out={} for c,ks in P do local i=Instance.new(c) out[c]={} for _,k in ks do local ok,x=pcall(function() return i[k] end) if ok then out[c][k]=v(x) else out[c][k]="ERR" end end end return H:JSONEncode(out)`))
writeFileSync('src/core/defaults.json', JSON.stringify(defaults, null, 1).replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (_, a) => `[${a.replace(/\s+/g, ' ')}]`) + '\n')
console.log('missing', Object.entries(defaults).flatMap(([c, p]: any) => Object.keys(names[c]!).map(i => names[c]![+i]!).filter(k => p[k] === undefined || p[k] === 'ERR').map(k => `${c}.${k}`)))
const enums = JSON.parse(await lua(`local o={} for _,e in {${Object.keys(ENUMS).map(e => `"${e}"`)}} do o[e]={} for _,i in (Enum::any)[e]:GetEnumItems() do o[e][i.Name]=i.Value end end return game:GetService("HttpService"):JSONEncode(o)`))
for (const [e, items] of Object.entries(ENUMS)) for (const [k, v] of Object.entries(items)) if (enums[e][k] !== v) console.log('WRONG', e, k, v, 'is', enums[e])

const S = 'local S=game:GetService("StudioDeviceSimulatorService")'
const list = JSON.parse(await lua(`${S} local o={} for _,id in S:GetDeviceListAsync() do local i=S:GetDeviceInfoAsync(id) local r={id=id} for k,x in i do r[k]=type(x)=="userdata" and tostring(x) or typeof(x)=="EnumItem" and x.Name or x end table.insert(o,r) end return game:GetService("HttpService"):JSONEncode(o)`))
writeFileSync('spike/out/devices.raw.json', JSON.stringify(list, null, 1))
for (const d of list) console.log(d.id, '|', d.Name, '|', d.DeviceForm ?? d.DeviceType ?? '', d.Width, d.Height, d.ResolutionScale, d.PixelDensity)
process.exit(0)
