// Where views go: a folder on disk, as a rule one that Rojo brings into the game, or the place that is open in Studio.
// Each knows what is there already, and what of a framework and of the script that shows the views is missing.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { luaString } from '../core/export.ts'
import type { Way } from '../core/views.ts'
import { files, lines, NEEDS, tree, fromWally } from './packages.ts'
import type { Studios } from './studio.ts'

/** `ours`: a sync put it there, with no script of someone else in it. `used`: a script elsewhere speaks of it. */
export interface Gui { name: string; ours: boolean; used: boolean }
export interface Put { files: [string, string][]; packages?: Way | undefined; starter?: string | undefined; /** In place of the script that is there. */ again?: boolean; /** Of StarterGui, to take out. */ out?: string[] }
export interface Spot {
  /** Nothing can be written there. */ problem?: string; /** The views and the runtime that are there, by file name in small letters. */ read(file: string): string | undefined; list(): string[]
  /** What code calls the folder of the views, such as ReplicatedStorage.Views, if that is known. */ base?: string
  /** Of the framework: there, to be added with the views, or neither, and then why. */ has: 'there' | 'missing' | 'no'; note?: string; /** More than the packages that is changed for it. */ also?: string
  /** The script that shows the views. Without `at`, none can be made, for a reason that `why` says. */ starter: { at?: string; text?: string; /** It is there and someone turned it off. */ off?: boolean; why?: string }
  /** Whether something in the game shows views already, as far as can be seen. */ mounts?: boolean
  /** ScreenGuis of the place itself, which would show beside a view of the same one. */ guis: Gui[]
  put(p: Put): Promise<void>
}
/** What the framework's module is called, and what holds it. */
const parted = (lib: string) => { const p = lib.split('.'); return { name: p.at(-1)!, home: p.slice(0, -1) } }
const elsewhere = (way: Way, lib: string) => `There is no ${parted(lib).name} in ${parted(lib).home.join('.')}. Check where ${way} is`

// MARK: a folder

interface Mapped { at: string[]; dir: string }
/** The Rojo project that a folder is in, and which folders it takes where. */
function project(folder: string): { dir: string; file: string; maps: Mapped[] } | null {
  for (let d = folder; ; d = dirname(d)) {
    const all = existsSync(d) ? readdirSync(d).filter(f => f.endsWith('.project.json')) : [], file = all.includes('default.project.json') ? 'default.project.json' : all.length === 1 ? all[0] : undefined
    if (file) try {
      const maps: Mapped[] = [], t = JSON.parse(readFileSync(join(d, file), 'utf8')).tree, walk = (n: any, at: string[]) => { const p = typeof n?.$path === 'string' ? n.$path : n?.$path?.optional; if (typeof p === 'string') maps.push({ at, dir: resolve(d, p) }); for (const [k, v] of Object.entries(n ?? {})) if (!k.startsWith('$') && v && typeof v === 'object') walk(v, [...at, k]) }
      // A project of a part of a game, such as a package, says nothing of where that goes.
      if (t?.$className === 'DataModel') { walk(t, []); return { dir: d, file, maps } }
    } catch { /* not one that can be read */ }
    if (dirname(d) === d || d === homedir()) return null
  }
}
const under = (dir: string, f: string) => { const r = relative(dir, f); return r === '' ? [] : r.startsWith('..') || isAbsolute(r) ? null : r.split(sep) }
const best = (m: Mapped[], size: (m: Mapped) => number) => [...m].sort((a, b) => size(b) - size(a))[0]
/** Where in the game a folder is. */
const inGame = (maps: Mapped[], f: string) => { const m = best(maps.filter(m => under(m.dir, f)), m => m.dir.length); return m && [...m.at, ...under(m.dir, f)!] }
/** Which folder becomes this in the game. */
const onDisk = (maps: Mapped[], at: string[]) => { const m = best(maps.filter(m => m.at.length <= at.length && m.at.every((x, i) => x === at[i])), m => m.at.length); return m && join(m.dir, ...at.slice(m.at.length)) }
/** The project with one more folder in ReplicatedStorage, and the rest of it as it was written. Nothing, if that is not sure to work. */
export function mapped(json: string, name: string): string | undefined {
  try {
    const want = JSON.parse(json), had = want.tree.ReplicatedStorage, line = `"${name}": { "$path": "${name}" }`; if (had?.[name]) return undefined; want.tree.ReplicatedStorage = { ...had, [name]: { $path: name } }
    const m = had ? /^([ \t]*)"ReplicatedStorage"\s*:\s*\{/m.exec(json) : /^([ \t]*)"tree"\s*:\s*\{/m.exec(json); if (!m) return undefined
    const rest = json.slice(m.index + m[0].length), step = /\n([ \t]*)\S/.exec(rest)?.[1] ?? `${m[1]}  `, comma = /^\s*\}/.test(rest) ? '' : ',', add = had ? line : `"ReplicatedStorage": { ${line} }`, out = `${json.slice(0, m.index + m[0].length)}\n${step}${add}${comma}${rest}`
    const flat = (x: any): any => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, flat(v)])) : x
    return JSON.stringify(flat(JSON.parse(out))) === JSON.stringify(flat(want)) ? out : undefined
  } catch { return undefined }
}
const text = (f: string) => { try { return readFileSync(f, 'utf8') } catch { return undefined } }
const write = (f: string, b: string | Buffer) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f + '.tmp', b); renameSync(f + '.tmp', f) }

