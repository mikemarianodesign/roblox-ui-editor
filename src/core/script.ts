// The script that a ScreenGui with interactions is exported with: a list of what does what, and what makes it work. It does
// in Roblox what src/core/live.ts does in the editor.

import { type Links, type Path, expand, inside } from './components.ts'
import type { Doc } from './edits.ts'
import { luaString } from './export.ts'
import { popups } from './input.ts'
import { range, snapped, tabs, windows } from './live.ts'
import { going, isButton, type Motion, type Node } from './model.ts'

export const SCRIPT = 'Interactions'
/** The tag of a button that is selected, which :Selected goes by. */
export const SELECTED = 'IsSelected'

/** What starts it, where it is a script of its own. */
export const START = '\nrun(script.Parent)\n'

const lua = (v: unknown): string => typeof v === 'string' ? luaString(v) : Array.isArray(v) ? !v.length ? '{}' : `{ ${v.map(lua).join(', ')} }` : typeof v === 'object' && v ? `{ ${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${k} = ${lua(x)}`).join(', ')} }` : String(v)
const list = (name: string, rows: unknown[]) => `local ${name} = {${rows.length ? `\n${rows.map(r => `\t${lua(r)},`).join('\n')}\n` : ''}}`

/** The ways to everything in the file, for what goes to another screen. */
function ways(doc: Doc): Map<string, Path> {
  const out = new Map<string, Path>(Object.entries(doc.links?.out ?? {})), walk = (n: Node, path: Path) => { out.set(n.id!, path); const seen = new Map<string, number>(); for (const c of n.children ?? []) { const x = c.name ?? c.class, i = (seen.get(x) ?? 0) + 1; seen.set(x, i); walk(c, [...path, i > 1 ? [x, i] : x]) } }
  for (const s of doc.screens) walk(expand(doc, s), [s.name ?? s.class]); return out
}
/** What a screen needs to work, or null if nothing in it does anything. `path` is the way to an element from its ScreenGui. */
export function scriptOf(doc: Doc, root: Node, path: (id: string) => Path | undefined): string | null {
  const nodes = [root, ...inside(root)], acting = nodes.filter(n => n.interaction)
  const wanted = new Set([...acting.map(n => n.interaction!.target), ...doc.screens.filter(s => s.id !== root.id).flatMap(s => { const t = expand(doc, s); return [t, ...inside(t)].map(n => n.interaction?.target) }), ...(doc.links as Links | undefined)?.in ?? []].filter((id): id is string => id !== undefined))
  const mine = [...wanted].filter(id => nodes.some(n => n.id === id)); if (!acting.length && !mine.length) return null
  const moving = windows([root], mine), far = ways(doc), way = (m: Motion, open: boolean) => { const t = going(m, open); return { from: t.from, time: t.time, style: t.style ?? 'Quad', direction: t.direction ?? 'Out', delay: t.delay ?? 0 } }, motion = (n: Node) => ({ at: path(n.id!), open: way(n.motion!, true), close: way(n.motion!, false) })
  /** Where a button leads: in this screen, or by way of another one. */
  const to = (id: string) => { const p = path(id); if (p) return { to: p }; const f = far.get(id); return f && { screen: f[0], to: f.slice(1) } }
  const pops = popups([root, ...doc.screens.filter(s => s.id !== root.id).map(s => expand(doc, s))]), closes = new Set(doc.screens.flatMap(s => [...inside(expand(doc, s))]).filter(n => n.interaction?.does === 'Close' || n.interaction?.does === 'OpenClose').map(n => n.interaction!.target))
  const rows = tabs([root]).map(r => r.flatMap(t => { const x = to(t.interaction!.target!); return x ? [{ at: path(t.id!), ...x }] : [] })).filter(r => r.length)
  const buttons = acting.filter(n => isButton(n) && ['Open', 'Close', 'OpenClose'].includes(n.interaction!.does)).flatMap(n => { const x = to(n.interaction!.target!); return x ? [{ at: path(n.id!), does: n.interaction!.does, ...x }] : [] })
  const switches = acting.filter(n => n.interaction!.does === 'Switch').map(n => ({ at: path(n.id!), value: n.interaction!.value === true }))
  const sliders = acting.filter(n => n.interaction!.does === 'Slider').map(n => { const a = n.interaction!, r = range(a), p = (id?: string) => id === undefined ? undefined : path(id); return { at: path(n.id!), value: snapped(a, r.value), min: r.min, max: r.max, step: r.step, suffix: a.suffix || undefined, fill: p(a.fill), handle: p(a.handle), label: p(a.label) } })
  return `${HEAD}
${list('WINDOWS', mine.map(id => ({ at: path(id), popup: pops.has(id) || undefined, closes: pops.has(id) && closes.has(id) || undefined, motion: (moving.get(id) ?? []).length ? moving.get(id)!.map(motion) : undefined })))}
${list('BUTTONS', buttons)}
${list('TABS', rows)}
${list('SWITCHES', switches)}
${list('SLIDERS', sliders)}
${BODY}`
}

const HEAD = `--!nocheck
-- Made by Roblox UI Web. The next export or sync replaces this script, so keep your own code in another one.
--
-- From your own LocalScripts, with attributes:
--   window:SetAttribute("Open", true)     opens a window or a tab's page, with its animation; false closes it
--   control:SetAttribute("Value", 50)     sets a slider, or a switch with true and false
--   window:GetAttributeChangedSignal("Open"):Connect(function() ... end)     and the same for "Value"
-- Buttons that are selected have the tag "${SELECTED}".
-- With a gamepad, the selection goes into a popup when it opens and back when it closes, and B closes it.

