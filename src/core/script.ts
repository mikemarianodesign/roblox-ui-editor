// The script that a ScreenGui with interactions is exported with: a list of what does what, and what makes it work. It does
// in Roblox what src/core/live.ts does in the editor.

import { type Links, type Path, expand, inside } from './components.ts'
import type { Doc } from './edits.ts'
import { NO_MAX } from './edits.ts'
import { luaString } from './export.ts'
import { popups } from './input.ts'
import { range, scripted, shows, snapped, tabs, windows } from './live.ts'
import { waits } from './particles.ts'
import { glyphKey, going, isButton, parseWhen, type Motion, type Node } from './model.ts'

export const SCRIPT = 'Interactions'
/** The tag of a button that is selected, which :Selected goes by. */
export const SELECTED = 'IsSelected'

/** What starts it, where it is a script of its own. */
export const START = '\nrun(script.Parent)\n'

/** Luau that stands where a value would. */
export class Raw { code: string; /** The list that it is of. */ of: string; constructor(code: string, of: string) { this.code = code; this.of = of } }
export const lua = (v: unknown): string => v instanceof Raw ? v.code : typeof v === 'string' ? luaString(v) : Array.isArray(v) ? !v.length ? '{}' : `{ ${v.map(lua).join(', ')} }` : typeof v === 'object' && v ? `{ ${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${k} = ${lua(x)}`).join(', ')} }` : String(v)
const list = (name: string, rows: unknown[]) => `local ${name} = {${rows.length ? `\n${rows.map(r => `\t${lua(r)},`).join('\n')}\n` : ''}}`

/** The ways to everything in the file, for what goes to another screen. */
function ways(doc: Doc): Map<string, Path> {
  const out = new Map<string, Path>(Object.entries(doc.links?.out ?? {})), walk = (n: Node, path: Path) => { out.set(n.id!, path); const seen = new Map<string, number>(); for (const c of n.children ?? []) { const x = c.name ?? c.class, i = (seen.get(x) ?? 0) + 1; seen.set(x, i); walk(c, [...path, i > 1 ? [x, i] : x]) } }
  for (const s of doc.screens) walk(expand(doc, s), [s.name ?? s.class]); return out
}
/** What is in a screen that does something: each list goes to the function of that name in the script. */
export const LISTS = ['windows', 'buttons', 'tabs', 'switches', 'sliders', 'shortcuts', 'hints', 'bursts'] as const
export type Parts = Record<typeof LISTS[number], any[]>
/** What a screen needs to work, or null if nothing in it does anything. `path` is the way to an element from its ScreenGui. */
export function scriptOf(doc: Doc, root: Node, path: (id: string) => Path | undefined): string | null { const p = partsOf(doc, root, path); return p && `${HEAD}\n${LISTS.map(k => list(k.toUpperCase(), p[k])).join('\n')}\n${BODY}${RUN}` }
export function partsOf(doc: Doc, root: Node, path: (id: string) => Path | undefined): Parts | null {
  const nodes = [root, ...inside(root)], acting = nodes.filter(n => n.interaction)
  const wanted = new Set([...acting.map(n => n.interaction!.target), ...doc.screens.filter(s => s.id !== root.id).flatMap(s => { const t = expand(doc, s); return [t, ...inside(t)].map(n => n.interaction?.target) }), ...(doc.links as Links | undefined)?.in ?? []].filter((id): id is string => id !== undefined))
  const asked = [...wanted].filter(id => nodes.some(n => n.id === id)), mine = [...asked, ...scripted(root, new Set(asked))]; const keyed = nodes.filter(n => n.shortcut && isButton(n)), hints = nodes.filter(n => glyphKey(n.props?.Image)); if (!acting.length && !mine.length && !keyed.length && !hints.length && !nodes.some(n => n.burst)) return null
  const moving = windows([root], mine), going_ = waits([root], new Set(moving.keys())), far = ways(doc), way = (m: Motion, open: boolean) => { const t = going(m, open); return { from: t.from, time: t.time, style: t.style ?? 'Quad', direction: t.direction ?? 'Out', delay: t.delay ?? 0 } }, motion = (n: Node) => ({ at: path(n.id!), open: way(n.motion!, true), close: way(n.motion!, false) })
  /** Where a button leads: in this screen, or by way of another one. */
  const to = (id: string) => { const p = path(id); if (p) return { to: p }; const f = far.get(id); return f && { screen: f[0], to: f.slice(1) } }
  const pops = popups([root, ...doc.screens.filter(s => s.id !== root.id).map(s => expand(doc, s))]), closes = new Set(doc.screens.flatMap(s => [...inside(expand(doc, s))]).filter(n => n.interaction?.does === 'Close' || n.interaction?.does === 'OpenClose').map(n => n.interaction!.target))
  /** A window that some screens hide by themselves: how it starts, and on which screens it is otherwise, the last one first. */
  const varies = (id: string) => { const n = nodes.find(n => n.id === id)!, k = n.class === 'ScreenGui' ? 'Enabled' : 'Visible', on = new Map(Object.entries(n.when ?? {}).flatMap(([w, p]) => { const q = parseWhen(w); return q?.query && !q.state && typeof p[k] === 'boolean' ? [[q.query, p[k] as boolean] as const] : [] })); if (!on.size) return undefined
    return { shows: shows(n), on: (doc.queries ?? []).filter(q => on.has(q.name)).reverse().map(q => ({ shows: on.get(q.name)!, min: q.MinSize, max: q.MaxSize?.map(x => Math.min(x, NO_MAX)), input: q.PreferredInput })) } }
  const backs = (id: string) => { const n = nodes.find(n => n.id === id)!; return closes.has(id) && !inside(n).some(c => c.shortcut === 'ButtonB') }
  /** The buttons in a window that close it, which a gamepad does not start on. */
  const shutting = (id: string) => { const l = [...inside(nodes.find(n => n.id === id)!)].filter(n => n.interaction?.target === id && n.interaction.does !== 'Open').map(n => path(n.id!)); return l.length ? l : undefined }
  const rows = tabs([root]).map(r => r.flatMap(t => { const x = to(t.interaction!.target!); return x ? [{ at: path(t.id!), ...x }] : [] })).filter(r => r.length)
  const buttons = acting.filter(n => isButton(n) && ['Open', 'Close', 'OpenClose'].includes(n.interaction!.does)).flatMap(n => { const x = to(n.interaction!.target!); return x ? [{ at: path(n.id!), does: n.interaction!.does, auto: n.interaction!.autoClose || undefined, ...x }] : [] })
  const switches = acting.filter(n => n.interaction!.does === 'Switch').map(n => ({ at: path(n.id!), value: n.interaction!.value === true }))
  const sliders = acting.filter(n => n.interaction!.does === 'Slider').map(n => { const a = n.interaction!, r = range(a), p = (id?: string) => id === undefined ? undefined : path(id); return { at: path(n.id!), value: snapped(a, r.value), min: r.min, max: r.max, step: r.step, suffix: a.suffix || undefined, fill: p(a.fill), handle: p(a.handle), label: p(a.label) } })
  return {
    windows: mine.map(id => ({ at: path(id), popup: pops.has(id) || undefined, closes: pops.has(id) && backs(id) || undefined, last: pops.has(id) ? shutting(id) : undefined, varies: varies(id), motion: (moving.get(id) ?? []).length ? moving.get(id)!.map(motion) : undefined })),
    buttons: buttons,
    tabs: rows,
    switches: switches,
    sliders: sliders,
    shortcuts: keyed.map(n => ({ at: path(n.id!), key: n.shortcut, toggles: n.interaction?.does === 'OpenClose' && n.interaction.target !== undefined ? to(n.interaction.target) : undefined })),
    hints: hints.map(n => ({ at: path(n.id!), key: glyphKey(n.props!.Image) })),
    bursts: going_.map(w => ({ at: path(w.n.id!), count: w.n.burst!.count, delay: w.n.burst!.delay || undefined, press: w.button === undefined ? undefined : to(w.button), open: w.window === undefined ? undefined : path(w.window) })).filter(w => w.press || w.open),
  }
}

const HEAD = `--!nocheck
-- Made by Roblox UI Editor. The next export or sync replaces this script, so keep your own code in another one.
--
-- From your own LocalScripts, with attributes:
--   window:SetAttribute("Open", true)     opens a window or a tab's page, with its animation; false closes it
--   control:SetAttribute("Value", 50)     sets a slider, or a switch with true and false
--   window:GetAttributeChangedSignal("Open"):Connect(function() ... end)     and the same for "Value"
-- Buttons that are selected have the tag "${SELECTED}".
-- With a gamepad, the selection goes into a popup when it opens (to its open tab, or to its first button that does not close
--   it) and back when it closes, and B closes it. To start somewhere else, set GuiService.SelectedObject before you open it.
-- A button with a shortcut has an InputContext called Shortcut. For a button that your own code handles, connect both:
--   button.Activated:Connect(buy)
--   button:WaitForChild("Shortcut").Action.Pressed:Connect(buy)

