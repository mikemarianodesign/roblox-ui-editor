# Roblox UI Web (working name)

An editor for Roblox UI that runs on your own computer: design in the browser, with your own AI agent if you like, and
send it to Roblox. The document is a tree of real Roblox instances with real property names, so nothing is converted on the way out.

The editor, components and styles, agent tools, image generation, image upload and syncing to Roblox work.

## Use it

```bash
npm install
npm start
```

Open http://localhost:47620. Files are saved as you work, in `~/Documents/Roblox UI Web`, as a tree of Roblox instances with Roblox's own property names. Fonts and built-in images come from Roblox Studio, so Studio has to be installed (on a Mac, in Applications). Asset ids you type in are looked up on roblox.com for their picture.

- **Canvas:** draw, drag, resize, rotate, snap, edit text in place. Click picks the outermost element, double-click goes one level in, ⌘-click the deepest.
- **Units:** the Offset/Scale button by the tools sets what dragging changes. In the panel, Scale and Offset convert what is there.
- **Devices:** nine screens, with their safe areas and Roblox's top bar.
- **Interactions:** a button can open, close or switch a window, be a tab or a toggle, and any element can be a slider; a window can fade, scale or slide in. **Play** (P) uses them on the canvas: on a phone or tablet it goes by touch (no `:Hover`, drag to scroll), on a computer by mouse. `:Selected` is how a button looks while its tab, toggle or window is on.
- **Play's canvas:** the canvas around the device changes color while Play is on. Set the color in Settings; it is kept in the browser.
- **Collapsing menus:** Collapse into menu button (Properties, on a group of buttons) puts it behind a menu button on narrow screens. It closes on a pick, on a tap elsewhere or on B, and starts over when the device turns.
- **Gamepad shortcuts:** a button can have one (Y, X, B, bumpers, triggers, sticks), with a hint that shows only while a gamepad is used. A popup takes the shortcuts while it is open, and B closes it. In Play with Gamepad: X, Y, Q (L1), E (R1), Z (L2), C (R2).
- **Input:** the list next to the device says what the player uses, as `UserInputService.PreferredInput` has it: Touch on phones and tablets, Gamepad on a console, Keyboard & mouse on computers, or another choice. Touch draws Roblox's thumbstick and jump button where a phone or tablet has them; in Play they take touches as they do in Roblox. With Gamepad, Play goes from button to button with a gamepad, or with the arrow keys, Return (A), Backspace (B) and `\` (View). A style query can go by PreferredInput, for key hints or bigger buttons.
- **Export:** .rbxmx, .rbxlx, Luau, or a PNG of the preview. Styles, tokens and variants come out as Roblox's own StyleSheet, tags and StyleQueries. A ScreenGui with interactions gets one LocalScript, `Interactions`, which the next export or sync replaces.
- **Components:** ⌥⌘K turns an element into one. Change it once and every instance follows; an instance can still override what is in it.
- **Styles and tokens:** a style is a set of properties for one class, with its own UICorner and the like. A token is a named value. The dot beside a property says it is set here (blue) or in a variant (orange); the button in the field links a token or resets it.
- **Variants:** the bar over the canvas picks a style query (such as `@Short`, for phones held sideways) and a button state. While one is on, changes to properties are for that variant only.
- **Images:** drop, import or generate them. They are kept in `Images`, next to your files, as `local://` references. Exporting uploads those Roblox does not have yet, after asking, and fills in the asset ids. Roblox images can't be changed, so new art gets a new id.

## Sync

**Sync**, at the top, sends the file to Studio or Roblox without exporting it.

- **Open Studio place:** *Send to Studio* puts the screens in StarterGui of a place that is open in Studio on this computer. It goes through the MCP program that comes with Studio, so there is no plugin and no key. The place is not saved, and one undo in Studio takes a send back. When the panel opens, and on *Check again*, it lists what was changed by hand in Studio since the last send, with a checkbox for each; *Bring in* takes those into the file as one undo step. Sending over changes that were not brought in asks first.
- **Place:** give a place ID, then *Save to place* (not live) or *Publish* (live, with everything else saved there). The screens go in StarterGui, or wherever you moved them since. Studio is not needed. It can't save while the place is open in Team Create.
- **Packages:** each screen becomes a package, and a new version of it when it changes. Insert it once in Studio; with AutoUpdate on, copies you have not changed update when the place is opened there.

A sync makes the screen anew, so properties changed in Studio go back to what the file says. What you add there stays: scripts, sounds, extra elements, attributes and tags, also when the element they are on was renamed or moved in the editor. It stops and asks before anything would be lost, before it replaces a screen that did not come from the file, and when Roblox has an older place than the last sync left. An object value that points at an element has to be set again.

