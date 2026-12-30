// Does the sync script keep what was added in Studio, and stop when it would not? It runs in a real Studio, but on folders
// of its own in memory: no place is read or changed, and nothing is saved.
//   node spike/sync-studio.ts <name of the open Studio file> [a .rbxui.json]
import { readFileSync } from 'node:fs'
import { studio } from '../scripts/studio.ts'
import { apply, parse, type Doc, type Edit } from '../src/core/edits.ts'
import { resolved } from '../src/core/images.ts'
import { placeScript, SOUNDS, TIDY, type Ask } from '../src/core/sync.ts'
import { doc as interactions } from '../test/fixtures/interactions.ts'
import { shopScene } from './scenes.ts'

const [want, big] = process.argv.slice(2), c = await studio()
const all = JSON.parse(((await c.callTool({ name: 'list_roblox_studios', arguments: {} })) as any).content[0].text).studios as { id: string; name: string }[], id = all.find(s => s.name === want)?.id
if (!id) { console.log(`No Studio has ${want ?? '(say which file)'} open`); process.exit(1) }
// Stand-ins for the services, kept between calls. Never parented, so they are in no place.
const START = `_G.uiwebtest=_G.uiwebtest or {} local T=_G.uiwebtest for _,n in {"StarterGui","ReplicatedStorage","ServerStorage"} do if not T[n] then T[n]=Instance.new("Folder") T[n].Name=n end end local G=T.StarterGui\n`
const lua = async (code: string) => { const r: any = await c.callTool({ name: 'execute_luau', arguments: { studio_id: id, datamodel_type: 'Edit', code: `${START}return game:GetService("HttpService"):JSONEncode({(function() ${code} end)()})` } }, undefined, { timeout: 60000 }); const t = r.content[0].text as string; try { return JSON.parse(t)[0] } catch { throw new Error(t) } }
const mine = (s: string) => { const out = s.replace(TIDY, '').replace(SOUNDS, '').replace(/game:GetService\("(StarterGui|ReplicatedStorage|ServerStorage)"\)/g, 'T.$1').replace(/game:GetService\("AssetService"\):SavePlaceAsync\(.*\)/, ''); if (/SavePlaceAsync|GetService\("(?!HttpService)/.test(out)) throw new Error('The script would reach the place itself'); return out }

let doc: Doc = { version: 1, styles: [{ class: 'Frame', id: 'st', name: 'Card', props: { BackgroundColor3: '#102030' } }], screens: [{ class: 'ScreenGui', id: 's1', name: 'Shop', children: [
  { class: 'Frame', id: 'p', name: 'Panel', props: { Size: [0, 300, 0, 200] }, styles: ['st'], children: [{ class: 'UICorner', id: 'uc', props: { CornerRadius: [0, 8] } }, { class: 'TextButton', id: 'b', name: 'Buy', props: { Text: 'Buy' }, when: { ':Hover': { TextSize: 20 } } }, { class: 'Frame', id: 'r1', name: 'Row' }, { class: 'Frame', id: 'r2', name: 'Row' }] }] }] }
let rev = 0; const sync = async (more: Partial<Ask> = {}) => { const r = await lua(mine(placeScript({ doc, key: 'k1', rev: rev + 1, last: rev, publish: false, anyway: false, sent: `s${rev}`, ...more }))); if (r.ok) rev++; return r }
const edit = (...e: Edit[]) => { doc = apply(doc, e) }, S = 'local s=G:FindFirstChild("Shop",true) '
let failed = 0; const is = (what: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? 'ok  ' : 'NOT ', what, ok ? '' : `got ${JSON.stringify(got)} wanted ${JSON.stringify(want)}`) }

await lua('_G.uiwebtest=nil return 1')
let r = await sync(); is('added', [r.ok, r.added], [true, ['Shop']])
await lua(`${S}local a=Instance.new("LocalScript") a.Name="BuyScript" a.Parent=s.Panel.Buy local rows={} for _,x in s.Panel:GetChildren() do if x.Name=="Row" then table.insert(rows,x) end end local w=Instance.new("ModuleScript") w.Name="Second" w.Parent=rows[2]
local f=Instance.new("Frame") f.Name="Mine" f.Parent=s.Panel Instance.new("Sound").Parent=s s.Panel.Buy:SetAttribute("Price",5) s.Panel.Buy:AddTag("Purchasable") s:SetAttribute("Owner","me") return 1`)
edit({ op: 'set', id: 'b', name: 'BuyNow', props: { Text: 'Buy now' } }, { op: 'move', id: 'b', parent: 'r1' }, { op: 'set', id: 'p', styles: [] })
r = await sync(); is('updated, and four things carried over', [r.ok, r.updated, r.kept], [true, ['Shop'], 4])
is('the script follows a button that was renamed and moved', await lua(`${S}local b=s.Panel.Row.BuyNow return {b.Text,b:FindFirstChild("BuyScript")~=nil,b:GetAttribute("Price"),b:HasTag("Purchasable"),s:GetAttribute("Owner"),s:FindFirstChildOfClass("Sound")~=nil,s.Panel:FindFirstChild("Mine")~=nil}`), ['Buy now', true, 5, true, 'me', true, true])
is('the second of two alike keeps its own', await lua(`${S}local n={} for _,x in s.Panel:GetChildren() do if x.Name=="Row" then table.insert(n,x:FindFirstChild("Second")~=nil) end end return n`), [false, true])
is('a style that was taken off is off', await lua(`${S}return s.Panel:HasTag("Card")`), false)
is('one screen, and one style sheet', await lua(`${S}local n=0 for _,x in s:GetChildren() do if x:IsA("StyleSheet") then n+=1 end end return {#G:GetChildren(),n}`), [1, 1])
r = await sync(); is('again, with nothing new', [r.ok, r.kept], [true, 4])
edit({ op: 'delete', id: 'b' }); r = await sync(); is('stops when a script would be lost', [r.ok, r.lost], [false, ['LocalScript StarterGui.Shop.Panel.Row.BuyNow.BuyScript']])
is('and has changed nothing', await lua(`${S}return s.Panel.Row:FindFirstChild("BuyNow")~=nil`), true)
r = await sync({ anyway: true }); is('goes on when told to', [r.ok, r.kept], [true, 3])
r = await sync({ last: 99 }); is('sees an older place', [r.ok, r.stale], [false, true])
await lua(`${S}s.Parent=T.ReplicatedStorage return 1`); r = await sync(); is('finds a screen that was moved', [r.ok, r.updated, await lua('return {#G:GetChildren(),T.ReplicatedStorage:FindFirstChild("Shop")~=nil}')], [true, ['Shop'], [0, true]])
await lua('_G.uiwebtest=nil return 1'); await lua('local s=Instance.new("ScreenGui") s.Name="Shop" local p=Instance.new("Frame") p.Name="Panel" p.Parent=s Instance.new("LocalScript").Parent=p s.Parent=G return 1')
r = await sync({ last: 0 }); is('asks before it takes the place of another Shop', [r.ok, r.replace], [false, ['Shop']])
r = await sync({ last: 0, anyway: true }); is('and keeps the scripts in it', [r.ok, r.kept, await lua(`${S}return {#G:GetChildren(),s.Panel:FindFirstChildOfClass("LocalScript")~=nil}`)], [true, 1, [1, true]])
doc = { ...doc, screens: [...doc.screens, { class: 'ScreenGui', id: 's2', name: 'Shop' }] }; r = await sync(); is('two screens of one name', [r.ok, r.added, r.updated], [true, ['Shop'], ['Shop']])
await lua('_G.uiwebtest=nil return 1'); await lua('local s=Instance.new("ScreenGui") s.Name="Shop" s.Parent=G return 1'); r = await sync({ last: 0, anyway: true }); is('two new ones and one that was there', [r.ok, r.added, r.updated, await lua('return #G:GetChildren()')], [true, ['Shop'], ['Shop'], 2])
doc = { version: 1, screens: [{ ...shopScene, id: 's9' }] }; r = await sync(); is('what is gone from the file is named', [r.ok, r.left, r.added], [true, ['Shop', 'Shop'], ['Shop']])
// What the editor made it makes again, once; what someone else called Interactions stays.
await lua('_G.uiwebtest=nil return 1'); doc = parse(structuredClone(interactions)); rev = 0; r = await sync(); is('screens with interactions', [r.ok, r.added], [true, ['HUD', 'Shop', 'Settings']])
await lua(`${S}local x=Instance.new("LocalScript") x.Name="Interactions" x.Source="print('mine')" x.Parent=s.Window return 1`); edit({ op: 'set', id: 'win', motion: { from: 'Bottom', time: 0.3 } }); r = await sync()
is('the script is made anew, and only one', [r.ok, r.kept, await lua(`${S}local n=0 for _,c in s:GetChildren() do if c.Name=="Interactions" then n+=1 end end return {n,s.Interactions.Source:find('from = "Bottom"',1,true)~=nil,s.Window.Interactions.Source}`)], [true, 1, [1, true, "print('mine')"]])
if (big) { await lua('_G.uiwebtest=nil return 1'); doc = resolved(parse(JSON.parse(readFileSync(big, 'utf8'))), () => '1').doc; const s = placeScript({ doc, key: 'k2', rev: 1, last: 0, publish: false, anyway: false, sent: "s" }), t = Date.now(); rev = 0; r = await sync({ key: 'k2' }); is(`a whole file, ${(s.length / 1000).toFixed(0)} KB, ${Date.now() - t} ms`, [r.ok, r.added.length], [true, doc.screens.length]); r = await sync({ key: 'k2' }); is('and again', [r.ok, r.kept], [true, 0]) }
await lua('_G.uiwebtest=nil return 1')
console.log(failed ? `${failed} wrong` : 'all right'); process.exit(failed ? 1 : 0)