export function folder(typed: string, way: Way, lib: string): Spot {
  const dir = typed && resolve(typed.replace(/^~(?=\/|$)/, homedir())), nothing = { read: () => undefined, list: () => [], has: 'no' as const, starter: {}, guis: [], put: async () => {} }
  const problem = !dir ? 'Choose the folder of your game to write to' : !isAbsolute(typed.replace(/^~(?=\/|$)/, homedir())) ? 'Give the whole path of the folder, from / or ~' : existsSync(dir) ? statSync(dir).isDirectory() ? undefined : 'That is a file, not a folder' : existsSync(dirname(dir)) ? undefined : `There is no folder ${dirname(dir)}`
  if (problem) return { problem, ...nothing }
  const p = project(dir), { name, home } = parted(lib), at = p && inGame(p.maps, dir), base = at?.length && /^Replicated(Storage|First)$/.test(at[0]!) ? at.join('.') : undefined
  // One that is not in a folder of packages is mapped by itself.
  const line = lib.split('.')[1]!, mapping = p && name === way && lib.split('.').length - (fromWally(way) || home.length > 1 ? 1 : 0) === 2 && home[0] === 'ReplicatedStorage' && !onDisk(p.maps, [...home, name]) ? mapped(readFileSync(join(p.dir, p.file), 'utf8'), line) : undefined, packs = p && (onDisk(p.maps, home) ?? (mapping ? join(p.dir, ...home.slice(1)) : p.maps.find(m => m.at.join('.') === lib && m.dir.endsWith(`${sep}${name}`))?.dir.slice(0, -name.length - 1))), module = (n: string) => !!packs && ['.lua', '.luau', ''].some(e => existsSync(join(packs, n + e))), toml = p && join(p.dir, 'wally.toml'), wally = toml && fromWally(way) ? text(toml) : undefined, listed = wally !== undefined && new RegExp(`^\\s*"?${name}"?\\s*=`, 'm').test(wally)
  const has = module(name) && !mapping ? 'there' : p && packs && name === way && (!listed || module(name)) ? 'missing' : 'no', HOME = ['StarterPlayer', 'StarterPlayerScripts']
  // As a rule a project has a folder of its own in there, such as Client.
  const scripts = p && (onDisk(p.maps, HOME) ?? p.maps.find(m => m.at.length === 3 && HOME.every((x, i) => m.at[i] === x) && !/\.luau?$/.test(m.dir))?.dir), starter = scripts ? join(scripts, 'Screens.client.luau') : undefined
  const note = has !== 'no' ? undefined : !p ? `This folder is in no Rojo project, so ${way} is not added and no script is made` : listed ? `wally.toml already asks for ${name}. Run wally install to get it` : name !== way ? elsewhere(way, lib) : `${p.file} brings nothing into ${home.join('.')}, so ${way} cannot be added. Give ${home.length > 1 ? home.at(-1) : name} a folder there: "${line}": { "$path": "${line}" }`
  const ready = has === 'missing' || has === 'there' && Object.keys(NEEDS[way]).every(n => n === way || module(n))
  const all = () => existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.luau')) : [], short = (f: string) => p ? relative(p.dir, f) : f, old = starter === undefined ? undefined : text(starter)
  return {
    read: f => { const n = all().find(x => x.toLowerCase() === f.toLowerCase()); return n && text(join(dir, n)) }, list: all, ...(base ? { base } : {}), has, ...(note ? { note } : {}), ...(has === 'missing' && (wally !== undefined && !listed || mapping) ? { also: [wally !== undefined && !listed ? 'wally.toml' : '', mapping ? p!.file : ''].filter(Boolean).join(' and ') } : {}), guis: [],
    starter: !p ? {} : !base ? { why: 'The views are not in ReplicatedStorage, so no script is made to show them' } : !starter ? { why: `${p.file} has no folder for StarterPlayerScripts, so no script is made to show the views` } : !ready ? {} : { at: short(starter), ...(old !== undefined ? { text: old } : {}) },
    async put(w) {
      // The download first: without it, nothing is written.
      const got = w.packages ? await files(w.packages) : undefined
      if (got) {
        // What Wally put there stays as it is.
        const were = new Set(existsSync(join(packs!, '_Index')) ? readdirSync(join(packs!, '_Index')) : []); for (const [f, b] of got) { const [top, pack] = f.split('/'), to = join(packs!, ...f.split('/')); if (top === '_Index' ? !were.has(pack!) : !existsSync(to)) write(to, b) }
        if (mapping) write(join(p!.dir, p!.file), mapping)
        if (wally !== undefined && !listed) { const add = `${lines(w.packages!).join('\n')}\n`, h = /^\[dependencies\][^\n]*\n/m; write(toml!, h.test(wally) ? wally.replace(h, m => m + add) : `${wally.replace(/\n*$/, '\n')}\n[dependencies]\n${add}`) }
      }
      for (const [f, code] of w.files) write(join(dir, f), code); if (w.starter !== undefined && starter && (w.again || !existsSync(starter))) write(starter, w.starter)
    },
  }
}

