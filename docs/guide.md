# Guide

Everything the editor does. To start it, see the [README](../README.md).

## Projects

A project is one game. **Files**, the first tab (⌘O, or Ctrl+O on Windows), has the projects first and the files outside any project after them.

- **Its own:** files, images, a Roblox place, and what was sent there. On disk it is a folder in your files folder.
- **Moving:** drag a file onto a project, or use **Move to project…** in its menu. The images it uses are copied along. Undo still works after it. A file that moves takes on the place of the project, and the editor says so if that is another place than its own. If the project has none yet, the file's place becomes the project's.
- **Copying:** paste, or ask an agent to copy, from one project to another; the images come along.
- **Tabs:** each open file has a tab, from any project, and keeps its own zoom. Drag to reorder; close with ×, the middle mouse button or **Close tab** in its menu; right-click for that menu. The files stay when their tabs close. A phone has a file menu instead.
- **Browser tabs:** every file has its own address, so two projects can also be open side by side in the browser. When an agent opens a file of another project, you stay where you are, with a **Go there** button.
- **Cover:** a project is shown by its latest files. **Choose cover…** in its menu picks one file or image instead, or adds one, such as the game's icon.
- **Trash:** files and projects go to `Trash` in your files folder. Drag them back in Finder or File Explorer to restore them.

## The editor

