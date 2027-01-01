// The script Roblox runs to put screens in a place. Nothing is changed for good until its last step saves, so all that
// could go wrong is looked at first. A screen is known by a mark on it, not by its name. What was added to it in Studio
// (scripts, sounds, attributes, tags) moves over to the new one.

import type { Doc } from './edits.ts'
import { slim } from './components.ts'
import { luaString, toLuau } from './export.ts'
import { CLASSES } from './model.ts'
import { compile, type Piece } from './sheet.ts'
import { READ, type Dump } from './studio.ts'

export interface Ask { /** Live: take out the script that shows the same screens as views. */ alone?: boolean; doc: Doc; /** The file's own mark. */ key: string; /** This sync's number, and the last one's. */ rev: number; last: number; publish: boolean; /** Go on in spite of what it warned about. */ anyway: boolean; /** The name of what is sent now, to know later what was changed since. */ sent: string; /** In a Studio that has the place open: nothing is saved, and it is one undo step there. By screen, which instance there is which element now. */ live?: Record<string, Record<string, string[]>> }
export interface Trouble { /** The place Roblox opened is older than the last sync. */ stale: boolean; /** Screens with the same name that did not come from this file. */ replace: string[]; /** Added in Studio to an element that is gone. */ lost: string[]; /** The place has its own RbxCharacterSounds, or may have: Roblox puts its default in it before a script can look. */ sounds?: 'own' | 'unsure' }
export type Done = { ok: true; added: string[]; updated: string[]; /** Things from Studio that were carried over. */ kept: number; /** From this file, but not in it any more. */ left: string[]; version: number; /** Live: what is set in each screen, as sent. */ trees?: Record<string, Dump> } | ({ ok: false } & Trouble)

/** Where each instance is, by its names, and which element that is with the tags it was given. The script walks the same way. */
export function parts(root: Piece): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  const go = (p: Piece, path: string) => {
    out[path] = [p.id ?? `=${path}`, ...p.tags]; const seen = new Map<string, number>()
    for (const c of p.children) { const n = (seen.get(c.name) ?? 0) + 1; seen.set(c.name, n); go(c, `${path && `${path}\n`}${c.name}${n > 1 ? `\t${n}` : ''}`) }
  }
  go(root, ''); return out
}

export function placeScript(a: Ask): string {
  if (!a.doc.screens.length) throw new Error('There is no screen to sync')
  const made = a.doc.screens.map(s => { const one = slim(a.doc, [s]); return `{id=${luaString(s.id!)},parts=${luaString(JSON.stringify(parts(compile(one)[0]!)))},make=function()\n${toLuau(one, true)}end}` })
  return `local KEY,REV,LAST,PUBLISH,ANYWAY=${luaString(a.key)},${a.rev},${a.last},${a.publish},${a.anyway}
local SENT,WAS=${luaString(a.sent)},{${Object.entries(a.live ?? {}).map(([id, w]) => `[${luaString(id)}]=${luaString(JSON.stringify(w))}`).join(',')}}
local KNOWN={${[...Object.keys(CLASSES), 'StyleSheet', 'StyleRule', 'StyleLink', 'StyleQuery'].map(c => `${c}=true`)}}
local MADE={
${made.join(',\n')}
}
${a.live ? LIVE.replace('Selection:Set(picked)\n', s => s + (a.alone ? ALONE : '')) : BODY}`
}

/**
 * Roblox puts its own player scripts in a place when a script starts on it, and saving would keep them there for good, at
 * the version of that day. Measured on a real place, Dec 30 2026: its PlayerModule is in StarterPlayer, before any other;
 * its RbxCharacterSounds is merged into one the place has, which leaves its AtomicBinding inside theirs.
 * That one's Source is Roblox's by then, so a customized one is lost whatever is done here. All other scripts are kept.
 */