The key needs the Assets API system with Read and Write, and for places luau-execution-sessions with Write for that experience. Where a file goes is kept in `Sync.json` next to your files, so a duplicate starts with no place and no packages.

## Agents

Start the editor, then add it to your agent and start a new session. The browser tab has to be open for screenshots and to approve uploads. Agents start with the `guide` tool, which holds what they need to know: apps cut a server's own instructions short, so those stay under 2,000 characters. They can copy elements and themes between files, and look at hidden popups and screens without changing the file.

```bash
claude mcp add --transport http --scope user roblox-ui-web http://localhost:47620/mcp
codex mcp add roblox-ui-web --url http://localhost:47620/mcp
```

The second one is for ChatGPT, through Codex. The ChatGPT website can't reach tools on your computer. Codex asks before each kind of edit unless you allow the tools.

Every `apply_edits` call is one undo step. Screenshots come with a list of what is wrong: text that doesn't fit or runs into something, things cut off, under a notch or under Roblox's buttons, and buttons too small to tap.

Settings (the gear) holds the rest:
- **Roblox:** an Open Cloud API key with the Assets API system, Read and Write. Keys turn off after 60 days without use. Agents ask in the browser before uploading or syncing unless you turn that off, and can't publish.
- **Image generation:** ChatGPT through Codex, or an OpenAI API key.

Keys are kept in `~/.config/roblox-ui-web/settings.json`, readable only by you, and never sent to the page or to an agent.

The panel uses Roblox's names for things (UIStroke, ClipsDescendants, AutomaticSize). Keep it that way: the people using this know them.

### Fonts

The font picker has Studio's own families and the ones of the Creator Store (87 more; 5 are Studio's too), each drawn in itself. Store fonts, and weights that Studio itself downloads, come from Roblox by their asset id, without a key, and are then kept on this computer (`~/Library/Caches/Roblox UI Web/Fonts` on a Mac). Those above 1.5 MB show their size and are only downloaded when picked. In a file, and in Studio, a store font is `rbxassetid://<id>`: nothing has to be uploaded. Offline, a weight that is on disk stands in for one that is not. `node scripts/store-fonts.ts` gets the list again, from an address that Roblox does not document. Every store font but the 9 biggest was measured against Studio: text is within 0.6% of its width.

Not covered: Roblox's top bar in portrait, whose size is assumed to be the landscape one.

- `src/core/model.ts`: classes and properties · `layout.ts`: where things land · `export.ts`: .rbxmx, .rbxlx, Luau
- `src/core/components.ts`: instances and overrides · `resolve.ts`: the file as it comes out on one screen in one state · `sheet.ts`: the same as a StyleSheet
- `src/core/agent.ts`: what an agent says, made into edits · `review.ts`: the list of problems
- `src/server/`: files, images, Roblox, syncing (`sync.ts`, with its script in `src/core/sync.ts`), and the agent tools (`tools.ts`, `instructions.ts`)
- `src/render/`: draws a screen on a canvas, with the fonts in the Studio installed on this computer
- `spike/scenes.ts`: the test screens

## Interactions in the game

The game's own scripts use attributes, and never have to change `Interactions`:

    shop:SetAttribute("Open", true)          -- a window or a tab's page, with its animation
    track:GetAttribute("Value")              -- a slider (number) or a toggle (true or false)
    track:GetAttributeChangedSignal("Value"):Connect(save)
    buy.Activated:Connect(purchase)          -- a click or tap
    buy.Shortcut.Action.Pressed:Connect(purchase) -- its gamepad shortcut, an InputAction

Setting `Visible` or `Enabled` works too, without the animation. `src/core/live.ts` plays them in the editor and `src/core/script.ts` writes the script: a change to one belongs in the other. Playtested in Studio, Dec 30 2026, with a mouse: opening from another ScreenGui, tabs, a toggle, dragging a slider, closing halfway and turning round. Not tried: touch on a real phone. A slider has no gamepad control yet.

## Transitions

A button, or what is in one, has a transition for each state: time, delay and easing, and any single property can have its own. They come out as `StyleRule:SetPropertyTransitions`. Measured in Studio, Dec 30 2026: the state it goes **to** decides (so `:Hover` has the way in and the default the way back), a state without a transition uses the default's, a property's own transition comes before the one for all even from a rule of lower priority, and a rule that sets no properties still counts for its transitions. A stroke or another modifier goes by its element's transition unless it has its own. Windows open and close by TweenService, in the `Interactions` script, and can go another way than they came.

## Changes made in Studio

What comes back: properties, text, images, names, parents, added and deleted elements, corner radii, style tags, tokens, the properties and transitions of styles and variants, and query sizes. A change to part of a component's instance becomes an override on that instance; a change to a rule every instance shares goes to the component. What was changed on both sides is marked, and only taken if you check it. What can't come back is listed with why: names, parents and deletions inside an instance, selectors, new or deleted style rules, and edits to the generated `Interactions` script.