-- Each path is by name, from the ScreenGui; { "Card", 2 } is the second one called Card.`

export const BODY = `
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local GuiService = game:GetService("GuiService")
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ContentProvider = game:GetService("ContentProvider")

-- On the popups that are open, in every ScreenGui; the attribute OpenedAt says which one is in front.
local OPEN_POPUP = "OpenPopup"
-- Over the game's own InputContexts, so that a button of the UI does nothing else at the same time.
local PRIORITY = 2000

local function front()
	local best, latest = nil, -1
	for _, w in CollectionService:GetTagged(OPEN_POPUP) do
		local at = w:GetAttribute("OpenedAt") or 0
		if at > latest then
			best, latest = w, at
		end
	end
	return best
end
-- One button of the gamepad, as an InputAction.
local function binding(parent, name, key)
	local context = Instance.new("InputContext")
	context.Name = name
	context.Priority = PRIORITY
	context.Sink = true
	context.Enabled = false
	local action = Instance.new("InputAction")
	action.Name = "Action"
	action.Parent = context
	local bind = Instance.new("InputBinding")
	bind.Name = key
	bind.KeyCode = Enum.KeyCode[key]
	bind.Parent = action
	context.Parent = parent
	return context, action
end
local function within(w, x, y)
	local at, size = w.AbsolutePosition, w.AbsoluteSize
	return x >= at.X and y >= at.Y and x <= at.X + size.X and y <= at.Y + size.Y