- **Canvas:** draw, drag, resize, rotate, snap, edit text in place. Click picks the outermost element, double-click goes one level in, ⌘-click (Ctrl-click on Windows) the deepest.
- **Units:** the Offset/Scale button by the tools sets what dragging changes. In the panel, Scale and Offset convert what is there.
- **Devices:** nine screens, with their safe areas and Roblox's top bar.
- **Interactions:** a button can open, close or switch a window, be a tab or a toggle, and any element can be a slider; a window, or something in it, can fade, scale, pop or slide in, each after its own delay. **Play** (P) uses them on the canvas: on a phone or tablet it goes by touch (no `:Hover`, drag to scroll), on a computer by mouse. `:Selected` is how a button looks while its tab, toggle or window is on.
- **Play's canvas:** the canvas around the device changes color while Play is on. Set the color in Settings; it is kept in the browser.
- **Collapsing menus:** Collapse into menu button (Properties, on a group of buttons) puts it behind a menu button on narrow screens. It closes on a pick, on a tap elsewhere or on B, and starts over when the device turns.
- **Gamepad shortcuts:** a button can have one (Y, X, B, bumpers, triggers, sticks), with a hint that shows only while a gamepad is used. A popup takes the shortcuts while it is open, and B closes it. In Play with Gamepad: X, Y, Q (L1), E (R1), Z (L2), C (R2).
- **Windows that start closed:** select one, or anything in it, and it shows on the canvas while you work on it. So does a window your agent is working on. The file does not change: the blue eye in the list says it still starts hidden. Press Esc to stop looking at it.
- **Input:** the list next to the device says what the player uses, as `UserInputService.PreferredInput` has it: Touch on phones and tablets, Gamepad on a console, Keyboard & mouse on computers, or another choice. Touch draws Roblox's thumbstick and jump button where a phone or tablet has them; in Play they take touches as they do in Roblox. With Gamepad, Play goes from button to button with a gamepad, or with the arrow keys, Return (A), Backspace (B) and `\` (View). A style query can go by PreferredInput, for key hints or bigger buttons.
- **Export:** .rbxmx, .rbxlx, Luau, or a PNG of the preview. Styles, tokens and variants come out as Roblox's own StyleSheet, tags and StyleQueries. A ScreenGui with interactions gets one LocalScript, `Interactions`, which the next export or sync replaces.
- **Components:** ⌥⌘K (Ctrl+Alt+K on Windows) turns an element into one. Change it once and every instance follows; an instance can still override what is in it.
- **Styles and tokens:** a style is a set of properties for one class, with its own UICorner and the like. A token is a named value. The dot beside a property says it is set here (blue) or in a variant (orange); the button in the field links a token or resets it.
- **Code:** for a team that writes its UI in React, Vide, Fusion or Facet, give what the game controls a name: see [Names for code](#names-for-code).
- **Variants:** the bar over the canvas picks a style query (such as `@Short`, for phones held sideways) and a button state. While one is on, changes to properties are for that variant only.
- **Images:** drop PNG, JPEG or SVG files on the canvas, paste, import or generate them. They land where you drop them; one dropped on another image takes its place, unless that is a 9-slice, a pattern or a background. Dragging one out of the Images window works the same way. An SVG becomes a PNG, since Roblox has no SVG: up to 1024 px, sharp at four times its own size, and with `currentColor` as white so that `ImageColor3` tints it. They are kept in `Images`, next to your files, as `local://` references. Exporting uploads those Roblox does not have yet, after asking, and fills in the asset ids. Without an API key, an export or a send to Studio can go on without them: they stay empty. Roblox images can't be changed, so new art gets a new id.
- **Uploaded once:** the editor knows an image by what is in it, and an upload belongs to your Roblox account or group. So an image that any of your projects on this computer uploaded is not uploaded again in another project or a new place, under whatever name. It does not know of images that were uploaded in Studio or on the Roblox site.
- **9-slice frames:** check **9-slice frame** when you generate one, and `ScaleType`, `SliceCenter` and `SliceScale` are set when you use it. For a frame you imported, set `ScaleType` to Slice and press **Find from the image**. It looks for the part between the corners that is plain; a frame with a gem in the middle of an edge has none, so set `SliceCenter` by hand there. `SliceScale` makes the corners bigger or smaller.

## Sync

**Sync**, at the top, sends the file to Studio or Roblox without exporting it.

Choose two things, then press *Send*:

- **Send as:** Roblox instances, or code for [React, Vide, Fusion or Facet](#react-vide-fusion-and-facet).
- **To:** a place that is open in Studio, a place on Roblox by its ID, or, for code, a folder for Rojo.

Below that it says what the press does. The choice is remembered for each project.

- **Instances, to an open place:** puts the screens in StarterGui of a place that is open in Studio on this computer. It goes through the MCP program that comes with Studio, so there is no plugin and no key. The place is not saved, and one undo in Studio takes a send back. When the dialog opens, and on *Check again*, it lists what was changed by hand in Studio since the last send, with a checkbox for each; *Bring in* takes those into the file as one undo step. Sending over changes that were not brought in asks first.
- **Instances, to a place on Roblox:** give a place ID, then *Save to place* (not live) or *Publish* (live, with everything else saved there). The screens go in StarterGui, or wherever you moved them since. Studio is not needed. It can't save while the place is open in Team Create.

You can change your mind about what you send. What you send takes the place of what the editor sent before, so no screen shows twice. It leaves alone what someone changed or wrote, and says so.

A sync makes the screen anew, so properties changed in Studio go back to what the file says. What you add there stays: scripts, sounds, extra elements, attributes and tags, also when the element they are on was renamed or moved in the editor. It stops and asks before anything would be lost, before it replaces a screen that did not come from the file, and when Roblox has an older place than the last sync left. An object value that points at an element has to be set again.

The key needs the Assets API system with Read and Write, and for places luau-execution-sessions with Write for that experience. All files of a project go to the same place, kept in its `project.json`; a file outside any project has a place of its own. The rest is kept in `Sync.json` next to your files.

### What comes back from Studio

Changes made by hand in an open place come back when you ask for them, not by themselves. Send the file there once, so there is something to compare with. After that, **Sync** lists each change with its old and new value; check the ones you want and press *Bring in*. Agents do the same with the `studio_changes` tool.

- **Comes back:** properties, names, moves to another parent, added and deleted elements, styles, tokens, transitions, and the sizes and input of a query.
- **Does not:** edits to the generated `Interactions` script (put your own code in another script, which stays when you send again), the selector of a style rule, deleted style rules and tokens, and elements added, renamed, moved or deleted inside an instance of a component. Change the component in the editor instead.
- **Changed on both sides:** the list says so when the same property was also changed in the editor, because bringing it in replaces that.

This needs the place open in Studio on the same computer. Saving by place ID only goes one way, to Roblox.

If no open place is found, turn the connection on in Studio: Assistant, then **…** > **Manage MCP Servers** > **Enable Studio as MCP server**.

## Teams

Files are text, in a normal folder, so a team can share them with Git. Each person runs the editor on their own computer.

1. Put the folder in a **private** repository: it holds the ids of your place and of your uploaded images. Your API keys are not in it. To keep it inside your game's repository, start the editor with `RBXUI_FILES` set to a folder there.
2. Leave these out, in `.gitignore`:

   ```
   Trash/
   Exports/
   *.tmp
   ```

3. Keep `Images`, `Sync.json`, `Sent` and `project.json` in. With `Sync.json` and `Sent`, a teammate's editor knows what was last sent to Studio, and lists what was changed there, or in the code of the views, since. Commit after the first *Send*, and after *Bring in*.
4. Pull before you start, and commit and push when you are done.

You can pull while the editor is open. It opens a changed file again and says so; undo starts over from there, so that it can't take back a teammate's work. A change of yours that was not saved yet is kept as a file ending in “(mine)”.

Git merges changes to different elements by itself. When two people changed the same property there is a merge conflict: the editor shows the file as it was and writes nothing to it until you solve that in Git.

**Designers and engineers.** The designer sends the screens to Studio. The engineer can rename, move and wrap elements there, and add scripts. The designer opens **Sync**, brings that in, commits, and goes on from it. The place has to be open in Studio on the designer's computer, for example through Team Create.

## Agents

Start the editor, then add it to your agent and start a new session. The browser tab has to be open for screenshots and to approve uploads. Questions show on every open tab, your phone's too, and the first answer counts. Agents start with the `guide` tool, which holds what they need to know: apps cut a server's own instructions short, so those stay under 2,000 characters. Each agent works in one project at a time: a file name without a project means that one, and it cannot change files of another project until it opens one of them. After the editor restarts, an agent has to name its file once if there are several projects. They can copy elements and themes between files, and look at hidden popups and screens without changing the file.

```bash
claude mcp add --transport http --scope user roblox-ui-editor http://localhost:47620/mcp
codex mcp add roblox-ui-editor --url http://localhost:47620/mcp
```

The second one is for ChatGPT, through Codex. The ChatGPT website can't reach tools on your computer. Codex asks before each kind of edit unless you allow the tools.

Every `apply_edits` call is one undo step. Screenshots come with a list of what is wrong: text that doesn't fit or runs into something, things cut off, under a notch or under Roblox's buttons, and buttons too small to tap.

Settings (the gear) holds the rest:
- **Roblox:** an Open Cloud API key with the Assets API system, Read and Write. Keys turn off after 60 days without use. Agents ask in the browser before each upload. Before they write to a place or folder they ask the first time, and after that only if something would be added to the game or lost. **Ask me again** in Settings takes that back, and two switches there turn the questions off. Agents can't publish.
- **Image generation:** ChatGPT through Codex, or an OpenAI or Gemini API key.

Keys are kept in `~/.config/roblox-ui-editor/settings.json`, readable only by you, and never sent to the page or to an agent.


## Fonts

The font picker has Studio's own families and the ones of the Creator Store (87 more; 5 are Studio's too), each drawn in itself. Store fonts, and weights that Studio itself downloads, come from Roblox by their asset id, without a key, and are then kept on this computer (`~/Library/Caches/Roblox UI Editor/Fonts` on a Mac). Those above 1.5 MB show their size and are only downloaded when picked. In a file, and in Studio, a store font is `rbxassetid://<id>`: nothing has to be uploaded. Offline, a weight that is on disk stands in for one that is not. `node scripts/store-fonts.ts` gets the list again, from an address that Roblox does not document. Every store font but the 9 biggest was measured against Studio: text is within 0.6% of its width.

## Interactions in the game

The game's own scripts use attributes, and never have to change `Interactions`:

    shop:SetAttribute("Open", true)          -- a window or a tab's page, with its animation
    track:GetAttribute("Value")              -- a slider (number) or a toggle (true or false)
    track:GetAttributeChangedSignal("Value"):Connect(save)
    buy.Activated:Connect(purchase)          -- a click or tap
    buy.Shortcut.Action.Pressed:Connect(purchase) -- its gamepad shortcut, an InputAction

Setting `Visible` or `Enabled` works too, without the animation. `src/core/live.ts` plays them in the editor and `src/core/script.ts` writes the script: a change to one belongs in the other. Playtested in Studio, Dec 30 2026, with a mouse: opening from another ScreenGui, tabs, a toggle, dragging a slider, closing halfway and turning round. Not tried: touch on a real phone. A slider has no gamepad control yet.

## Names for code

For a game whose UI is written in React, Vide, Fusion or Facet: name what the game's own code controls. What is in the design stays as the sample. **Sync** then [writes the views](#react-vide-fusion-and-facet). The names change nothing about how the file looks, exports or syncs to Studio.

- **A property:** point at it in Properties, press the small button at its right and choose **Set from code**. The same name on two properties of one kind gives both the same value.
- **A list:** select the Frame that holds the items and turn on **Repeat from code**. The items need the same elements in them, and what differs between them is found and named. If each item is a tab, the pages they open are part of the list, and the game gets `selected` and `onSelect`. An item's own name is its `key`.
- **An event:** select a button, a slider or a TextBox and turn on **Tell code when it is used**. In a list, code gets the key of the item.
- **What opens, slides or switches:** give a popup's `Visible` a name, such as `shopOpen`, and code also gets `onShopOpenChange`. A slider or switch with the event `onMusic` also takes `music`.
- **The Code tab** lists it all. Click one to find it on the canvas, or press the pencil to rename it. With nothing selected, the right side shows how an engineer would use it, in React, Vide, Fusion or Facet.

Renaming a field in one item of a list renames it in all of them. A list in a list is not possible yet.

## React, Vide, Fusion and Facet

Press **Sync**, and choose React, Vide, Fusion or Facet under **Send as**. *Send* writes each screen as a view: a module that your code gives data to. Choose where the views go under **To**:

- **A place open in Studio:** into `ReplicatedStorage.Views` of the place that is open in Studio. Rojo is not needed. The place is not saved, and one undo in Studio takes it back.
- **A folder, for Rojo:** into a folder of your project, such as `~/Games/MyGame/src/shared/Views`. Rojo takes it to Studio, and Git keeps it.

The first time, the same press also makes the game ready:

- **The framework, if the game has none.** React 17.2.1, Vide 0.4.1 or Fusion 0.3.0 is downloaded from [Wally](https://wally.run), checked against the copy this was tried with, and put in `ReplicatedStorage.Packages`. Wally itself is not needed. In a Rojo project, `default.project.json` gets a line for Packages if it has none, and `wally.toml`, if there is one, lists the package. Facet is not on Wally: version 0.27.1 comes from [GitHub](https://github.com/josha/Facet), with the Compose it is built on, is checked in the same way, and goes to `ReplicatedStorage.Facet`. It is 50 MB to download the first time, and 6 MB in the game. A copy that your game has already is left alone.
- **A script that shows the screens,** called `Screens`. Press Play and they are there, with the samples of the design. It is yours to change: give the views their data in it, or delete it. Once you have changed it, the editor leaves it as it is. Until then, a later send may make it anew, such as when there are more screens. If the game already has the framework it is off to start with, as you have your own way to show things.
- **Screens that were sent as instances,** and are in StarterGui, would show twice, so the views can take their place. If a script in the game seems to use them, this is off to start with, and the script leaves those screens out.

The dialog says this before you send, and **Options** has a checkbox for each part and each screen.

A view shows when your code uses it, even if the design has the screen's `Enabled` off. At the top of `Screens` is a list of those, to turn each on or off. One that covers the whole screen, such as a loading screen, starts off there.

There is one file for each screen, such as `LoadoutView.luau`, and one `Runtime.luau` that they share. The runtime does what the design says: windows, tabs, sliders, menus, animations, gamepad and particles. Your own code goes in other scripts:

    local LoadoutView = require(ReplicatedStorage.Views.LoadoutView)

    return e(LoadoutView, {
        items = gear,
        selected = selected,
        onSelect = setSelected,
        onEquip = equip,
    })

That is React. The others are called in their own way, and take their own kinds of values:

| | A view | What it takes for a value |
| --- | --- | --- |
| React | `e(LoadoutView, { … })` | a value |
| Vide | `LoadoutView { … }` | a value or a source |
| Fusion | `LoadoutView(scope, { … })` | a value or a state object |
| Facet | `LoadoutView(runtime, { … })` | a value, a cell or formula, or a function of `use` |

A view for Facet is made of native elements, so it looks as designed. It does not take Facet's own controls or theme, but can be used next to them. For those, Facet asks for `PlayerScriptsUseInputActionSystem` in Workspace to be on, which is yours to set.

- **Everything can be left out.** Then the samples of the design show, so a new view works before any code is written for it.
- **Who decides what is open:** if code gives `selected`, `shopOpen` or the value of a switch, a tap only calls the event, and code decides. If it gives none, the view does it by itself and tells code. A slider always follows the finger.
- **Where the framework is:** in `ReplicatedStorage.Packages`, as Wally puts it there, or `ReplicatedStorage.Facet`. If yours is elsewhere, type its path under **Options**.
- **Which screens:** uncheck one to leave it out, such as the `ExampleBackground` of an example.

### What comes back from the code

Small edits an engineer makes in a view come back into the design. **Sync** lists each one with its old and new value, the same way as changes made in Studio; check the ones you want and press *Bring in*. Agents use `studio_changes` with `views`. It works for all four, in a folder and in Studio, and the layout of the code doesn't matter, so a formatter can go over it.

- **Comes back:** values, text, names, and elements that were added, deleted, moved or put in another order; styles, tokens, transitions and query sizes; the samples of a list. A change to the function that makes an item goes into every item.
- **Stays out:** anything that is code, such as a value that is worked out, an `if` around an element, a loop, a hook or a comment. The list names it and says why. The next send writes the view without it, so move it to your own file first. The editor asks before it does.
- **Your own files are never read**, only the views.
- **On another computer:** what was sent is kept in `Sent`, so share that with your team. Without it, and if the design has changed since, the editor can't tell which side a difference comes from. It says so, and checks nothing for you.

The editor also asks before a name goes that code may be using. A file it did not make is never written over. A view whose screen was renamed or deleted stays there, and the dialog names it.

The folder is remembered on this computer only, for each project, so each person in a team chooses their own.

Not there yet: components as views of their own, and a list in a list. Run in Studio on Dec 31 2026 with all four, in a playtest on a Mac. Not tried: hover and dragging a slider with a mouse, and a real phone.

## Particles

Select an element, press + at **Particles** and choose an effect or a single particle. A particle becomes a `ParticleEmitter2D` in that element, with all its properties under Roblox's own names, and its picture is added to your images.

An effect is several emitters, named after it: `Legendary reveal: Rays`, `Legendary reveal: Shockwave` and so on. It is sized to its element. In the properties it is one thing, with a **Size** and a **Color** for all of its layers, and **Play effect** to see it. Open its layers to change one of them. Particles are drawn over their element and under its children, so to have an effect behind something, put it on an empty Frame that comes before it.

**Emit** says when:

- **All the time**, while its element shows.
- **Burst on press**, of the button it is in or another one.
- **Burst when it opens**: the window it is in, whether a button or a script opens that.
- **Only from a script**, for what your own code decides.

A burst can wait: each layer has its own delay in seconds, counted from the press or the opening. That is how an effect builds up, and how three rewards can go off one after another. Agents give a `delay` for the whole effect.

On the canvas the emitters of the selected element move, and the rest are drawn as they are after a while. **Play** runs them all. Particles go over the text and strokes of their element and under its children, `ClipsDescendants` cuts them off, and they go when their element is hidden. Studio shows them in a playtest, not while editing.

A burst from your own script:

    emitter.Rate = 200
    emitter.Enabled = true
    task.wait(0.1)              -- 200 a second for 0.1 seconds: 20 particles
    emitter.Enabled = false

The exported script loads the pictures of all bursts when the game starts, without waiting for them. A burst is over in about a second, so one whose picture is still on its way is not seen. If something goes off as soon as a player joins, wait for it on your loading screen:

    game:GetService("ContentProvider"):PreloadAsync({ emitter.TextureContent.Uri })

`emitter:Emit(20)` is meant for this, but it put nothing out in Studio 0.751 (tried Dec 31 2026), so the exported script does the above as well. An emitter gives at most about 400 a second.

The effects are in `src/core/effects.ts`, and `scripts/effects` has the scripts that made their textures. A phone draws at most about 160 particles for one of them.

`src/core/particles.ts` has the motion, compared with a playtest in Studio 0.751: speed, `Drag`, `Acceleration`, `Squash`, `Blend`, `Brightness`, `UIScale`, rotation, clipping and order. Not compared: flipbooks and `LightInfluence`. A whole effect of seven layers, set off by a button with the exported script, was playtested there too (Dec 31 2026). A `ParticleEmitter2D` takes no styles, tokens or variants.

## Changes made in Studio

What comes back: properties, text, images, names, parents, added and deleted elements, corner radii, style tags, tokens, the properties and transitions of styles and variants, and query sizes. A change to part of a component's instance becomes an override on that instance; a change to a rule every instance shares goes to the component. What was changed on both sides is marked, and only taken if you check it. What can't come back is listed with why: names, parents and deletions inside an instance, selectors, new or deleted style rules, and edits to the generated `Interactions` script.

Each element that is sent has its id on it, in the attribute `UIWebId`, so it is known again when it was renamed and moved at once. A copy made in Studio has the same id; the one that is most where the original was is taken for it, and the other is new. Undoing *Bring in* in the editor lists the changes again.

What was sent is kept in `Sent`, next to your files (the last 40 of each file), and `src/core/studio.ts` compares it with what Studio has. Syncing to a place on Roblox keeps it too, so changes made in Studio after that can be brought in once the place is open. That sync does not look for them itself: it still replaces changed properties without asking.

Measured in Studio, Dec 30 2026: a script run over MCP is one undo step; its answer is cut at 100,000 characters, so longer ones come in parts; a property at its class default reads as not set, whatever a style gives it.

## Center AnchorPoint

An element that gets its first `:Hover` or `:Press` state, by itself or from a style, gets AnchorPoint 0.5, 0.5 and a Position that keeps it where it is (`src/core/anchor.ts`). Not if the same edit sets its AnchorPoint, or if its size depends on the screen or its content (AutomaticSize, UIAspectRatioConstraint, UISizeConstraint). Setting it to something else afterwards stays.

A button's own UIScale on `:Press` also shrinks where it can be tapped, and a tap near the edge is lost (measured in Studio, Dec 30 2026: `Activated` does not fire). So the agent guide puts the shrink, and the looks, on a `Face` inside a button of a fixed size.

## When Studio is not found

Text and built-in images come from Studio's content folder. It is looked for here, in this order:

- `RBX_CONTENT`, if it is set: the path of a content folder
- Mac: `RobloxStudio.app` in `/Applications`, then in `~/Applications`
- Windows: the newest folder with Studio in `%LOCALAPPDATA%\Roblox\Versions`, then in Program Files

Other settings of the server: `RBXUI_PORT` (47620), `RBXUI_FILES` (the folder for your files), `RBXUI_OPEN=0` (`npm start` does not open the browser) and `RBXUI_STUDIO_MCP` (the program that connects to an open Studio).