-- Each path is by name, from the ScreenGui; { "Card", 2 } is the second one called Card.`

const BODY = `
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")

local function run(gui)
	local function find(root, path)
		for _, step in path do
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
	local function isOpen(w)
		local open = w:GetAttribute("Open")
		return if open == nil then shows(w) else open
	end
	-- A window with no script of ours in its ScreenGui still opens, only without its animation.
	local function setOpen(w, open)
		if w:GetAttribute("Open") == nil then
			w[key(w)] = open
		else
			w:SetAttribute("Open", open)
		end
	end
	local function onOpen(w, f)
		w:GetAttributeChangedSignal("Open"):Connect(f)
		w:GetPropertyChangedSignal(key(w)):Connect(f)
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
		if m.open.from == "Scale" or m.close.from == "Scale" then
			scale = element:FindFirstChildOfClass("UIScale")
			if not scale then
				scale = Instance.new("UIScale")
				scale.Name = "OpenScale"
				scale.Parent = element
			end
		end
		-- The properties that this way of moving is about, each with its value away from rest.
		local function gone(from)
			if from == "Scale" then
				return { Scale = function(v)
					return v * 0.8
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

	local function window(info)
		local w = find(gui, info.at)
		if not w then
			return
		end
		local parts, opens, closes = {}, 0, 0
		for _, m in info.motion or {} do
			local part = mover(m)
			if part then
				table.insert(parts, part)
				opens = math.max(opens, duration(m.open))
				closes = math.max(closes, duration(m.close))
			end
		end
		if w:GetAttribute("Open") == nil then
			w:SetAttribute("Open", shows(w))
		else
			w[key(w)] = w:GetAttribute("Open")
		end
		local open, turn, busy = isOpen(w), 0, false
		w:GetAttributeChangedSignal("Open"):Connect(function()
			local now = w:GetAttribute("Open") == true
			if now == open then
				return
			end
			open = now
			turn += 1
			local mine = turn
			-- A script may have hidden it already.
			if #parts == 0 or (not open and not shows(w)) then
				for _, part in parts do
					part.finish()
				end
				busy = false
				w[key(w)] = open
				return
			end
			busy = true
			for _, part in parts do
				part.begin(open)
			end
			w[key(w)] = true
			for _, part in parts do
				part.go(open)
			end
			task.delay(if open then opens else closes, function()
				if turn ~= mine then
					return
				end
				if not open then
					w[key(w)] = false
				end
				for _, part in parts do
					part.finish()
				end
				busy = false
			end)
		end)
		-- For scripts that set Visible or Enabled themselves.
		w:GetPropertyChangedSignal(key(w)):Connect(function()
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
		w.SelectionGroup = true
		for _, way in { "Up", "Down", "Left", "Right" } do
			w["SelectionBehavior" .. way] = Enum.SelectionBehavior.Stop
		end
		local function holds()
			local at = GuiService.SelectedObject
			return at ~= nil and (at == w or at:IsDescendantOf(w))
		end
		w:GetAttributeChangedSignal("Open"):Connect(function()
			if isOpen(w) then
				local at = GuiService.SelectedObject
				if inside or holds() or not (at or UserInputService.PreferredInput == Enum.PreferredInput.Gamepad) then
					return
				end
				from, inside = at, true
				-- Where things are is known a frame later.
				RunService.Heartbeat:Wait()
				if inside and isOpen(w) then
					GuiService:Select(w)
				end
			elseif inside then
				if holds() or GuiService.SelectedObject == nil then
					GuiService.SelectedObject = from
				end
				from, inside = nil, false
			end
		end)
		if info.closes then
			UserInputService.InputBegan:Connect(function(input)
				if input.KeyCode == Enum.KeyCode.ButtonB and isOpen(w) and holds() then
					setOpen(w, false)
				end
			end)
		end
	end

	local function button(info)
		local b = find(gui, info.at)
		if not b then
			return
		end
		b.Activated:Connect(function()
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
			end
		end
	end

	local function tabs(row)
		local all = {}
		for _, info in row do
			local b, page = find(gui, info.at), target(info)
			if b and page then
				table.insert(all, { button = b, page = page })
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
		for _, tab in all do
			tab.button.Activated:Connect(function()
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
		b:GetAttributeChangedSignal("Value"):Connect(show)
		show()
		b.Activated:Connect(function()
			b:SetAttribute("Value", b:GetAttribute("Value") ~= true)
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
		track:GetAttributeChangedSignal("Value"):Connect(show)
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
			part.InputBegan:Connect(grab)
		end
		UserInputService.InputChanged:Connect(function(input)
			if held and (input == held or (held.UserInputType == Enum.UserInputType.MouseButton1 and input.UserInputType == Enum.UserInputType.MouseMovement)) then
				follow(input)
			end
		end)
		UserInputService.InputEnded:Connect(function(input)
			if held and (input == held or input.UserInputType == held.UserInputType and input.UserInputType ~= Enum.UserInputType.Touch) then
				held = nil
			end
		end)
	end

	for _, info in WINDOWS do
		window(info)
		if info.popup then
			popup(info)
		end
	end
	for _, info in BUTTONS do
		task.spawn(button, info)
	end
	for _, row in TABS do
		task.spawn(tabs, row)
	end
	for _, info in SWITCHES do
		switch(info)
	end
	for _, info in SLIDERS do
		slider(info)
	end
end
`