What was sent is kept in `Sent`, next to your files (the last 40 of each file), and `src/core/studio.ts` compares it with what Studio has. Syncing to a place on Roblox keeps it too, so changes made in Studio after that can be brought in once the place is open. That sync does not look for them itself: it still replaces changed properties without asking.

Measured in Studio, Dec 30 2026: a script run over MCP is one undo step; its answer is cut at 100,000 characters, so longer ones come in parts; a property at its class default reads as not set, whatever a style gives it.

## Center AnchorPoint

An element that gets its first `:Hover` or `:Press` state, by itself or from a style, gets AnchorPoint 0.5, 0.5 and a Position that keeps it where it is (`src/core/anchor.ts`). Not if the same edit sets its AnchorPoint, or if its size depends on the screen or its content (AutomaticSize, UIAspectRatioConstraint, UISizeConstraint). Setting it to something else afterwards stays.

A button's own UIScale on `:Press` also shrinks where it can be tapped, and a tap near the edge is lost (measured in Studio, Dec 30 2026: `Activated` does not fire). So the agent guide puts the shrink, and the looks, on a `Face` inside a button of a fixed size.

## Does the preview match Studio?

    npm test                      # layout against numbers recorded from Studio, and an agent session and a sync with a stand-in for Roblox
    node spike/sync-studio.ts <open file>   # the sync script in a real Studio, on folders of its own
    node spike/live-studio.ts <open file>   # sends to a real Studio, changes things there, brings them in; use a place only for this
    node spike/make-place.ts      # then open spike/out/fidelity.rbxlx in Studio
    node scripts/capture.ts       # rectangles, properties and pictures from Studio (--rebuild tests the Luau export)
    node scripts/fidelity.ts      # the same screens in Chrome, compared
    node scripts/pixels.ts        # pictures compared; needs ffmpeg
    npm run api-check             # what Roblox's published API has that the editor lacks, or has changed

`api-check` lists only what is new since `scripts/api-known.json`; `node scripts/api-check.ts --accept` adds to it what you have looked at and leave out. For something to add: put it in `model.ts`, run `learn.ts` for its defaults, draw it, and give it a place in `spike/scenes.ts`.

What the engine does that its docs do not say:
- Glyphs are set at TextSize + 0.5; the line height is TextSize. `LineHeight` adds nothing under the last line.
- SpaceBetween/Around/Evenly share the room as if Padding were 0.
- UIGradient mixes colors in linear light, and runs from the middle to the nearest edge in its direction, so corners can be flat.
- A label's UIGradient also colors its contextual UIStroke. Text shows only its first contextual UIStroke, whatever its ZIndex.
- UIShadow: Spread is the total, so half goes to each side; it rounds with the corners and leaves square ones square. It follows the shape alone, not its UIStroke or border. In Text mode it moves by half of Offset, at every size and scale (a bug, perhaps: check it again), lies on the background, and ignores the text's stroke. A UIGradient in it spans the blur too.
- UICorner: CornerRadius overwrites all four corners when it is set, so the export writes four when any is set by itself.
- UIGradient: Radial has a radius of (width + height) / 4 and ignores Rotation; Conical starts at 3 o'clock, clockwise, and stops at one turn whatever its Scale.
- UIStroke: ScaledSize is a fraction of the shorter side, on text of its TextSize.
- RichText is strict XML: one mistake and the whole text shows, tags too. An unknown tag, or a known one in capitals, is dropped and its text stays. Runs share a baseline. `transparency` replaces TextTransparency, and marks ignore both. `<sc>` does nothing in a font without small capitals.

Measured for the editor, Dec 30 2026 (scripts in `spike/`):

- 329 of 330 rectangles, 99 of 102 text sizes and 2429 of 2429 properties match, over nine screens opened from an exported .rbxlx. What is off: a label with a Light weight that Studio downloads, and the width Studio gives for truncated rich text, which looks the same. The last four screens hold UIShadow, corners, strokes, gradients and RichText.
- A weight that a family lacks is 700 from 600 up and 400 below that, not the nearest one. If even that is lighter than 600, the engine makes a bold: letters grow by 1/24 of their size to the right and up, and the width stays.
- The line gap of a font counts in the height of its line. Browsers leave it out of their font measures.
- The default font, LegacyArial, is drawn 1.5 times its TextSize.
- In a running game scroll bars are partly see-through and content is cut off beside them, even with the inset at None. Studio's edit view shows no bars.
- With SafeAreaCompatibility at FullscreenExtension, the background of a full-size child reaches the edge of the screen, past the safe area. Its children don't. In a running game this is so for ScreenInsets DeviceSafeInsets only; with CoreUISafeInsets (the default) an overlay has to be larger than the screen, such as Size {1, 400}, {1, 400} from the middle.
- Roblox's top bar is 58 px high. Its buttons reach 164 px along.

