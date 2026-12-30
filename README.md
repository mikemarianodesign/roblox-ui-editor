# Roblox UI Web (working name)

An editor for Roblox UI that runs on your own computer: design in the browser, with your own AI agent if you like, and
send it to Roblox. The document is a tree of real Roblox instances with real property names, so nothing is converted on the way out.

So far this is the core and two tests of whether the idea holds. There is no editor yet.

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

## Does sync work without Studio?

Needs an Open Cloud API key; see the top of `scripts/sync-test.ts`.

Results, Dec 30 2026, with a key that has only assets read and write:
- **Image:** works, 2 s, asset ID usable at once. An image can't be updated, so changed art gets a new ID.
- **Package:** a .rbxmx we wrote ourselves uploads as a Model in 2 s, and loads in Studio whole (`spike/roundtrip.ts`). Uploading again
  to the same ID makes version 2, though the usage guide says only .fbx can be updated.
- **Place:** not run. Needs a key with Luau execution and an empty test place.
