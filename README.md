# Roblox UI Web (working name)

An editor for Roblox UI that runs on your own computer: design in the browser, with your own AI agent if you like, and
send it to Roblox. The document is a tree of real Roblox instances with real property names, so nothing is converted on the way out.

The editor works. Agent tools, image generation, syncing to Roblox from the editor, and components come next.

## Use it

```bash
npm install
npm start
```

Open http://localhost:47620. Files are saved as you work, in `~/Documents/Roblox UI Web`, as a tree of Roblox instances with Roblox's own property names. Fonts and built-in images come from Roblox Studio, so Studio has to be installed (on a Mac, in Applications). Asset ids you type in are looked up on roblox.com for their picture.

- **Canvas:** draw, drag, resize, rotate, snap, edit text in place. Click picks the outermost element, double-click goes one level in, ⌘-click the deepest.
- **Units:** the Offset/Scale button by the tools sets what dragging changes. In the panel, Scale and Offset convert what is there.
- **Devices:** nine screens, with their safe areas and Roblox's top bar.
- **Export:** .rbxmx, .rbxlx, Luau, or a PNG of the preview.

The panel uses Roblox's names for things (UIStroke, ClipsDescendants, AutomaticSize). Keep it that way: the people using this know them.

Not covered: RichText, fonts Studio downloads when needed, and Roblox's top bar in portrait, whose size is assumed to be the landscape one.

- `src/core/model.ts`: classes and properties · `layout.ts`: where things land · `export.ts`: .rbxmx, .rbxlx, Luau
- `src/render/`: draws a screen on a canvas, with the fonts in the Studio installed on this computer
- `spike/scenes.ts`: the test screens

## Does the preview match Studio?

    npm test                      # layout against numbers recorded from Studio
    node spike/make-place.ts      # then open spike/out/fidelity.rbxlx in Studio
    node scripts/capture.ts       # rectangles, properties and pictures from Studio (--rebuild tests the Luau export)
    node scripts/fidelity.ts      # the same screens in Chrome, compared
    node scripts/pixels.ts        # pictures compared; needs ffmpeg

What the engine does that its docs do not say:
- Glyphs are set at TextSize + 0.5; the line height is TextSize. `LineHeight` adds nothing under the last line.
- SpaceBetween/Around/Evenly share the room as if Padding were 0.
- UIGradient mixes colors in linear light, and runs from the middle to the nearest edge in its direction, so corners can be flat.
- A label's UIGradient also colors its contextual UIStroke.

Measured for the editor, Dec 30 2026 (scripts in `spike/`):

- 189 of 189 rectangles, 40 of 40 text sizes and 1158 of 1158 properties match, over five screens opened from an exported .rbxlx. The fifth has scrolling frames, text boxes and elements left at their defaults.
- The default font, LegacyArial, is drawn 1.5 times its TextSize.
- In a running game scroll bars are partly see-through and content is cut off beside them, even with the inset at None. Studio's edit view shows no bars.
- With SafeAreaCompatibility at FullscreenExtension, the background of a full-size child reaches the edge of the screen, past the safe area. Its children don't.
- Roblox's top bar is 58 px high. Its buttons reach 164 px along.

## Does sync work without Studio?

Needs an Open Cloud API key; see the top of `scripts/sync-test.ts`.

Results, Dec 30 2026, with a key that has only assets read and write:
- **Image:** works, 2 s, asset ID usable at once. An image can't be updated, so changed art gets a new ID.
- **Package:** a .rbxmx we wrote ourselves uploads as a Model in 2 s, and loads in Studio whole (`spike/roundtrip.ts`). Uploading again
  to the same ID makes version 2, though the usage guide says only .fbx can be updated.
- **Place:** not run. Needs a key with Luau execution and an empty test place.