export const SOUNDS = `do
	local s=game:GetService("StarterPlayer"):FindFirstChildOfClass("StarterPlayerScripts")
	local c=s and s:FindFirstChild("RbxCharacterSounds")
	local a=c and c:FindFirstChild("AtomicBinding")
	if c and (not a or a:FindFirstChild("AtomicBinding") or #c:GetChildren()>1 or next(c:GetAttributes())~=nil or #c:GetTags()>0) then bad.sounds="own"
	elseif LAST==0 then bad.sounds="unsure" end
end
`
export const TIDY = `do
	local sp=game:GetService("StarterPlayer")
	local scripts=sp:FindFirstChildOfClass("StarterPlayerScripts")
	local m=sp:FindFirstChild("PlayerModule")
	if m and m:FindFirstChild("CameraModule") and m:FindFirstChild("ControlModule") then m:Destroy() end
	local c=scripts and scripts:FindFirstChild("RbxCharacterSounds")
	local a=c and c:FindFirstChild("AtomicBinding")
	if a then
		local extra
		for _,x in a:GetChildren() do if x.Name=="AtomicBinding" then extra=x end end
		if extra then extra:Destroy()
		elseif #c:GetChildren()==1 and next(c:GetAttributes())==nil and #c:GetTags()==0 and c.Enabled then c:Destroy() end
	end
end
`
/** Which of this file's screens are in the place at this very revision. */
export const savedScript = (key: string, rev: number) => `local Http,names=game:GetService("HttpService"),{}
for _,root in {game:GetService("StarterGui"),game:GetService("ReplicatedStorage"),game:GetService("ServerStorage")} do
	for _,i in root:GetDescendants() do
		local v=i:IsA("ScreenGui") and i:GetAttribute("UIWebSync")
		local ok,m=pcall(Http.JSONDecode,Http,type(v)=="string" and v or "")
		if ok and type(m)=="table" and m.key==${JSON.stringify(key)} and m.rev==${rev} then table.insert(names,i.Name) end
	end
end
return {names=names,version=game.PlaceVersion}
`
const BODY = `local Http=game:GetService("HttpService")
local StarterGui=game:GetService("StarterGui")
local MARK,PARTS,ID="UIWebSync","UIWebParts","UIWebId"
local function json(i,name)
	local v=i:GetAttribute(name)
	if type(v)~="string" then return nil end
	local ok,r=pcall(Http.JSONDecode,Http,v)
	return ok and type(r)=="table" and r or nil
end
-- The script that an export brought along.
local function made(c)
	if not c:IsA("LocalScript") or c.Name~="Interactions" then return false end
	local ok,s=pcall(function() return c.Source end)
	return ok and string.find(s,"Made by Roblox UI ",1,true)~=nil
end
local function eachChild(i,path,f)
	local seen={}
	for _,c in i:GetChildren() do
		local n=(seen[c.Name] or 0)+1
		seen[c.Name]=n
		f(c,(path=="" and "" or path.."\\n")..c.Name..(n>1 and "\\t"..n or ""))
	end
end

local mine,newest={},0
for _,root in {StarterGui,game:GetService("ReplicatedStorage"),game:GetService("ServerStorage")} do
	for _,i in root:GetDescendants() do
		if i:IsA("ScreenGui") then
			local m=json(i,MARK)
			if m and m.key==KEY then
				mine[m.id]=mine[m.id] or i
				newest=math.max(newest,m.rev or 0)
			end
		end
	end
end

local out={ok=true,added={},updated={},kept=0,left={},version=0}
local bad={ok=false,stale=newest<LAST,replace={},lost={}}
local jobs,known,taken={},{},{}
for _,m in MADE do
	known[m.id]=true
	local old=mine[m.id]
	if not old then
		for _,c in StarterGui:GetChildren() do
			if c:IsA("ScreenGui") and not taken[c] and c.Name==m.make().Name then
				local k=json(c,MARK)
				-- One of this file's other screens keeps its place.
				if not (k and k.key==KEY) then old=c taken[c]=true table.insert(bad.replace,c.Name) break end
			end
		end
	end
	table.insert(jobs,{m=m,old=old,mark=old and mine[m.id]==old})
end
for id,i in mine do if not known[id] then table.insert(out.left,i.Name) end end

for _,j in jobs do
	local ui=j.m.make()
	local now=Http:JSONDecode(j.m.parts)
	local byId,byPath={}, {}
	local function learn(i,path)
		byPath[path]=i
		local id=now[path] and now[path][1]
		if id then byId[id]=i end
		-- So it is known again in Studio, whatever it is called there and wherever it is put.
		if id and string.sub(id,1,1)~="=" then i:SetAttribute(ID,id) end
		eachChild(i,path,learn)
	end
	learn(ui,"")
	j.ui,j.moves,j.drops,j.new=ui,{},{},{}
	local was=j.mark and (WAS[j.m.id] and Http:JSONDecode(WAS[j.m.id]) or json(j.old,PARTS))
	local carry
	-- Something of ours that was put inside something that is carried over whole: it is made anew elsewhere.
	local function within(i,path)
		eachChild(i,path,function(c,at)
			if was and was[at] then table.insert(j.drops,c) carry(c,at) else within(c,at) end
		end)
	end
	function carry(i,path)
		local p=was and was[path]
		local to
		if p then to=byId[p[1]] else to=byPath[path] end
		if path=="" then to=ui end
		if to then j.new[i]=to end
		if to and not i:IsA("StyleSheet") then
			for k,v in i:GetAttributes() do
				if k~=MARK and k~=PARTS and k~=ID and to:GetAttribute(k)==nil then to:SetAttribute(k,v) end
			end
			if p then for _,t in i:GetTags() do if not table.find(p,t,2) then to:AddTag(t) end end end
		end
		eachChild(i,path,function(c,at)
			local ours
			if was then ours=was[at]~=nil else ours=KNOWN[c.ClassName]==true or made(c) end
			if ours then carry(c,at)
			elseif to and c:IsA("UIComponent") and to:FindFirstChildOfClass(c.ClassName) then return
			elseif to then table.insert(j.moves,{c,to}) within(c,at)
			else table.insert(bad.lost,c.ClassName.." "..c:GetFullName()) end
		end)
	end
	if j.old then carry(j.old,"") end
end
${SOUNDS}if not ANYWAY and (bad.sounds or bad.stale or #bad.replace>0 or #bad.lost>0) then return bad end

for _,j in jobs do
	j.ui:SetAttribute(MARK,Http:JSONEncode({key=KEY,id=j.m.id,rev=math.max(REV,newest),sent=SENT}))
	j.ui:SetAttribute(PARTS,j.m.parts)
	local home=StarterGui
	if j.old then home=j.old.Parent end
	-- In this order one undo in Studio takes all of it back: nothing is out of the place in between.
	j.ui.Parent=home
	for _,v in j.moves do
		-- A copy of one of ours is not that one.
		v[1]:SetAttribute(ID,nil)
		for _,d in v[1]:GetDescendants() do if d:GetAttribute(ID)~=nil then d:SetAttribute(ID,nil) end end
		v[1].Parent=v[2]
		out.kept+=1
	end
	for _,c in j.drops do c.Parent=nil end
	if j.old then j.old.Parent=nil end
	table.insert(j.old and out.updated or out.added,j.ui.Name)
end
${TIDY}game:GetService("AssetService"):SavePlaceAsync({SaveWithoutPublish=not PUBLISH})
out.version=game.PlaceVersion
return out
`
/** The same in an open Studio, up to where the place would be saved. */
const ALONE = `do
	local s=game:GetService("StarterPlayer"):FindFirstChildOfClass("StarterPlayerScripts")
	s=s and s:FindFirstChild("Screens")
	if s then s.Parent=nil end
end
`
const LIVE = `${READ}${BODY.replace(SOUNDS, '').replace(/\$\{TIDY\}|game:GetService\("AssetService"\)[\s\S]*$/g, '').replace(TIDY, '')
  .replace('for _,j in jobs do\n\tj.ui:SetAttribute(MARK', `local Selection=game:GetService("Selection")
local picked=Selection:Get()
for _,j in jobs do\n\tj.ui:SetAttribute(MARK`)  .replace('\tj.ui,j.moves', '\tout.trees=out.trees or {}\n\tout.trees[j.m.id]=READ(ui)\n\tj.ui,j.moves').replace('then return bad end', 'then return Http:JSONEncode(bad) end')}-- What was selected is selected again.
for n,i in picked do
	for _,j in jobs do
		if j.old and (i==j.old or i:IsDescendantOf(j.old)) then picked[n]=j.new and j.new[i] or j.ui end
	end
end
Selection:Set(picked)
return Http:JSONEncode(out)
`
