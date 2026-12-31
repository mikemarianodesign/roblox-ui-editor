# How it works, and what was measured

For people who change the code. What Roblox's docs do not say was measured in Studio, in December 2026, and may change.

## Where things are

- `src/core/model.ts`: classes and properties · `layout.ts`: where things land · `export.ts`: .rbxmx, .rbxlx, Luau
- `src/core/components.ts`: instances and overrides · `resolve.ts`: the file as it comes out on one screen in one state · `sheet.ts`: the same as a StyleSheet
- `src/core/agent.ts`: what an agent says, made into edits · `review.ts`: the list of problems
- `src/server/`: files, images, Roblox, syncing (`sync.ts`, with its script in `src/core/sync.ts`), projects (`projects.ts`, and `desk.ts`: which project each agent works in), and the agent tools (`tools.ts`, `instructions.ts`)
- `src/render/`: draws a screen on a canvas, with the fonts in the Studio installed on this computer
- `spike/scenes.ts`: the test screens
- `examples`: the designs on the welcome screen, with their images (`scripts/showcase.ts` and `scripts/examples.ts` made them) · `src/core/starters.ts`: the plain ones, without images · `src/server/find.ts`: where Studio is

The panel uses Roblox's names for things (UIStroke, ClipsDescendants, AutomaticSize). Keep it that way: the people using this know them.

## Transitions

A button, or what is in one, has a transition for each state: time, delay and easing, and any single property can have its own. They come out as `StyleRule:SetPropertyTransitions`. Measured in Studio, Dec 30 2026: the state it goes **to** decides (so `:Hover` has the way in and the default the way back), a state without a transition uses the default's, a property's own transition comes before the one for all even from a rule of lower priority, and a rule that sets no properties still counts for its transitions. A stroke or another modifier goes by its element's transition unless it has its own. Windows open and close by TweenService, in the `Interactions` script, and can go another way than they came.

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

Not covered: Roblox's top bar in portrait, whose size is assumed to be the landscape one.

## Does sync work without Studio?

Needs an Open Cloud API key; see the top of `scripts/sync-check.ts`.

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
