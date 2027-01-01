<h1 align="center">Roblox UI Editor</h1>

<p align="center"><b>An agent-ready design tool.<br>Design with real Roblox instances. Ship them as they are, or as React, Vide, Fusion or Facet.</b></p>

<p align="center">
  <a href="#start">Start</a> ·
  <a href="#the-editor">The editor</a> ·
  <a href="#effects">Effects</a> ·
  <a href="#your-agent">Your agent</a> ·
  <a href="#generate-images">Images</a> ·
  <a href="#test-every-screen">Screens</a> ·
  <a href="#play-mode">Play mode</a> ·
  <a href="#send-it-to-studio">Studio</a> ·
  <a href="#ship-it-as-code">Code</a> ·
  <a href="#edit-from-your-phone">Phone</a> ·
  <a href="docs/guide.md">Guide</a>
</p>

![A tour: three finished screens, then a button is drawn and styled by hand on the canvas, an agent builds a pet window piece by piece while the Elements list fills up, it is changed by hand, an effect is added, it is tested on a phone, a laptop and a console, sent to Studio, edited there and brought back](docs/tour.webp)

- **Design first.** A canvas, layers, components, styles, variants and a prototype mode. You draw the interface and see it on a phone, before there is any code.
- **Real Roblox instances.** Frames, UIListLayouts, UIStrokes, UIShadows, StyleSheets and style queries, with their real property names. What you draw is what goes to Studio.
- **Or code, for the framework you use.** One menu sends the same design as React, Vide, Fusion or Facet views.
- **Looks like Studio.** It uses the fonts in your copy of Studio, and its layout is tested against rectangles measured there.
- **You and your agent, on one canvas.** Claude Code, Codex and others edit the file you have open. Each change is one undo step.
- **Free and open source.** It runs on your computer, and your files stay there.

**One design, five ways to ship it**