Styles, measured the same day (`node scripts/styles-proof.ts <folder>`, and the editor's own export in a playtest):
- Every styled value matches what Studio gives for each set of queries, but for CanvasPosition with nothing to scroll and CanvasGroup, which always clips. Hover and press match with a real mouse.
- A property set to its engine default on an instance does not beat a style rule, so the export writes those as rules too.
- A StyleQuery's PreferredInput holds live: it changes in a playtest as soon as another input is used.
- A StyleQuery's MinSize and MaxSize hold only when both axes do. 100000 stands for no limit.
- With a phone emulated in Studio, the mouse causes no hover or press.

## Does sync work without Studio?

Needs an Open Cloud API key; see the top of `scripts/sync-test.ts`.

Results, Dec 30 2026, with a key that has only assets read and write:
- **Image:** works, 2 s, asset ID usable at once. An image can't be updated, so changed art gets a new ID.
- **Package:** a .rbxmx we wrote ourselves uploads as a Model in 2 s, and loads in Studio whole (`spike/roundtrip.ts`). Uploading again
  to the same ID makes version 2, though the usage guide says only .fbx can be updated.
- **Place:** tried on a real test place, Dec 30 2026: a first save, a script, attribute and tag added in Studio, then two more syncs that kept them, and a playtest. Publishing has not been tried. What was learned there:
  - Scripts run on the newest saved version, by number. An open Team Create session blocks the save; changes made in Studio are in the newest version a few seconds after it closes.
  - Roblox puts its own PlayerModule and RbxCharacterSounds in StarterPlayer when a task starts, and a save would keep them there. The sync script takes them out first (`TIDY`).
  - A place's own RbxCharacterSounds has Roblox's source by the time a script can look, so a save from outside Studio loses it, whoever makes it. The first sync to a place says so. Other player and character scripts are kept.
  - A save can go through and still end in "unknown exception". Sync then looks in the place for the version it sent.
  - About five scripts a minute.

## Where things go

The guide's `layout` topic tells agents where a HUD, the top bar, menus and windows go, with sizes. `get_screenshot` checks part of it: counters and bars under the thumbstick or jump button, what sticks out of a ScreenGui for the top bar, and small things that could go in an empty one. Tried on Dec 30 2026 with two fresh agents before and two after, asked for the same HUD: before, none used the top bar; after, both did, and one fixed an overflow the check found.

Measured in a playtest: a ScreenGui with ScreenInsets TopbarSafeInsets is `GuiService.TopbarInset`, 164 px from the left and 58 high, and a StyleQuery in it goes by its own size, not by the screen's.

## Touch and gamepad, as measured

In playtests in Studio, Dec 30 2026. `src/core/input.ts` has the numbers.

- The thumbstick and jump button are in a ScreenGui with DisplayOrder 0. The jump button takes the taps of what is under it there; a ScreenGui with a higher DisplayOrder goes over it. The controls are twice as big when the shorter side of the ScreenGui is over 500.
- A selected button has GuiState Hover, so `:Hover` styles show on a gamepad too.
- The next button is the nearest one straight ahead, or else the one least to the side. This rule gives Studio's answer in 376 of 384 moves over four random layouts; where many buttons lie over each other it is a guess (136 of 192).
- A button under another button cannot be selected. A Frame over it, even an Active one, does not stop that, so what is behind a popup can be selected unless the popup keeps the selection. The exported script sets SelectionGroup and SelectionBehavior on popups for that, moves the selection in and back, and closes on B.
- A ScrollingFrame is selected first, and then what is in it.
- Shortcuts are an InputContext, InputAction and InputBinding (Priority 2000, Sink), enabled while their button shows and nothing is in front of it. Never ContextActionService.
- `Visible = true` is the default and so loses to a style that says false. A menu that a style query hides is opened by a tag (`IsOpen`) with a rule of high priority.
- Removing a tag and setting `Visible = false` in the same step leaves the element drawn, though GetStyled says false. So closing sets only `Visible`, and the tag stays.
- `GetStyledPropertyChangedSignal`, connected on a button and its ancestors from a script, crashed Studio 0.751 every time. The script looks again after two Heartbeats instead.
- Studio's simulated gamepad buttons do not reach InputActions, so shortcuts were playtested with their KeyCode swapped for a keyboard key.
- Not tried with a real gamepad: Studio's tools can only press keys, which move the same selection. So B, and the script's own check for a gamepad, are untested.