// MARK: an open place

/** Where views go in a place. */
export const BASE = 'ReplicatedStorage.Views'
const AT = `local function at(path) local x=game for i,n in path do x=if i==1 then x:FindService(n) else x:FindFirstChild(n) if not x then return nil end end return x end`, path = (p: string[]) => `{${p.map(luaString).join(',')}}`
export async function place(studios: Studios, id: string, way: Way, lib: string): Promise<Spot> {
  const { name, home } = parted(lib), needs = Object.keys(NEEDS[way])
  const was = JSON.parse(await studios.run(id, `${AT}
local views,has,guis={},{},{}
local f=at(${path(BASE.split('.'))})
if f then for _,m in f:GetChildren() do if m:IsA("ModuleScript") and (m.Name=="Runtime" or string.sub(m.Name,-4)=="View") then views[m.Name..".luau"]=m.Source end end end
local p=at(${path(home)})
local kept=${home.length > 1 ? 'p' : `p and p:FindFirstChild(${luaString(name)})`}
if p then for _,n in ${path([...new Set([name, ...needs])])} do if p:FindFirstChild(n) then has[n]=true end end end
local Gui,others,mounts=game:GetService("StarterGui"),{},false
for _,n in {"Workspace","ReplicatedStorage","ReplicatedFirst","ServerScriptService","StarterPlayer","StarterPack","StarterGui"} do
	for _,x in game:GetService(n):GetDescendants() do
		if x:IsA("LuaSourceContainer") and not (kept and (x==kept or x:IsDescendantOf(kept))) and not (f and x:IsDescendantOf(f)) then
			table.insert(others,x)
			if string.find(x.Source,"ReactRoblox",1,true) or string.find(x.Source,"[%w_]%.mount%(") or string.find(x.Source,"%f[%w]scoped%(") then mounts=true end
		end
	end
end
for _,g in Gui:GetChildren() do
	if g:IsA("ScreenGui") then
		local ours,used=g:GetAttribute("UIWebSync")~=nil,false
		for _,x in others do
			if x:IsDescendantOf(g) then
				if x.Name~="Interactions" or not string.find(x.Source,"Made by Roblox UI ",1,true) then ours=false end
			elseif string.find(x.Source,"%f[%w_]"..string.gsub(g.Name,"%p","%%%0").."%f[^%w_]") and not string.find(x.Source,"Made by Roblox UI ",1,true) then used=true end
		end
		table.insert(guis,{name=g.Name,ours=ours,used=used})
	end
end
local s=at({"StarterPlayer","StarterPlayerScripts","Screens"})
return game:GetService("HttpService"):JSONEncode({views=views,has=has,guis=guis,mounts=mounts,starter=if s then (if s:IsA("LuaSourceContainer") then s.Source else "") else nil,off=s~=nil and s:IsA("BaseScript") and not s.Enabled})`)) as { views: Record<string, string>; has: Record<string, boolean>; guis: Gui[]; mounts?: boolean; starter?: string; off?: boolean }
  const service = /^(ReplicatedStorage|ReplicatedFirst)$/.test(home[0] ?? ''), has = was.has[name] ? 'there' : name === way && service ? 'missing' : 'no', ready = has === 'missing' || has === 'there' && needs.every(n => was.has[n] || n === way)
  return {
    read: f => was.views[f], list: () => Object.keys(was.views), base: BASE, has, ...(has === 'no' ? { note: elsewhere(way, lib) } : {}), guis: was.guis, mounts: !!was.mounts, starter: ready ? { at: 'StarterPlayerScripts.Screens', ...(was.starter !== undefined ? { text: was.starter } : {}), ...(was.off ? { off: true } : {}) } : {},
    async put(w) {
      const all = JSON.stringify({ packs: w.packages ? tree(await files(w.packages)) : [], views: w.files.map(([f, s]) => [f.replace(/\.luau$/, ''), s]), starter: w.starter, again: w.again, out: w.out ?? [] })
      // In parts, as one script can only be so long. The last makes everything, as one step that can be undone.
      const PART = 150_000; for (let i = 0; i < all.length; i += PART) await studios.run(id, `_G.UIWebIn=${i ? '_G.UIWebIn' : '{}'} table.insert(_G.UIWebIn,${luaString(all.slice(i, i + PART))}) return '{"ok":true}'`)
      const r = JSON.parse(await studios.run(id, `${AT}
local Http=game:GetService("HttpService")
local all=table.concat(_G.UIWebIn) _G.UIWebIn=nil
all=Http:JSONDecode(all)
local function make(m)
	local x=Instance.new(if m.v then "StringValue" elseif m.s then "ModuleScript" else "Folder")
	x.Name=m.n
	if m.v then x.Value=m.v elseif m.s then x.Source=m.s end
	for _,k in m.k do make(k).Parent=x end
	return x
end
local function folder(path)
	local x=game:GetService(path[1])
	for i=2,#path do local n=x:FindFirstChild(path[i]) if not n then n=Instance.new("Folder") n.Name=path[i] n.Parent=x end x=n end
	return x
end
local ok,why=pcall(function()
	-- What is there already stays as it is.
	local packs={}
	for _,m in all.packs do table.insert(packs,make(m)) end
	local p=if #packs>0 then folder(${path(home)}) else nil
	for _,x in packs do
		local had=p:FindFirstChild(x.Name)
		if not had then x.Parent=p elseif x.Name=="_Index" then for _,k in x:GetChildren() do if not had:FindFirstChild(k.Name) then k.Parent=had end end end
	end
	local v=folder(${path(BASE.split('.'))})
	for _,f in all.views do
		local m=v:FindFirstChild(f[1])
		-- Studio's undo does not take back a change of Source, but it does take back another script in its place.
		local n=if m then m:Clone() else Instance.new("ModuleScript")
		n.Name=f[1]
		n.Source=f[2]
		if m then m.Parent=nil end
		n.Parent=v
	end
	for _,n in all.out do for _,g in game:GetService("StarterGui"):GetChildren() do if g.Name==n and g:IsA("ScreenGui") and g:GetAttribute("UIWebSync") then g.Parent=nil end end end
	local home=game:GetService("StarterPlayer"):FindFirstChildOfClass("StarterPlayerScripts")
	local had=home and home:FindFirstChild("Screens")
	if had and had:IsA("BaseScript") and not had.Enabled then all.starter=nil end
	if all.starter and had and all.again then had.Parent=nil had=nil end
	if all.starter and home and not had then local s=Instance.new("LocalScript") s.Name="Screens" s.Source=all.starter s.Parent=home end
end)
return Http:JSONEncode({ok=ok,why=if ok then nil else tostring(why)})`)) as { ok: boolean; why?: string }
      if (!r.ok) throw new Error(`Studio could not write everything: ${r.why}. Undo in Studio takes back what was written`)
    },
  }
}