![A Shop button is drawn and styled in the editor, then Send as is opened and the same button is shown five times: as an instance in Studio's Explorer, and in the code for React, Vide, Fusion and Facet. Then the screen is used in Play](docs/code.webp)

Roblox instances, React, Vide, Fusion or Facet: pick one when you press **Sync**. [What you get](#ship-it-as-code)

**Made with it, and yours to start from**

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/made-loadout.webp" alt="A sci-fi loadout: each item arrives in a burst of runes and light, and its stats change"><br>Loadout</td>
    <td align="center" width="33%"><img src="docs/made-quest.webp" alt="A fantasy quest complete window opens, three rewards burst in one after another, and coins fly when they are collected"><br>Quest complete</td>
    <td align="center" width="33%"><img src="docs/made-pets.webp" alt="A colorful pets window opens, a pet is picked, and light and hearts rise behind it when it is equipped"><br>Pets</td>
  </tr>
</table>

The windows, cards and buttons are [9-slice frames](#generate-images), and the bursts are [effects](#effects) from the editor. Nothing in them is a video.

**From the editor into a game**

![A loadout, a win screen and a HUD are built in the editor while the Elements list fills up, tapped through on an upright phone, exported and sent to Studio, then used in a sci-fi game on a computer and on upright phones, with bursts of light when an item is picked, a cell is found and the round is won](docs/game.webp)

The screens of Station, a sci-fi demo game. Its scripts fill the health and energy bars, show the prompts and open the win screen. **[Play it on Roblox](https://www.roblox.com/games/108119582657052/UI-Editor-Demo)**

## Start

You need [Roblox Studio](https://create.roblox.com/docs/studio/setup) and [Node](https://nodejs.org) 22.18 or newer, on a Mac or on Windows. Windows support is new and has not been tried on many computers: please [report](https://github.com/mikemarianodesign/roblox-ui-editor/issues) what does not work.

Download this repository, open a terminal in its folder, and run:

```bash
npm install
npm start
```

Your browser opens the editor, at http://localhost:47620. Leave the terminal open while you use it.

![The welcome screen: start from the Loadout, Quest complete or Pets example, from a blank file, or by connecting your agent](docs/start.jpg)

Start from one of the three examples, from a blank file, or by connecting your agent. In an example, press **Play**: the buttons, cards and tabs work. A short list on the canvas shows what to try next.

To send screens to an open place, [turn on one setting in Studio](#send-it-to-studio) first. Designing, Play and exporting files work without it.

## The editor

![The editor with the loadout open: elements on the left, the design on an iPhone in the middle, and the properties of the selected button on the right](docs/loadout-in-editor.jpg)

Studio is where you build a game. This is where you design its interface: draw a screen, try three versions of it, and see each one on a phone and a console. Layers are on the left, the canvas is in the middle, and properties are on the right, under the names Studio uses.

### Design tools, Roblox instances

It has what you expect of a design tool. What you make is a Roblox instance from the start, so there is no handoff and nothing to rebuild.

| You design with | In Roblox it is |
|---|---|
| Screens and frames | `ScreenGui`, `Frame` |
| Automatic layout | `UIListLayout`, `UIGridLayout`, `UIPadding` |
| Children that fill, frames that fit | `UIFlexItem`, `AutomaticSize` |
| Anchors, pixels and shares of the parent | `AnchorPoint`, `UDim2` |
| Gradients, strokes and shadows | `UIGradient`, `UIStroke`, `UIShadow` |
| Tokens | Attributes of a `StyleSheet` |
| Styles | `StyleRule` and tags |
| Components, with overrides | Copies of the instances |
| Hover and press states, with transitions | `:Hover` and `:Press` style rules |
| Layouts for each screen size | `StyleQuery` |
| A prototype you can use | A `LocalScript`, written for you |

There is no pen tool. Draw icons where you like and bring them in: drop an SVG on the canvas, or copy its code and paste it.

### Canvas

<img src="docs/tweak.webp" width="800" alt="A title is renamed on the canvas, two pets change places, and a 9-slice card is tinted">

- **Draw.** Pick a frame, text, button, image, text box or scrolling frame, and drag it out.
- **Move and resize.** Things snap to each other, with guides. Hold Shift to keep proportions, ⌥ (Alt on Windows) to resize from the middle, or ⌘ (Ctrl) to turn snapping off.
- **Select.** Click for the outermost element, double-click to go one level in, ⌘-click (Ctrl-click) for the deepest one, or drag around several.
- **Edit text in place.** Double-click it and type.
- **Drop images in.** PNG, JPEG or SVG lands where you drop it. Drop one on another image to swap it.
- **Pan and zoom.** Scroll to pan; pinch or ⌘-scroll (Ctrl-scroll) to zoom. Every open file has its own tab and keeps its zoom.

| Tool | Key |
|---|---|
| Select | `V` |
| Frame | `F` |
| Text | `T` |
| Button | `B` |
| Image | `I` |
| Text box | `N` |
| Scrolling frame | `S` |
| Play | `P` |

| Action | Mac | Windows |
|---|---|---|
| Undo, redo | `⌘Z` `⇧⌘Z` | `Ctrl+Z` `Ctrl+Y` |
| Copy, paste | `⌘C` `⌘V` | `Ctrl+C` `Ctrl+V` |
| Duplicate | `⌘D` | `Ctrl+D` |
| Put in a frame | `⌘G` | `Ctrl+G` |
| Make a component | `⌥⌘K` | `Ctrl+Alt+K` |
| Forward, back | `]` `[` | `]` `[` |
| To front, to back | `⌘]` `⌘[` | `Ctrl+]` `Ctrl+[` |
| Nudge, by 10 | arrows, `⇧` arrows | arrows, `Shift` arrows |
| Zoom to fit, 100% | `⌘0` `⌘1` | `Ctrl+0` `Ctrl+1` |
| Files | `⌘O` | `Ctrl+O` |

### Layout

- **Lists and grids.** Give any frame a layout, with its direction, alignment, gap and padding. Drag inside it to change the order.
- **Grow, shrink and wrap.** Children can fill what is left, and frames can fit what is in them.
- **Offset and Scale.** Pixels or a share of the parent. Choose which one dragging changes, and convert what is there without moving it.
- **Limits.** Minimum and maximum sizes, aspect ratios, and text that scales within bounds.

### Look

- **Color.** Solid, transparent, or a gradient with up to ten colors.
- **Corners, strokes and shadows.** A radius for each corner, more than one stroke, and shadows that glow.
- **Particles and effects.** Eight layered [effects](#effects), and eight simple particles such as confetti, sparkles and snow.
- **Fonts.** Studio's own, and 87 families of the Creator Store, each drawn in itself in the list.
- **Images.** Fit, crop, tile, tint or 9-slice them. An SVG becomes a sharp PNG, or [generate one](#generate-images) with ChatGPT.

### Effects

<img src="docs/effects.webp" width="800" alt="The gallery of effects plays, Legendary reveal is put behind a sword, played, and turned purple">

Legendary reveal, Level up, Jackpot, Arcane burst, Thunder strike, Frost nova, Confetti blast and Fire aura. Pick one from the gallery, where they all play, and it is set up on your element.

- **Many layers, one control.** An effect is up to nine emitters that go off in turn. Change its size and color as a whole, or open the layers and change any setting.
- **When you want it.** When a button is pressed, when a window opens, a moment after that, or all the time.
- **Roblox's own particles.** Every layer is a `ParticleEmitter2D`, exported with the script that sets it off. The textures come with the editor, and go to your Roblox account when you upload images.

[How effects and particles work](docs/guide.md#particles)

### Components, styles and tokens

![The Styles panel with the tokens Cyan and Orange, and the style queries Narrow and Big](docs/styles.jpg)

- **Components.** Change one once, and every instance follows. An instance can still have its own text, picture and colors.
- **Styles and tokens.** Name a color or a look, use it everywhere, and change it in one place.
- **States.** Give a button its Hover, Press and Selected looks, with the time and easing between them.
- **Variants for screens.** Small or upright screens, or players with a gamepad, can have a layout of their own.

In Studio these are Roblox's own StyleSheet, tags and StyleQueries.

### Projects

![The Files page: two projects with previews of their files, and the files outside any project](docs/projects.jpg)

Make a project for each game. It has its own files, its own images and its own Roblox place, and they all open at the same address. **Files**, the first tab, shows them all: drag a file onto a project to move it, and choose a cover for each project. Open files get a tab each, from any project. Two games can also be open in two browser tabs, with an agent at work in each. An agent only changes files of the project it works in.

## Your agent

<img src="docs/agent.webp" width="800" alt="An agent builds a pets window piece by piece on the canvas, on 9-slice frames, and sets off an effect behind the pet">

The agent builds on the canvas while you watch. It checks its own work on real screen sizes: text that does not fit, buttons that are too small to tap, things under a notch or under Roblox's buttons. You can step in at any time, and undo anything.

Start the editor, run one of these, then start a new session in your agent:

```bash
claude mcp add --transport http --scope user roblox-ui-editor http://localhost:47620/mcp
```

```bash
codex mcp add roblox-ui-editor --url http://localhost:47620/mcp
```

Do this once: it works for all your projects. Then ask for something, and name the game if you have more than one:

> In Roblox UI Editor, open "Pets" and add a Shop button that opens a window with six items to buy. Match the colors that are there, and check it on a phone and on a computer.

## Generate images

![Six images cut out with nothing behind them: a jetpack, a drone, a crown, a dragon, a treasure chest and a red panda](docs/generated.jpg)

Describe an icon, an item or a character, and ChatGPT makes it with your own account. Press **Images** > **Generate…**, or ask your agent. It takes a minute or two, and can come with a transparent background. The art in the three examples was made with ChatGPT too.

> Generate a gold coin icon in the same style as the crown, and put it beside the price.

It can make frames that stretch to any size too. Check **9-slice frame**, and the editor finds the corners and sets `SliceCenter` for you.

![Three generated frames, a wooden one, a white card and a neon one, each stretched into a wide panel, a tall panel and a button with its corners unchanged](docs/nine-slice.jpg)

To set it up, install [Codex](https://github.com/openai/codex) and sign in with ChatGPT:

```bash
npm install -g @openai/codex
```

```bash
codex login
```

Images count toward your ChatGPT plan's limit. You can use an OpenAI or Gemini API key instead: paste it in Settings, and OpenAI or Google bills each image to it. Your prompt, and any images whose style it should match, go to whichever one you use.

## Test every screen

<img src="docs/screens.webp" width="800" alt="The same pets window on a phone, on an upright phone, on a laptop, where Equip sets off an effect, and on a console with a gamepad">

- **Nine devices.** Phones, tablets, computers and a console, with their safe areas and Roblox's top bar.
- **Three inputs.** Touch, with Roblox's thumbstick and jump button; keyboard and mouse; and gamepad, with its selection.
- **Menus that fit.** A row of buttons can collapse into a menu button on small screens.

## Play mode

![A slot is set to open a page, then Play is pressed and the slots are used with a mouse and with a gamepad, each item arriving with an effect](docs/play.webp)

This is the prototype, and it is also what ships. Choose what a button does: open, close or switch a window, be a tab or a toggle. Sliders work too. Press **Play** and use it, without opening Studio.

Windows and cards can fade, scale, pop or slide in, one after another, and buttons can have a gamepad shortcut with its hint. It is all exported with its script, and your game's scripts talk to it through attributes. [How that works](docs/guide.md#interactions-in-the-game)

## Send it to Studio

<img src="docs/studio.webp" width="800" alt="The window is sent to Studio, its title gets a new color there, and the change is brought back into the editor">

The first time, turn the connection on in Studio: Assistant, then **…** > **Manage MCP Servers** > **Enable Studio as MCP server**.

Open your place in Studio, then press **Sync** > **Send**. The screens land in StarterGui. No plugin is needed, and one undo in Studio takes it back.

Your own images, and those of the examples, have to be on Roblox first. With an [API key](#your-files-and-keys) the editor uploads them after asking. Without one, you can send everything else and leave them empty. In an example, delete `ExampleBackground` before you send it: it only stands in for your game.

Changed something in Studio? **Sync** lists it, and brings in what you check: properties, names, moved, added and deleted elements, styles and tokens. It happens when you ask, not by itself. [What comes back, and what does not](docs/guide.md#what-comes-back-from-studio)

You can also save to a place without Studio, or export a `.rbxmx`, a `.rbxlx` or Luau. The [guide](docs/guide.md#sync) has the details.

## Ship it as code

Does your game build its interface in code? Draw it here anyway. Press **Sync**, and choose under **Send as**:

| Send as | You get | A button in it |
|---|---|---|
| Roblox instances | Ready-made screens in StarterGui | A `TextButton` |
| [React](https://github.com/jsdotlua/react-lua) | A component for each screen | `e("TextButton", {` |
| [Vide](https://github.com/centau/vide) | A function for each screen | `create "TextButton" {` |
| [Fusion](https://github.com/dphfox/Fusion) | A function for each screen | `create(scope, "TextButton") {` |
| [Facet](https://github.com/josha/Facet) | A function for each screen | `Host.TextButton {` |

- **Where you work.** The code goes into your open place, or into the folder of a Rojo project.
- **Nothing to install.** If the game does not have the framework yet, it is added, with a script that shows the screens when you press Play.
- **Your data goes in.** Mark what comes from code, such as a name, a price, a list or a press, and it becomes a typed prop.
- **Draw again, send again.** The views are written anew, and your own code stays in its own files.
- **Changes in the code come back.** An engineer can edit a view by hand: a size, a color, a new label. **Sync** lists each change, and *Bring in* puts the ones you want into the design. Logic stays out, and the editor names it. [What comes back](docs/guide.md#what-comes-back-from-the-code)

[How to use the views](docs/guide.md#react-vide-fusion-and-facet)

## Work as a team

Files are text, in a normal folder, so you can share them through a private Git repository. Pull while the editor is open and it shows what came in. [How to set it up](docs/guide.md#teams)

## Edit from your phone

![On a phone, a window is renamed, recolored and played](docs/phone.webp)

The editor also works on a phone, through [Tailscale](https://tailscale.com), a private network between your own devices. Install it on your computer and your phone, sign in to the same account on both, then run this on the computer:

```bash
tailscale serve --bg --https=47620 47620
```

It prints an address with `.ts.net` in it. Open that on your phone. On a Mac, if the command is not found, use `/Applications/Tailscale.app/Contents/MacOS/Tailscale` in place of `tailscale`. Your computer has to be on, with the editor running. Only devices on your Tailscale network can open it, and anyone on that network can edit your files.

To turn it off, run `tailscale serve --https=47620 off`.

## Your files and keys

It runs on your computer. Files are saved as you work, in `Documents/Roblox UI Editor`, with a folder for each project. Fonts and pictures that Studio does not have on disk are fetched from Roblox by their asset id.

An Open Cloud API key is only needed to upload images or to save to a place without Studio. Paste it in Settings. It is kept in a file on your computer, and never sent to the page or to an agent.

## More

- [Guide](docs/guide.md): everything the editor does
- [How it works](docs/how-it-works.md): the code, and what was measured in Studio

## License

[MIT](LICENSE). The icons are [Material Symbols](src/web/icons/LICENSE), Apache 2.0.

Not an official Roblox product. Roblox and Roblox Studio are trademarks of Roblox Corporation.