end

local function find(root, path)
	for _, step in path do
		if typeof(step) == "Instance" then
			root = step
			continue
		end
		local name, nth = step, 1
		if type(step) == "table" then
			name, nth = step[1], step[2]
		end
		local found = nil
		if nth == 1 then
			found = root:WaitForChild(name, 10)
		else
			for _, child in root:GetChildren() do
				if child.Name == name then
					nth -= 1
					if nth == 0 then
						found = child
						break
					end
				end
			end
		end
		if not found then
			warn("Interactions: there is no " .. tostring(name) .. " in " .. root:GetFullName() .. ". Was it renamed or moved?")
			return nil
		end
		root = found
	end
	return root
end
-- What several parts of one screen know of each other.
local function shared()
	return { uses = {}, stays = {}, menus = {}, tabButtons = {}, bursts = {}, natural = {}, asks = {} }
end

-- Makes these parts of a screen work. What it answers makes them stop.
local function start(gui, parts, with)
	local ends, ended = {}, false
	local function on(signal, f)
		if not ended then
			local connection = signal:Connect(f)
			table.insert(ends, function()
				connection:Disconnect()
			end)
		end
	end
	local function keep(list, k, v)
		list[k] = v
		table.insert(ends, function()
			if list[k] == v then
				list[k] = nil
			end
		end)
	end
	local function join(list, v)
		table.insert(list, v)
		table.insert(ends, function()
			local i = table.find(list, v)
			if i then
				table.remove(list, i)
			end
		end)
	end
	-- What a button is for, which can be in another ScreenGui.
	local function target(b)
		if not b.screen then
			return find(gui, b.to)
		end
		local home = gui.Parent or Players.LocalPlayer:WaitForChild("PlayerGui")
		local screen = home:WaitForChild(b.screen, 10)
		if not screen then
			warn("Interactions: there is no ScreenGui called " .. b.screen)
			return nil
		end
		return find(screen, b.to)
	end
	local function key(w)
		return if w:IsA("ScreenGui") then "Enabled" else "Visible"
	end
	local function shows(w)
		return w:GetStyled(key(w))
	end
	-- Whether it is on the screen, with everything that it is in.
	local function visible(w)
		while w and (w:IsA("GuiObject") or w:IsA("LayerCollector")) do
			if not shows(w) then
				return false
			end
			w = w.Parent
		end
		return true
	end
	local function isOpen(w)
		local open = w:GetAttribute("Open")
		return if open == nil then shows(w) else open
	end
	-- A window with no script of ours in its ScreenGui still opens, only without its animation.
	local function setOpen(w, open)
		if with.asks[w] and with.asks[w](open) then
			return
		end
		if w:GetAttribute("Open") == nil then
			w[key(w)] = open
		else
			w:SetAttribute("Open", open)
		end
	end
	local function onOpen(w, f)
		on(w:GetAttributeChangedSignal("Open"), f)
		on(w:GetPropertyChangedSignal(key(w)), f)
	end
	-- A list that became longer out of sight, as in a closed window that is wider than an open one, keeps the length it had
	-- there, and does not scroll to its end. It is measured again once it shows.
	local function measure(w)
		local function again()
			if ended or not visible(w) then
				return
			end
			local lists = w:GetDescendants()
			table.insert(lists, w)
			for _, list in lists do
				local way = list:IsA("ScrollingFrame") and list.AutomaticCanvasSize
				if way and way ~= Enum.AutomaticSize.None then
					local at = list.CanvasPosition
					list.AutomaticCanvasSize = Enum.AutomaticSize.None
					list.AutomaticCanvasSize = way
					list.CanvasPosition = at
				end
			end
		end
		onOpen(w, function()
			if isOpen(w) then
				task.defer(again)
			end
		end)
	end
	-- What pressing each button does, also by its shortcut.
	local uses, stays, menus, tabButtons, bursts = with.uses, with.stays, with.menus, with.tabButtons, with.bursts
	local function leave(b)
		if not stays[b] then
			for _, menu in menus do
				if b:IsDescendantOf(menu.window) then
					menu.close()
				end
			end
		end
	end
	local function use(b, f)
		keep(uses, b, f)
		on(b.Activated, f)
	end
	local function select(button, on)
		if on then
			button:AddTag("${SELECTED}")
		else
			button:RemoveTag("${SELECTED}")
		end
	end

	-- How one element comes in and goes: which properties, and where they are when it is not there.
	local AWAY = {
		Left = UDim2.fromScale(-1, 0),
		Right = UDim2.fromScale(1, 0),
		Top = UDim2.fromScale(0, -1),
		Bottom = UDim2.fromScale(0, 1),
	}
	local function duration(way)
		return way.time + way.delay
	end
	local function mover(m)
		local element = find(gui, m.at)
		if not element then
			return nil
		end
		local scale = nil
		local SMALL = { Scale = 0.8, Pop = 0.001 }
		if SMALL[m.open.from] or SMALL[m.close.from] then
			scale = element:FindFirstChildOfClass("UIScale")
			if not scale then
				scale = Instance.new("UIScale")
				scale.Name = "OpenScale"
				scale.Parent = element
			end
		end
		-- The properties that this way of moving is about, each with its value away from rest.
		local function gone(from)
			if SMALL[from] then
				return { Scale = function(v)
					return v * SMALL[from]
				end }
			elseif AWAY[from] then
				return { Position = function(v)
					return v + AWAY[from]
				end }
			end
			local function clear()
				return 1
			end
			if element:IsA("CanvasGroup") then
				return { GroupTransparency = clear }
			elseif element:IsA("TextLabel") or element:IsA("TextButton") or element:IsA("TextBox") then
				return { BackgroundTransparency = clear, TextTransparency = clear }
			elseif element:IsA("ImageLabel") or element:IsA("ImageButton") then
				return { BackgroundTransparency = clear, ImageTransparency = clear }
			end
			return { BackgroundTransparency = clear }
		end
		local opening, closing = gone(m.open.from), gone(m.close.from)
		local names = table.clone(opening)
		for name in closing do
			names[name] = true
		end
		local function owner(name)
			return if name == "Scale" then scale else element
		end

		local rest = nil
		local tweens = {}
		local self = {}
		local function halt()
			for _, tween in tweens do
				tween:Cancel()
			end
			table.clear(tweens)
		end
		-- Remember how it is at rest, and put it at the start.
		function self.begin(open)
			halt()
			if rest then
				return
			end
			rest = {}
			for name in names do
				rest[name] = { value = owner(name):GetStyled(name), own = owner(name):IsPropertyModified(name) }
			end
			for name, r in rest do
				owner(name)[name] = if open and opening[name] then opening[name](r.value) else r.value
			end
		end
		function self.go(open)
			local way = if open then m.open else m.close
			local info = TweenInfo.new(way.time, Enum.EasingStyle[way.style], Enum.EasingDirection[way.direction], 0, false, way.delay)
			for name, r in rest do
				local goal = if not open and closing[name] then closing[name](r.value) else r.value
				local tween = TweenService:Create(owner(name), info, { [name] = goal })
				table.insert(tweens, tween)
				tween:Play()
			end
		end
		-- Back to how it was, so that styles and other screen sizes still have a say in it.
		function self.finish()
			halt()
			for name, r in rest or {} do
				if r.own then
					owner(name)[name] = r.value
				else
					owner(name):ResetPropertyToDefault(name)
				end
			end
			rest = nil
		end
		return self
	end

	-- Windows that some screens hide or show by themselves: what they are now without anyone opening them.
	local natural = with.natural
	local function varying(w, info)
		local function now()
			local size = gui.AbsoluteSize
			for _, q in info.on do
				local fits = (not q.min or (size.X >= q.min[1] and size.Y >= q.min[2])) and (not q.max or (size.X < q.max[1] and size.Y < q.max[2]))
				if fits and (not q.input or UserInputService.PreferredInput.Name == q.input) then
					return q.shows
				end
			end
			return info.shows
		end
		keep(natural, w, now)
		-- Visible = true is the default, so a style that says false wins over it. A rule with this tag does not lose.
		local link = gui:FindFirstChildOfClass("StyleLink")
		local sheet = link and link.StyleSheet
		if sheet and not sheet:FindFirstChild("IsOpen") then
			local rule = Instance.new("StyleRule")
			rule.Name = "IsOpen"
			rule.Selector = ".IsOpen"
			rule.Priority = 1000000
			rule:SetProperties({ Visible = true })
			rule.Parent = sheet
		end
	end
	local function show(w, on)
		if not natural[w] then
			w[key(w)] = on
		elseif on then
			w:AddTag("IsOpen")
			w:ResetPropertyToDefault(key(w))
		else
			-- The tag stays: Studio keeps drawing it when both change in one step. An own false wins over the rule.
			w[key(w)] = false
		end
	end

	local function window(info)
		local w = find(gui, info.at)
		if not w then
			return
		end
		measure(w)
		local parts, opens, closes = {}, 0, 0
		for _, m in info.motion or {} do
			local part = mover(m)
			if part then
				table.insert(parts, part)
				opens = math.max(opens, duration(m.open))
				closes = math.max(closes, duration(m.close))
			end
		end
		if info.varies then
			varying(w, info.varies)
			w:SetAttribute("Open", natural[w]())
		elseif w:GetAttribute("Open") == nil then
			w:SetAttribute("Open", shows(w))
		else
			show(w, w:GetAttribute("Open"))
		end
		local open, turn, busy = isOpen(w), 0, false
		on(w:GetAttributeChangedSignal("Open"), function()
			local now = w:GetAttribute("Open") == true
			if now == open then
				return
			end
			open = now
			turn += 1
			local mine = turn
			-- A script may have hidden it already.
			if #parts == 0 or (not open and not w[key(w)]) then
				for _, part in parts do
					part.finish()
				end
				busy = false
				show(w, open)
				return
			end
			busy = true
			for _, part in parts do
				part.begin(open)
			end
			show(w, true)
			for _, part in parts do
				part.go(open)
			end
			task.delay(if open then opens else closes, function()
				if turn ~= mine then
					return
				end
				if not open then
					show(w, false)
				end
				for _, part in parts do
					part.finish()
				end
				busy = false
			end)
		end)
		if info.varies then
			-- Another size or input: what a player opened or closed there no longer counts.
			local was = natural[w]()
			local function check()
				local now = natural[w]()
				if now == was then
					return
				end
				was, open, busy = now, now, false
				turn += 1
				for _, part in parts do
					part.finish()
				end
				w:RemoveTag("IsOpen")
				w:ResetPropertyToDefault(key(w))
				w:SetAttribute("Open", now)
			end
			on(gui:GetPropertyChangedSignal("AbsoluteSize"), check)
			on(UserInputService:GetPropertyChangedSignal("PreferredInput"), check)
			return
		end
		-- For scripts that set Visible or Enabled themselves.
		on(w:GetPropertyChangedSignal(key(w)), function()
			if not busy and shows(w) ~= open then
				w:SetAttribute("Open", shows(w))
			end
		end)
	end

	-- On a gamepad, a popup keeps the selection while it is open. What is behind it could be selected otherwise.
	local function popup(info)
		local w = find(gui, info.at)
		if not w then
			return
		end
		local from, inside = nil, false
		local function hold(on)
			w.SelectionGroup = on
			for _, way in { "Up", "Down", "Left", "Right" } do
				w["SelectionBehavior" .. way] = if on then Enum.SelectionBehavior.Stop else Enum.SelectionBehavior.Escape
			end
		end
		local function holds()
			local at = GuiService.SelectedObject
			return at ~= nil and (at == w or at:IsDescendantOf(w))
		end
		-- Its open tab, or the first button that does not close it.
		local function enter()
			for _, d in w:GetDescendants() do
				if tabButtons[d] and d:HasTag("${SELECTED}") and d.Selectable and visible(d) then
					GuiService.SelectedObject = d
					return
				end
			end
			local off = {}
			for _, at in info.last or {} do
				local b = find(gui, at)
				if b and b.Selectable then
					b.Selectable = false
					table.insert(off, b)
				end
			end
			GuiService:Select(w)
			for _, b in off do
				b.Selectable = true
			end
			if not holds() then
				GuiService:Select(w)
			end
		end
		local function changed()
			-- A menu that shows because there is room for it is not a popup.
			local open = isOpen(w) and not (natural[w] and natural[w]())
			if open == w:HasTag(OPEN_POPUP) then
				return
			end
			if open then
				w:SetAttribute("OpenedAt", os.clock())
				w:AddTag(OPEN_POPUP)
				hold(true)
				local at = GuiService.SelectedObject
				if holds() or not (at or UserInputService.PreferredInput == Enum.PreferredInput.Gamepad) then
					return
				end
				from, inside = at, true
				-- Where things are is known a frame later.
				RunService.Heartbeat:Wait()
				if inside and isOpen(w) then
					enter()
				end
			else
				w:RemoveTag(OPEN_POPUP)
				hold(false)
				if inside then
					if holds() or GuiService.SelectedObject == nil then
						GuiService.SelectedObject = if from and visible(from) then from else nil
					end
					from, inside = nil, false
				end
			end
		end
		on(w:GetAttributeChangedSignal("Open"), changed)
		if natural[w] then
			-- After the window itself has settled for the new size or input.
			local function settled()
				task.defer(changed)
			end
			on(gui:GetPropertyChangedSignal("AbsoluteSize"), settled)
			on(UserInputService:GetPropertyChangedSignal("PreferredInput"), settled)
		end
		if info.closes then
			local context, action = binding(w, "Back", "ButtonB")
			local function check()
				context.Enabled = front() == w
			end
			on(CollectionService:GetInstanceAddedSignal(OPEN_POPUP), check)
			on(CollectionService:GetInstanceRemovedSignal(OPEN_POPUP), check)
			on(action.Pressed, function()
				setOpen(w, false)
			end)
		end
	end

	-- What opened from a button closes when something in it is used, or on a tap somewhere else, while that button shows.
	local function menu(b, w)
		local function close()
			if isOpen(w) and visible(b) then
				setOpen(w, false)
			end
		end
		join(menus, { window = w, close = close })
		local function watch(d)
			if d:IsA("GuiButton") then
				d.Activated:Connect(function()
					if not stays[d] then
						close()
					end
				end)
			end
		end
		for _, d in w:GetDescendants() do
			watch(d)
		end
		on(w.DescendantAdded, watch)
		on(UserInputService.InputBegan, function(input)
			if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
				local x, y = input.Position.X, input.Position.Y
				if isOpen(w) and not within(w, x, y) and not within(b, x, y) then
					close()
				end
			end
		end)
	end

	-- A button of the gamepad that uses a button of the UI while that shows and no popup is in front of it.
	local function shortcut(info)
		local b = find(gui, info.at)
		if not b then
			return
		end
		local context, action = binding(b, "Shortcut", info.key)
		local toggles = info.toggles and target({ to = info.toggles.to, screen = info.toggles.screen })
		local function look()
			local top = front()
			context.Enabled = b.Interactable and visible(b) and (top == nil or top == toggles or b == top or b:IsDescendantOf(top))
		end
		-- Styles follow a frame or two later. GetStyledPropertyChangedSignal would tell, but it can crash (Dec 2026).
		local waiting = false
		local function check()
			look()
			if waiting then
				return
			end
			waiting = true
			RunService.Heartbeat:Wait()
			RunService.Heartbeat:Wait()
			waiting = false
			look()
		end
		local w = b
		while w and (w:IsA("GuiObject") or w:IsA("LayerCollector")) do
			on(w:GetPropertyChangedSignal(key(w)), check)
			on(w:GetAttributeChangedSignal("Open"), check)
			w = w.Parent
		end
		on(b:GetPropertyChangedSignal("Interactable"), check)
		on(gui:GetPropertyChangedSignal("AbsoluteSize"), check)
		on(UserInputService:GetPropertyChangedSignal("PreferredInput"), check)
		on(CollectionService:GetInstanceAddedSignal(OPEN_POPUP), check)
		on(CollectionService:GetInstanceRemovedSignal(OPEN_POPUP), check)
		task.spawn(check)
		on(action.Pressed, function()
			for _, go in bursts[b] or {} do
				task.spawn(go)
			end
			if uses[b] then
				uses[b]()
			end
			leave(b)
		end)
	end

	-- Pictures of the gamepad's buttons, as they are on the one that is used: a cross on PlayStation, an A on Xbox.
	local function hint(info)
		local picture = find(gui, info.at)
		if not picture then
			return
		end
		local function draw()
			local image = UserInputService:GetImageForKeyCode(Enum.KeyCode[info.key])
			if image ~= "" and picture.Image ~= image then
				picture.Image = image
			end
		end
		on(UserInputService.GamepadConnected, draw)
		on(UserInputService:GetPropertyChangedSignal("PreferredInput"), draw)
		draw()
	end

	-- An emitter that goes off when a button is used, or when the window that it is in opens.
	local function burst(info)
		local emitter = find(gui, info.at)
		if not emitter then
			return
		end
		local last = 0
		local function go()
			-- On for a moment, as Emit() puts nothing out in Studio 0.751. More than 400 a second is not possible.
			last += 1
			local mine, time = last, math.max(0.05, info.count / 400)
			if info.delay then
				task.wait(info.delay)
			end
			emitter.Rate = info.count / time
			emitter.Enabled = true
			task.wait(time)
			if last == mine then
				emitter.Enabled = false
			end
		end
		if info.press then
			local b = target(info.press)
			if b then
				bursts[b] = bursts[b] or {}
				join(bursts[b], go)
				on(b.Activated, go)
			end
			return
		end
		local w = find(gui, info.open)
		if not w then
			return
		end
		local was = isOpen(w)
		onOpen(w, function()
			local open = isOpen(w)
			if open and not was then
				-- It shows, and has its place, from the next frame on.
				task.delay(0, go)
			end
			was = open
		end)
	end

	local function button(info)
		local b = find(gui, info.at)
		if not b then
			return
		end
		use(b, function()
			local w = target(info)
			if w then
				setOpen(w, info.does == "Open" or (info.does == "OpenClose" and not isOpen(w)))
			end
		end)
		if info.does == "OpenClose" then
			local w = target(info)
			if w then
				local function show()
					select(b, isOpen(w))
				end
				onOpen(w, show)
				show()
				if info.auto then
					menu(b, w)
				end
			end
		end
	end

	local function tabs(row)
		local all, mine = row.all or {}, {}
		for _, info in ipairs(row) do
			local b, page = find(gui, info.at), target(info)
			if b and page then
				local tab = { button = b, page = page }
				keep(tabButtons, b, true)
				table.insert(mine, tab)
				join(all, tab)
			end
		end
		local function show()
			local found = false
			for _, tab in all do
				local on = not found and isOpen(tab.page)
				found = found or on
				select(tab.button, on)
			end
		end
		for _, tab in mine do
			keep(stays, tab.button, true)
			use(tab.button, function()
				setOpen(tab.page, true)
			end)
			onOpen(tab.page, function()
				if isOpen(tab.page) then
					for _, other in all do
						if other.page ~= tab.page and isOpen(other.page) then
							setOpen(other.page, false)
						end
					end
				end
				show()
			end)
		end
		show()
	end

	local function switch(info)
		local b = find(gui, info.at)
		if not b then
			return
		end
		if b:GetAttribute("Value") == nil then
			b:SetAttribute("Value", info.value)
		end
		local function show()
			select(b, b:GetAttribute("Value") == true)
		end
		on(b:GetAttributeChangedSignal("Value"), show)
		show()
		keep(stays, b, true)
		use(b, function()
			local value = b:GetAttribute("Value") ~= true
			if not (with.asks[b] and with.asks[b](value)) then
				b:SetAttribute("Value", value)
			end
		end)
	end

	local function slider(info)
		local track = find(gui, info.at)
		if not track then
			return
		end
		local fill, handle, label = info.fill and find(gui, info.fill), info.handle and find(gui, info.handle), info.label and find(gui, info.label)
		local function snap(v)
			v = math.clamp(v, info.min, info.max)
			if info.step > 0 then
				v = math.min(info.max, info.min + math.round((v - info.min) / info.step) * info.step)
			end
			return math.round(v * 10000) / 10000
		end
		if type(track:GetAttribute("Value")) ~= "number" then
			track:SetAttribute("Value", info.value)
		end
		local function show()
			local v = track:GetAttribute("Value")
			if type(v) ~= "number" then
				return
			end
			if snap(v) ~= v then
				track:SetAttribute("Value", snap(v))
				return
			end
			local f = (v - info.min) / (info.max - info.min)
			if fill then
				local size = fill:GetStyled("Size")
				fill.Size = UDim2.new(f, 0, size.Y.Scale, size.Y.Offset)
			end
			if handle then
				local at = handle:GetStyled("Position")
				handle.Position = UDim2.new(f, 0, at.Y.Scale, at.Y.Offset)
			end
			if label then
				label.Text = tostring(v) .. (info.suffix or "")
			end
		end
		on(track:GetAttributeChangedSignal("Value"), show)
		show()

		local held = nil
		local function follow(input)
			local f = (input.Position.X - track.AbsolutePosition.X) / math.max(1, track.AbsoluteSize.X)
			track:SetAttribute("Value", snap(info.min + f * (info.max - info.min)))
		end
		local function grab(input)
			if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
				held = input
				follow(input)
			end
		end
		-- Active, so that a drag does not also scroll the list or turn the camera behind it.
		for _, part in { track, handle } do
			part.Active = true
			on(part.InputBegan, grab)
		end
		on(UserInputService.InputChanged, function(input)
			if held and (input == held or (held.UserInputType == Enum.UserInputType.MouseButton1 and input.UserInputType == Enum.UserInputType.MouseMovement)) then
				follow(input)
			end
		end)
		on(UserInputService.InputEnded, function(input)
			if held and (input == held or input.UserInputType == held.UserInputType and input.UserInputType ~= Enum.UserInputType.Touch) then
				held = nil
			end
		end)
	end

	for _, info in parts.windows or {} do
		window(info)
		if info.popup then
			popup(info)
		end
	end
	for _, info in parts.buttons or {} do
		task.spawn(button, info)
	end
	for _, row in parts.tabs or {} do
		task.spawn(tabs, row)
	end
	for _, info in parts.switches or {} do
		switch(info)
	end
	for _, info in parts.sliders or {} do
		slider(info)
	end
	for _, info in parts.shortcuts or {} do
		task.spawn(shortcut, info)
	end
	for _, info in parts.hints or {} do
		hint(info)
	end
	for _, info in parts.bursts or {} do
		task.spawn(burst, info)
	end
	-- Their pictures are loaded now: a burst is over in a second, and without its picture nothing of it shows.
	local loading = {}
	for _, info in parts.bursts or {} do
		local emitter = find(gui, info.at)
		local uri = emitter and emitter.TextureContent.Uri
		if uri and not loading[uri] then
			loading[uri] = true
			task.spawn(pcall, ContentProvider.PreloadAsync, ContentProvider, { uri })
		end
	end
	return function()
		ended = true
		for _, f in ends do
			f()
		end
		table.clear(ends)
	end
end
`
/** In a script of its own, all of a screen starts at once. */
const RUN = `
local function run(gui)
	return start(gui, { ${LISTS.map(k => `${k} = ${k.toUpperCase()}`).join(', ')} }, shared())
end
`
