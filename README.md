# Roblox UI Editor

Design Roblox UI in your browser, by hand or with your AI agent. Try it on every screen size, then send it to Studio.

![The editor with a game HUD open on an iPhone](docs/editor.jpg)

- **Real Roblox instances.** Frames, UIListLayouts, UIStrokes, StyleSheets and style queries, with their real property names. Nothing is converted on the way out.
- **Looks like Studio.** It uses the fonts in your copy of Studio, and its layout is tested against rectangles measured there.
- **Phones, tablets, computers and consoles,** with safe areas, the top bar, the thumbstick and gamepad selection.
- **Play mode.** Windows, tabs, toggles, sliders and gamepad shortcuts work in the editor, and are exported with their script.
- **Your agent edits with you.** Claude Code, Codex and others change the file on your canvas and check their work on real screen sizes. Each change is one undo step.

## Start

You need [Roblox Studio](https://create.roblox.com/docs/studio/setup) and [Node](https://nodejs.org) 22.18 or newer, on a Mac or on Windows. Windows support is new and has not been tried on many computers: please report what does not work.

Download this repository, open a terminal in its folder, and run:

```bash
npm install
npm start
```

Your browser opens the editor, at http://localhost:47620. Leave the terminal open while you use it.

![The welcome screen: three examples, a blank file, or connect your agent](docs/welcome.jpg)

Start from an example and press **Play**: every button in it does something. A short list on the canvas shows what to try next.

## Connect your agent

Run one of these, then start a new session in your agent:

```bash
claude mcp add --transport http --scope user roblox-ui-editor http://localhost:47620/mcp
```

```bash
codex mcp add roblox-ui-editor --url http://localhost:47620/mcp
```

Then ask for something:

> In Roblox UI Editor, open "Game HUD" and add a Pets button that opens a window with six pet cards. Match the colors that are there, and check it on a phone and on a computer.

## Send it to Studio

Open your place in Studio, then press **Sync** > **Send to Studio**. The screens land in StarterGui. No plugin or API key is needed, and one undo in Studio takes it back. The first time, turn the connection on in Studio: Assistant, then **…** > **Manage MCP Servers** > **Enable Studio as MCP server**.

You can also export a `.rbxmx`, a `.rbxlx` or Luau.

![Play mode, with the settings window open](docs/play.jpg)

## Edit from your phone

The editor also works on a phone, through [Tailscale](https://tailscale.com), a private network between your own devices. Install it on your computer and your phone, sign in to the same account on both, then run this on the computer:

```bash
tailscale serve --bg --https=47620 47620
```

It prints an address with `.ts.net` in it. Open that on your phone. On a Mac, if the command is not found, use `/Applications/Tailscale.app/Contents/MacOS/Tailscale` in place of `tailscale`. Your computer has to be on, with the editor running. Only devices on your Tailscale network can open it, and anyone on that network can edit your files.

To turn it off, run `tailscale serve --https=47620 off`.

## Your files and keys

It runs on your computer. Files are saved as you work, in `Documents/Roblox UI Editor`. Fonts and pictures that Studio does not have on disk are fetched from Roblox by their asset id.

An Open Cloud API key is only needed to upload images or to save to a place without Studio. Paste it in Settings. It is kept in a file on your computer, and never sent to the page or to an agent.

## More

- [Guide](docs/guide.md): everything the editor does
- [How it works](docs/how-it-works.md): the code, and what was measured in Studio

## License

[MIT](LICENSE). The icons are [Material Symbols](src/web/icons/LICENSE), Apache 2.0.

Not an official Roblox product. Roblox and Roblox Studio are trademarks of Roblox Corporation.
