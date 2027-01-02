// What an agent can do here, as MCP tools.

import { isSvg } from '../core/svg.ts'
import { KINDS, type Family } from '../core/fonts.ts'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { fileURLToPath } from 'node:url'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, isAbsolute, join } from 'node:path'
import { z } from 'zod'
import { describe, edits, find, hidden, howTo, outline, revealed, shadowed, TOKEN_KINDS, type Said } from '../core/agent.ts'
import { DEVICES, DEVICE } from '../core/devices.ts'
import { centered } from '../core/anchor.ts'
import { inside, slim } from '../core/components.ts'
import { blank } from '../core/edits.ts'
import { toLuau, toRbxlx, toRbxmx } from '../core/export.ts'
import { INPUTS } from '../core/input.ts'
import { HELD, shown, LOCAL, localId, resolved, used, type Picture } from '../core/images.ts'
import { CLASSES, DEFAULTS, DOES, ENUMS, FROM, SHORTCUTS, STATES } from '../core/model.ts'
import { grouped } from '../core/review.ts'
import { EFFECTS } from '../core/effects.ts'
import { PRESETS } from '../core/particles.ts'
import { GUIDE, instructions, type Topic } from './instructions.ts'
import { SHAPES, type Shape } from './maker.ts'
import type { Jobs, Page } from './page.ts'
import { joined, leafOf, projectOf } from '../core/names.ts'
import type { Desk, Seat } from './desk.ts'
import type { Projects } from './projects.ts'

/** Paths by what they end in, as a list has the same hidden thing in every row. */
const few = (paths: string[]) => { const by = new Map<string, string[]>(); for (const p of paths) { const k = p.split('/').at(-1)!; by.set(k, [...(by.get(k) ?? []), p]) } const all = [...by].map(([k, v]) => v.length > 2 ? `${k} in ${v.length} places, such as ${v[0]}` : v.join(', ')); return `${all.slice(0, 12).join('; ')}${all.length > 12 ? `; and ${all.length - 12} more` : ''}` }
const text = (v: unknown) => ({ type: 'text' as const, text: typeof v === 'string' ? v : JSON.stringify(v) })
const image = (b: Buffer | string, ext = 'png') => ({ type: 'image' as const, data: typeof b === 'string' ? b : b.toString('base64'), mimeType: ext === 'png' ? 'image/png' : 'image/jpeg' })
/** Shorter than any agent's own limit on a call. */
const PATIENCE = 40

export function tools(projects: Projects, desk: Desk, seat: Seat, page: Page, jobs: Jobs, fonts: () => Family[]): McpServer {
  const { store, settings } = projects
  const mcp = new McpServer({ name: 'roblox-ui-editor', version: '0.1.0' }, { instructions })
  const tool = (name: string, description: string, inputSchema: any, run: (a: any) => unknown, hints: object = {}) => mcp.registerTool(name, { description, inputSchema, annotations: { openWorldHint: false, ...hints } }, async (a: any) => {
    try { const r = await run(a); return { content: (Array.isArray(r) ? r : [text(r)]) as any } } catch (e) { return { isError: true, content: [text((e as Error).message)] } }
  })
  const LOOK = { readOnlyHint: true }
  const FILE = z.string().optional().describe('Its name; "Project/File" for one in a project. Default: the file you opened, or the one the person has opened since.')
  // Taken once for each call: what goes on for a while stays with the project it began in.
  const at = (name?: string, look = false) => { const n = desk.file(seat, name, look); return { ...store.read(n), ...projects.of(n) } }
  const mine = () => projects.get(seat.project !== undefined ? seat.project : projectOf(at(undefined, true).name)), known = () => { try { return mine() } catch (e) { if (seat.lost) throw e; return projects.get(null) } }
  const show = (name: string) => { desk.sit(seat, name); return page.open(name, seat.name) ? '' : ' The person has another project open; the browser offered them to go to this one. Go on here.' }
  const about = (p: Picture) => ({ image: LOCAL + p.id, name: p.name, size: `${p.w} × ${p.h}`, ...(p.slice ? { nine_slice: (({ Image: _, ...s }) => s)(shown(p)) } : {}), ...(p.prompt ? { prompt: p.prompt.slice(0, 120) } : {}), roblox: Object.entries(p.uploads).map(([owner, u]) => ({ owner, asset: `rbxassetid://${u.id}`, ...(u.state ? { moderation: u.state } : {}) })) })
  const slow = async (work: Promise<any[]>, what: string) => { const id = jobs.start(work); return finished(id, await jobs.wait(id, PATIENCE), what) }
  const finished = (id: string, end: { value?: unknown; error?: string } | null, what: string) => { if (!end) return [text(`${what} Not done yet: call job_status with ${id}.`)]; if (end.error) throw new Error(end.error); return end.value as any[] }

  const TOPICS = Object.keys(GUIDE) as [Topic, ...Topic[]]
  tool('guide', 'How to build here. Call it once, without a topic, before you make or change anything: value formats, newer Roblox properties, where things go on the screen, fitting every screen, popups, tokens, styles, variants, components, interactions, copying between files, images and sending to Roblox.', { topic: z.enum(TOPICS).optional() }, a => a.topic ? GUIDE[a.topic as Topic] : TOPICS.map(t => `# ${t}\n${GUIDE[t]}`).join('\n\n'), LOOK)
  tool('list_files', 'The person\'s projects and files, the newest first, which one is open (what the other tools use by default), which one the person sees, and which project you work in. A project is one game: its files, images and Roblox place. A file in one is named "Project/File". You stay in one project until you open_file or new_file in another.', {}, () => ({ open: (() => { try { return desk.file({ ...seat }) } catch { return null } })(), ...(page.showing ? { the_person_sees: page.showing } : {}), ...(seat.project !== undefined ? { you_work_in: seat.project ?? 'no project' } : {}), projects: store.projects().map(name => ({ name, place: projects.get(name).sync.home?.name ?? null })), files: store.list().map(f => f.name) }), LOOK)
  tool('new_file', 'Make a file and show it in the browser. It starts with one empty ScreenGui, unless empty is true.', { name: z.string().max(100), project: z.string().max(80).nullable().optional().describe('The project to make it in, made if it is not there yet; null for none. Default: the one you work in.'), empty: z.boolean().optional() }, a => {
    const [p, n] = a.name.includes('/') ? [projectOf(a.name), leafOf(a.name)] : [a.project !== undefined ? a.project || null : seat.project !== undefined ? seat.project : page.showing ? projectOf(page.showing) : null, a.name]
    const s = store.create(joined(p === null ? null : store.project(p), n), a.empty ? { version: 1, screens: [] } : blank()); return `Made “${s.name}”.${show(s.name)}\n${outline(s.doc.screens)}`
  })
  const ONE = { file: z.string().optional().describe('Its name.'), name: z.string().optional().describe('The same as file.') }, named = (a: { file?: string; name?: string }) => a.file ?? a.name
  tool('open_file', 'Show a file in the browser. The other tools then use it by default, and you work in its project from then on.', ONE, a => { const n = named(a); if (!n) throw new Error('Say which file. list_files has them.'); const s = store.read(desk.file(seat, n, true)); return `Opened “${s.name}”.${show(s.name)}\n${describe(s.doc, 3)}` })
  tool('duplicate_file', 'Copy a file and show the copy, to try something without touching what they have. To keep a copy of the old one and go on in the original, give stay.', { file: FILE, name: z.string().optional().describe('The same as file.'), to: z.string().max(80).optional().describe('What to call the copy.'), stay: z.boolean().optional().describe('Keep the original open.') }, a => {
    const from = at(named(a)).name, s = store.duplicate(from, a.to === undefined ? undefined : joined(projectOf(from), a.to)), open = a.stay ? from : s.name; return `Made “${s.name}”. “${open}” is open.${show(open)}`
  })
  tool('rename_file', 'Give a file another name.', { file: FILE, name: z.string().min(1).max(80) }, a => { const from = at(a.file).name; return `“${from}” is now “${projects.rename(from, a.name).name}”.` })
  tool('move_file', 'Move a file into a project, or out of one. The images it uses come along.', { file: FILE, project: z.string().max(80).nullable().describe('Made if it is not there yet; null for none.') }, a => { const from = at(a.file).name, s = projects.move(from, a.project ? store.project(a.project) : null); if (seat.file === s.name) seat.project = projectOf(s.name); return `“${from}” is now “${s.name}”.${s.note ? ` ${s.note}.` : ''}` })

  tool('get_document', 'A file: its tokens, queries, styles and components, then its screens, one line for each instance: class, name, #id and what is set. What is in an instance of a component is listed with the component.', { file: FILE, element: z.string().optional().describe('Only this one and what is in it.'), depth: z.number().int().min(0).max(50).optional() },
    a => { const s = at(a.file, true), one = a.element ? find(s.doc, a.element) : null; return `“${s.name}”\n${one ? outline([one], a.depth, s.doc) : describe(s.doc, a.depth)}` }, LOOK)
  tool('get_properties', 'What a class supports: each property with its kind and Roblox\'s default. Without a class, the classes there are.', { class: z.string().optional() }, a => {
    if (!a.class) return { classes: Object.keys(CLASSES) }
    if (!Object.hasOwn(CLASSES, a.class)) throw new Error(`${a.class} is not supported. These are: ${Object.keys(CLASSES).join(', ')}`)
    return Object.entries(CLASSES[a.class]!).map(([k, kind]) => `${k}: ${kind.startsWith('Enum.') ? Object.keys(ENUMS[kind.slice(5)]!).join(' | ') : howTo(kind)} = ${JSON.stringify(DEFAULTS[a.class]?.[k])}`).join('\n')
  }, LOOK)
  tool('list_fonts', 'The font families there are, by kind: those in Studio, and those of the Roblox Creator Store, which work the same and need no upload. Use the name in FontFace: {"family":"Poppins","weight":700}. search looks in names and kinds.', { search: z.string().max(60).optional(), kind: z.enum(KINDS).optional() }, a => {
    const of = fonts().filter(f => (!a.kind || f.kind === a.kind) && (!a.search || `${f.name} ${f.family} ${f.kind}`.toLowerCase().includes(a.search.toLowerCase()))); if (!of.length) return 'No font has that name or kind. Leave out search to see them all.'
    return (['Studio', 'Creator Store'] as const).flatMap(from => KINDS.flatMap(k => { const l = of.filter(f => f.from === from && f.kind === k); return l.length ? [`${from}, ${k}: ${l.map(f => `${from === 'Studio' ? f.family : f.name} ${f.weights.join(' ')}${f.italic ? ' +italic' : ''}${(f.kb ?? 0) > 1500 ? ` (${Math.round(f.kb! / 1000)} MB)` : ''}`).join('; ')}`] : [] })).join('\n')
  }, LOOK)

  const PROPS = z.record(z.string(), z.any()), TIME = { time: z.number(), style: z.string().optional(), direction: z.string().optional(), delay: z.number().optional() }, SOME = { ...TIME, time: z.number().optional(), props: z.record(z.string(), z.object(TIME).strict()).optional() }
  const MOVE = z.object({ ...SOME, when: z.record(z.string(), z.object(SOME).strict()).optional() }).strict().describe('How long styled changes take: {"time":0.12,"props":{"Size":{"time":0.3,"style":"Back"}},"when":{":Press":{"time":0.04}}}.')
  const EL = z.string().nullable().optional()
  const ACT = z.object({ does: z.enum(DOES).optional(), target: EL.describe('Open, Close, OpenClose: a ScreenGui or an element. Tab: its page.'), autoClose: z.boolean().nullable().optional().describe('Of an OpenClose: the target also closes when a button in it is used or a player taps elsewhere, for menus.'), value: z.union([z.boolean(), z.number()]).nullable().optional().describe('At the start: true or false for a Switch, a number for a Slider.'), min: z.number().nullable().optional(), max: z.number().nullable().optional(), step: z.number().nullable().optional(), suffix: EL, fill: EL, handle: EL, label: EL }).strict().describe('What it does when used; see the guide, topic interactions.')
  const COME = z.object({ ...TIME, from: z.enum(FROM), close: z.object({ ...TIME, from: z.enum(FROM).optional() }).strict().optional().describe('How it goes. Without it, the way it came.') }).strict().describe('How it comes in when its window opens: {"from":"Scale","time":0.25,"style":"Back"}.')
  const BURST = z.object({ on: z.enum(['Press', 'Open']).describe('Press: when a button is used. Open: when the window it is in opens.'), count: z.number().int().min(1).max(500), button: z.string().optional().describe('Of Press. Default: the button it is in.') }).strict().describe('Of a ParticleEmitter2D with Enabled false: when it emits this many at once.')
  const NAME = z.string().max(50), CODE = z.object({ props: z.record(z.string(), NAME.nullable()).optional().describe('Property to name: {"Text":"title"}.'), event: NAME.nullable().optional().describe('Of a button, slider or TextBox: "onBuy".'), list: z.object({ name: NAME, selected: NAME.optional(), onSelect: NAME.optional() }).strict().nullable().optional().describe('Of a Frame that holds alike items: {"name":"items"}.') }).strict().describe('Names for what the game\'s own code controls, for React, Vide, Fusion or Facet; see the guide, topic code. null takes a name away.')
  const NODE: z.ZodType = z.lazy(() => z.object({ class: z.string().optional(), component: z.string().optional().describe('Make an instance of this component, instead of giving class and children.'), name: z.string().max(100).optional(), id: z.string().optional(), props: PROPS.optional(), parts: z.record(z.string(), PROPS).optional().describe('Of an instance: what is different in it, by name or path: {"Label":{"Text":"Sound"}}.'), styles: z.array(z.string()).optional(), when: z.record(z.string(), PROPS).optional().describe('What is different in a variant: {":Hover":{…},"@Short":{…}}.'), transition: MOVE.optional(), interaction: ACT.optional(), motion: COME.optional(), shortcut: z.enum(SHORTCUTS).optional().describe('The gamepad button that uses this button.'), burst: BURST.optional(), children: z.array(NODE).optional() }).strict())
  tool('apply_edits', 'Change a file: all of these, or none if one is wrong. One call is one undo step for the person. ops: add {in, node, before?}, set {id, props?, name?} (null puts a property back to its default), move {id, in?, before?}, duplicate {id, name?, newId?} (lands right after it), delete {id}, copy {from, id, in?} (from another file, with what it uses), theme {from, replace?} (another file\'s tokens, styles, queries and components), convert {id, to} (another class), component {id, name} (turn an element into a component, with an instance in its place), detach {id} (an instance back into plain elements), token {name, kind, value, link?}, query {name, MinSize?, MaxSize?}, hint {id, key} (a gamepad shortcut on a button, with its picture), collapse {id} (a group of buttons becomes one menu button on narrow screens), particles {in, preset, on?, count?, button?} (confetti, coins, sparkles and more, with their picture). set can also take when (a variant such as ":Hover" or "@Short", which the props are then for, and the transition too), styles, transition, interaction (what a button or slider does) motion (how a window opens), shortcut (a gamepad button) and code (names for what the game\'s code controls). It answers with the ids of what was added.', {
    file: FILE, note: z.string().max(120).optional().describe('A few words the person sees, such as "Added the shop grid".'),
    edits: z.array(z.discriminatedUnion('op', [
      z.object({ op: z.literal('add'), in: z.string().optional().describe('The parent: id, name or path. Leave out for a ScreenGui.'), to: z.enum(['components', 'styles']).optional().describe('Add a component, or a style (class: what it is for; name; props; when; children: modifiers), instead of an element.'), before: z.string().optional().describe('The sibling to go in front of. Default: last.'), node: NODE }).strict(),
      z.object({ op: z.literal('set'), id: z.union([z.string(), z.array(z.string()).min(1)]).describe('One, a list, or a path with * for many alike, such as "Day*/Icon".'), props: PROPS.optional(), when: z.string().optional().describe('"@Query", ":Hover", ":Press", ":Selected", ":NonInteractable" or "@Query:Hover". null then takes a property out of the variant.'), styles: z.array(z.string()).nullable().optional().describe('All of its styles, by name.'), transition: MOVE.nullable().optional(), interaction: ACT.nullable().optional(), motion: COME.nullable().optional(), shortcut: z.enum(SHORTCUTS).nullable().optional(), burst: BURST.nullable().optional(), code: CODE.nullable().optional(), name: z.string().optional() }).strict(),
      z.object({ op: z.literal('particles'), in: z.string().describe('The element they come out of.'), preset: z.enum([...EFFECTS, ...PRESETS].map(p => p.name) as [string, ...string[]]).describe(`Whole effects, of several emitters: ${EFFECTS.map(p => `${p.name}: ${p.about.toLowerCase()}`).join('. ')}. One emitter: ${PRESETS.map(p => `${p.name}: ${p.about.toLowerCase()}`).join('. ')}`), scale: z.number().min(0.1).max(5).optional().describe('Of an effect: how big. By default it fits the element, or is 1 (for about 180 px) if that has a size in Scale.'), color: z.string().optional().describe('Of an effect: another color, such as "#a45cff" for epic. It keeps its light and dark.'), delay: z.number().min(0).max(5).optional().describe('Of a burst: seconds to wait first, such as until the card it is behind has come in.'), on: z.enum(['Press', 'Open', 'Always']).optional().describe('Default: Always for Sparkles, Embers, Hearts, Snow and Magic; for the others Press in a button and Open elsewhere.'), count: z.number().int().min(1).max(500).optional(), button: z.string().optional().describe('With Press, a button elsewhere.'), props: PROPS.optional().describe('What is different from the preset.'), name: z.string().max(100).optional() }).strict(),
      z.object({ op: z.literal('hint'), id: z.string().describe('A button.'), key: z.enum(SHORTCUTS).describe('ButtonY, X and B are as on Xbox; players on PlayStation see their own.') }).strict(),
      z.object({ op: z.literal('collapse'), id: z.string().describe('The element that holds the buttons.'), name: z.string().max(100).optional().describe('Of the new button. Default: MenuButton.'), query: z.string().optional().describe('On which screens. Default: the file\'s query for narrow ones, or a new one, Narrow.') }).strict(),
      z.object({ op: z.literal('move'), id: z.string(), in: z.string().optional(), before: z.string().optional() }).strict(),
      z.object({ op: z.literal('duplicate'), id: z.string(), name: z.string().optional(), newId: z.string().optional() }).strict(),
      z.object({ op: z.literal('delete'), id: z.string() }).strict(),
      z.object({ op: z.literal('copy'), from: z.string().describe('The other file.'), id: z.union([z.string(), z.array(z.string()).min(1)]).describe('What to copy there: ids, names or paths.'), in: z.string().optional().describe('The parent here. Leave out for a ScreenGui, a style or a component.'), before: z.string().optional(), name: z.string().max(100).optional() }).strict(),
      z.object({ op: z.literal('theme'), from: z.string(), replace: z.boolean().optional().describe('Tokens in both files take the other file\'s values.') }).strict(),
      z.object({ op: z.literal('convert'), id: z.string(), to: z.string() }).strict(),
      z.object({ op: z.literal('component'), id: z.string(), name: z.string().max(100) }).strict(),
      z.object({ op: z.literal('detach'), id: z.string() }).strict(),
      z.object({ op: z.literal('token'), name: z.string(), kind: z.enum(TOKEN_KINDS).optional(), value: z.any().optional(), link: z.boolean().optional().describe('Everything in the file that has this value now takes the token.'), rename: z.string().optional(), remove: z.boolean().optional() }).strict(),
      z.object({ op: z.literal('query'), name: z.string(), MinSize: z.tuple([z.number(), z.number()]).nullable().optional().describe('Holds when the ScreenGui is at least this [width, height]; 0 for either.'), MaxSize: z.tuple([z.number(), z.number()]).nullable().optional().describe('Holds when it is smaller than this [width, height]; 0 for no limit.'), PreferredInput: z.enum(Object.keys(ENUMS.PreferredInput!) as [string, ...string[]]).nullable().optional().describe('Holds while the player uses this. It can go with a size.'), rename: z.string().optional(), remove: z.boolean().optional() }).strict(),
    ])).min(1).max(500),
  }, a => {
    const s = at(a.file), { library } = s, r = edits(s.doc, a.edits as Said[], file => store.read(desk.file(seat, file, true)).doc, name => LOCAL + library.add(name, readFileSync(fileURLToPath(new URL(`../particles/${name}.png`, import.meta.url)))).id)
    // What was copied from another project, or brought in before there was this one, has its images there.
    projects.bring(used(r.doc), library)
    for (const id of used(r.doc)) if (!library.has(id)) throw new Error(`There is no image ${LOCAL}${id}. list_images has them. Nothing was changed.`)
    const families = new Set(fonts().map(f => f.family)); if (families.size) for (const [, f] of JSON.stringify(r.edits).matchAll(/"family":"([^"]*)"/g)) if (!f!.includes('://') && !families.has(f!)) throw new Error(`There is no font ${f}. list_fonts has them. Nothing was changed.`)
    const mid = centered(s.doc, r.edits); if (mid.skipped.length) r.notes.push(`Not given a center AnchorPoint, because its size depends on the screen or its content: ${mid.skipped.join(', ')}. Set AnchorPoint [0.5,0.5] and a Position that suits it.`); if (r.edits.length) { store.edit(s.name, mid.edits); store.flush() }
    const had = shadowed(s.doc), same = [...shadowed(r.doc)].filter(([id]) => !had.has(id)).map(([, x]) => x); if (same.length) r.notes.push(`Scripts cannot reach ${same.slice(0, 8).join(', ')}${same.length > 8 ? ` and ${same.length - 8} more` : ''} that way, because the parent has a property of that name: call it something else, such as Label or Icon.`)
    if (a.note) page.say(a.note, s.name)
    return `Done in “${s.name}”.${r.made.length ? ` Added: ${r.made.map(m => `${m.name} #${m.id}`).join(', ')}.` : ''}${r.notes.length ? ` ${r.notes.join(' ')}` : ''}`
  })

  tool('get_screenshot', `What a file looks like on one or more devices, with a list of what is wrong there: text that does not fit, things cut off or under a notch, text too small to read, buttons too small to tap. show and hide are for this picture only: use them for popups, tabs and screens that are off. Devices: ${DEVICES.map(d => `${d.id} (${d.name}, ${d.w} × ${d.h})`).join(', ')}.`, {
    file: FILE, devices: z.array(z.string()).min(1).max(5).optional().describe('Default: iphone_16_pro and hd_1080. Add :portrait to hold a phone or tablet upright.'), element: z.string().optional().describe('Only this one, close up, also if it is hidden. A component by its name or id is shown on its own.'), show: z.array(z.string()).optional().describe('Show these as if they were on, with what they are in.'), hide: z.array(z.string()).optional().describe('Leave these out, such as the page another tab has.'), screen: z.string().optional().describe('Only this ScreenGui, also if it is off.'), press: z.array(z.string()).min(1).max(20).optional().describe('Press these buttons first, in order, as a player would: ["HUD/ShopButton","EggsTab"]. It fails if one does not show or does nothing. A gamepad button, such as "ButtonY", presses what has it as its shortcut; ButtonB closes the popup in front.'), state: z.enum(STATES).optional().describe('Show the buttons in this state, or only the element if one is given.'), input: z.enum(INPUTS).optional().describe('What the player uses. Default: Touch on phones and tablets, Gamepad on a console, KeyboardAndMouse on computers. Touch has Roblox\'s thumbstick and jump button, and the check says what is under them. Gamepad outlines what is selected after the presses, and the check says what cannot be reached.'), guides: z.boolean().optional().describe('Draw the safe area, Roblox\'s own buttons and its touch controls. Default true, except close up.'),
  }, async a => {
    const s = at(a.file, true), devices = (a.devices ?? ['iphone_16_pro', 'hd_1080']).map((d: string) => { const [id, up] = d.split(':'); const v = DEVICE[id!]; if (!v) throw new Error(`There is no device ${id}. These are: ${DEVICES.map(x => x.id).join(', ')}`); if (up && !v.port) throw new Error(`${v.name} is not held upright`); return { id: v.id, upright: !!up } })
    const el = a.element ? find(s.doc, a.element).id! : null, component = el && s.doc.components?.find(c => [c, ...inside(c)].some(x => x.id === el.split('/')[0]))?.id
    if (el && s.doc.styles?.some(x => x.id === el)) throw new Error('A style has no looks of its own: take an element that has it')
    const only = a.screen ? find(s.doc, a.screen) : null; if (only && only.class !== 'ScreenGui') throw new Error(`${a.screen} is not a ScreenGui`)
    if (a.press && el) throw new Error('press is for the whole screen: leave out element')
    const own = el && !component ? el : null, doc = revealed(s.doc, [...(a.show ?? []), ...(only ? [only.id!] : []), ...(own ? [own] : [])], a.hide ?? [], only?.id ?? own ?? undefined), gone = el ? [] : hidden(doc)
    const shots = await page.ask<{ png: string; problems: string[]; note: string; more?: string[]; tip?: string | null }[]>('shot', { doc, devices, element: el, component: component ?? null, press: a.press ? a.press.map((p: string) => (SHORTCUTS as readonly string[]).includes(p) ? p : find(s.doc, p).id!) : null, state: a.state ?? null, input: a.input ?? null, guides: a.guides ?? !a.element }, 45, s.project)
    for (const x of shots) x.problems = grouped(x.problems)
    return [...(gone.length && !a.press ? [text(`Hidden here: ${few(gone)}. Use show to see them.`)] : []), ...shots.flatMap((x, i) => [text(`${DEVICE[devices[i]!.id]!.name}${devices[i]!.upright ? ', upright' : ''}: ${x.note}${x.problems.length ? `\nProblems:\n- ${x.problems.slice(0, 30).join('\n- ')}${x.problems.length > 30 ? `\n(and ${x.problems.length - 30} more)` : ''}` : '\nNo problems found.'}${x.more?.length ? `\nHas to be scrolled for the rest: ${x.more.slice(0, 8).join(', ')}.` : ''}${x.tip ? `\n${x.tip}` : ''}`), image(x.png)]), ...(!el && devices.some((d: { id: string }) => DEVICE[d.id]!.kind === 'Phone') && !devices.some((d: { upright: boolean }) => d.upright) ? [text('A phone held upright (iphone_16_pro:portrait) is not in this picture. Many players hold it that way, so look at it too before you are done.')] : [])]
  }, LOOK)

  tool('list_images', 'The person\'s own images in the project you work in, and the asset id of each one that is on Roblox.', {}, () => ({ images: mine().library.list().map(about) }), LOOK)
  tool('import_image', 'Bring in a PNG, JPEG or SVG from this computer, by its whole path or as base64 data. An SVG becomes a PNG, with currentColor as white for ImageColor3 to tint. It answers with a reference to use as an Image.', { path: z.string().optional(), data: z.string().optional().describe('base64'), name: z.string().max(50).optional(), nine_slice: z.boolean().optional().describe('It is a frame to 9-slice: finds its SliceCenter.') }, async a => {
    if (!a.path === !a.data) throw new Error('Give a path or data, one of them')
    let file: Buffer
    if (a.path) { const p = a.path.replace(/^~(?=\/)/, homedir()); if (!isAbsolute(p)) throw new Error('Give the whole path'); if (statSync(p).size > 20e6) throw new Error('Roblox takes images up to 20 MB'); file = readFileSync(p) } else file = Buffer.from(a.data.replace(/^data:[^,]*,/, ''), 'base64')
    const project = seat.project !== undefined ? seat.project : null, { library } = known()
    if (isSvg(file.subarray(0, 20_000).toString())) file = Buffer.from((await page.ask<{ png: string }>('svg', { text: file.toString() }, 20, project)).png, 'base64')
    const p = library.add(a.name ?? (a.path ? basename(a.path, extname(a.path)) : 'Image'), file); let note = ''; if (a.nine_slice) try { library.slice(p.id) } catch (e) { note = (e as Error).message }
    return [text({ ...about(library.get(p.id)), note: note || undefined }), image(library.read(p.id), p.ext)]
  })
  tool('generate_image', 'Generate an image from a description, with the person\'s own ChatGPT, OpenAI or Google account. It takes a minute or two and counts toward their limit. It answers with the image and a reference to use as an Image, or with a job id.', {
    name: z.string().max(50).describe('What it is, such as "Gold coin". Roblox shows it as the asset\'s name.'),
    prompt: z.string().min(8).max(4000).describe('The subject, the style (materials, shading, outline, light) and the colors. Do not ask for words in it.'),
    transparent: z.boolean().optional().describe('Cut out on a transparent background, and trimmed. For icons, items and characters. Default true.'), nine_slice: z.boolean().optional().describe('A frame, panel or button that stretches to any size, for a themed look such as fantasy or pirates: describe its material, corners and colors. It is made with plain edges and a flat center, and its SliceCenter is found.'), shape: z.enum(Object.keys(SHAPES) as [Shape, ...Shape[]]).optional(),
    size: z.number().int().min(32).max(1024).optional().describe('The longer side in pixels: about twice the largest it is shown. Default 512 for a transparent one, 1024 otherwise.'),
    like: z.array(z.string()).max(3).optional().describe('References (local://…) of images to match the style of.'), text: z.boolean().optional().describe('Allow lettering, for a logo.'), draft: z.boolean().optional().describe('Quicker and cheaper; only with an OpenAI or Gemini key.'),
    use_in: z.string().optional().describe('An ImageLabel, ImageButton or ParticleEmitter2D in the open file to put it in when it is done.'),
  }, a => {
    const { library, work } = known(), clear = a.transparent ?? true, like = (a.like ?? []).map((v: string) => { const id = localId(v); if (id) projects.bring([id], library); if (!id || !library.has(id)) throw new Error(`There is no image ${v}`); return id })
    const into = a.use_in ? (() => { const s = at(), n = find(s.doc, a.use_in), key = HELD.find(k => k in CLASSES[n.class]!); if (!key) throw new Error(`${a.use_in} is a ${n.class}, which shows no image`); return { file: s.name, id: n.id!, key } })() : null
    page.say(`Generating an image: ${a.name}`, into?.file ?? seat.file ?? page.showing)
    return slow(work.make(a.name, { prompt: a.prompt, shape: a.shape, clear, slice: a.nine_slice, size: a.size ?? (clear || a.nine_slice ? 512 : 1024), text: a.text, like, draft: a.draft }).then(r => {
      let put = ''; if (into) try { store.edit(into.file, [{ op: 'set', id: into.id, props: into.key === 'Image' ? shown(r.picture) : { [into.key]: LOCAL + r.picture.id } }]); put = ` It is in ${a.use_in}.` } catch (e) { put = ` It could not be put in ${a.use_in}: ${(e as Error).message}.` }
      return [text({ ...about(r.picture), note: `${r.note ?? ''}${put}`.trim() || undefined }), image(library.read(r.picture.id), r.picture.ext)]
    }), `Generating “${a.name}”.`)
  }, { openWorldHint: true })

  tool('upload_images', 'Put images on Roblox, so an export can use them. By default, those the open file uses that are not there yet. The person is asked in the browser the first time for each place or folder, and whenever something of theirs would be lost.', { file: FILE, images: z.array(z.string()).max(50).optional().describe('References (local://…).') }, async a => {
    const s = at(a.file), { library, work } = s, all = a.images ? a.images.map((v: string) => { const id = localId(v); if (!id || !library.has(id)) throw new Error(`There is no image ${v}`); return id }) : work.used(s.name)
    const ids = await work.missing(all); if (!ids.length) return all.length ? 'Roblox already has all of them.' : 'The file uses no images of the person\'s own.'
    const { keyInfo } = await import('./roblox.ts'), info = await keyInfo(settings); if (!info.ready) throw new Error(info.note)
    return slow((async () => {
      if (!settings.now.uploads && !await page.question('approve', { ids, owner: info.owner, project: s.project, minutes: 15 }, 900)) throw new Error('The person said no to uploading. Nothing was uploaded; do not ask again unless they bring it up.')
      const r = await work.upload(ids); return [text(r.map(x => x.asset ? `${x.name}: rbxassetid://${x.asset}` : `${x.name}: failed. ${x.error}`).join('\n'))]
    })(), settings.now.uploads ? 'Uploading.' : 'The person is being asked in the browser.')
  }, { openWorldHint: true, destructiveHint: false })

  tool('export', 'Write a file for Roblox Studio in the Exports folder: rbxmx (a model, to insert in StarterGui), rbxlx (a place to open) or luau (a ModuleScript that returns the ScreenGui). Images must be on Roblox first: see upload_images.', { file: FILE, format: z.enum(['rbxmx', 'rbxlx', 'luau']).optional(), screen: z.string().optional().describe('Only this ScreenGui.'), without_images: z.boolean().optional().describe('Export even if some images are not on Roblox; they are left empty.') }, async a => {
    const s = at(a.file), { library, work } = s, roots = a.screen ? [find(s.doc, a.screen)] : s.doc.screens, format = a.format ?? 'rbxmx'
    if (!roots.length) throw new Error('There is no screen to export'); if (roots.some(r => r.class !== 'ScreenGui')) throw new Error(`${a.screen} is not a ScreenGui`)
    if (format === 'luau' && roots.length > 1) throw new Error('Luau is one screen at a time: give screen')
    const r = resolved(slim(s.doc, roots), await work.ids())
    if (r.without.length && !a.without_images) throw new Error(`${r.without.length} images are not on Roblox yet: ${r.without.map(id => library.has(id) ? library.get(id).name : id).join(', ')}. Use upload_images first, or without_images to leave them out.`)
    const dir = join(work.folder, 'Exports'), path = join(dir, `${leafOf(s.name)}${a.screen ? ` ${roots[0]!.name!.replace(/[/\\:*?"<>|\0]/g, ' ')}` : ''}.${format}`); mkdirSync(dir, { recursive: true })
    writeFileSync(path, format === 'rbxmx' ? toRbxmx(r.doc) : format === 'rbxlx' ? toRbxlx(r.doc) : toLuau(r.doc))
    return `Wrote ${path}.${format === 'rbxmx' ? ' In Studio, right-click StarterGui and choose Insert from File.' : ''}${r.without.length ? ` ${r.without.length} images were left out.` : ''}${roots.some(x => x.props?.Enabled === false) ? ` These start with Enabled off: ${roots.filter(x => x.props?.Enabled === false).map(x => x.name).join(', ')}.` : ''}${format !== 'luau' && s.doc.tokens?.length ? ' Each ScreenGui has a StyleSheet called Styles; the tokens are its attributes, so a color can be changed there too. Change it here as well, or the next export undoes it.' : ''}`
  })
  const STUDIO = z.string().optional().describe('The name of the open place, if several are open in Studio.')
  tool('studio_changes', 'What was changed by hand in the place that is open in Studio, since the file was last sent there. With bring, takes changes into the file, as one undo step: "all" (without those that were also changed here), or keys from this list. With views, the same for the code of the views that sync wrote (React, Vide, Fusion or Facet), in the place or in the folder: values, and elements that were added, deleted or moved. What has a no is code, or cannot be: it stays out.', { file: FILE, studio: STUDIO, views: z.boolean().optional(), bring: z.union([z.literal('all'), z.array(z.string()).min(1)]).optional() }, async a => {
    const s = at(a.file), { sync } = s
    if (a.views) { if (a.bring) return await s.views.bring(s.name, a.bring, a.studio); const v = await s.views.look(s.name, a.studio); if (v.problem) throw new Error(v.problem); return { in: v.to === 'folder' ? v.folder : v.studio, way: v.way, ...(v.unsure.length ? { maybe_changed_here_instead: v.unsure } : {}), changes: v.changes } }
    if (a.bring) return await sync.bring(s.name, a.bring, a.studio)
    const l = await sync.look(s.name, a.studio), lost = l.screens.filter(x => x.unknown).map(x => x.name)
    return { studio: l.studio.name, not_there_yet: l.screens.filter(x => !x.there).map(x => x.name), ...(lost.length ? { cannot_tell_for: lost } : {}), up_to_date: l.same, changes: l.changes }
  }, { openWorldHint: false })
  tool('sync', 'Send a file to Studio or to Roblox. to studio: puts its screens in the place that is open in Studio on this computer, as one undo step there; nothing is saved. It stops if something was changed by hand there: see studio_changes. The others need no Studio. to place: saves its screens in StarterGui of the place the person chose for the project (or for the file, if it is in none), keeping scripts, attributes and tags that were added to them in Studio. It does not publish: only the person can. to views: writes each screen as a view for React, Vide, Fusion or Facet, into the place that is open in Studio or the folder the person chose under Sync, for Rojo. If the game does not have that yet, it is added, with a script that shows the screens; see guide, topic code. Images must be on Roblox first: see upload_images; or, only to studio and views, without_images leaves them empty. The person is asked in the browser the first time for each place or folder, and whenever something of theirs would be lost.', { file: FILE, to: z.enum(['studio', 'place', 'views']), studio: STUDIO, without_images: z.boolean().optional().describe('Only with to studio: send it even if some images are not on Roblox; they are left empty.') }, async a => {
    const s = at(a.file), { sync, work } = s, st = await sync.state(s.name), free = settings.now.syncs
    if (a.without_images && a.to !== 'studio' && a.to !== 'views') throw new Error('without_images is only for to studio and to views. Use upload_images first.')
    if (a.to === 'views') {
      const all = s.views.target(s.name)?.to === 'folder' ? [] : await sync.studios(), at = a.studio ?? (all.length === 1 ? all[0]!.id : undefined), v = await s.views.look(s.name, at); if (v.problem) throw new Error(v.to === 'folder' ? `${v.problem}. The person chooses it under Sync.` : v.problem)
      if (v.images.length && !a.without_images) throw new Error(`${v.images.length} images are not on Roblox yet: ${v.images.join(', ')}. Use upload_images first, or without_images to leave them empty.`)
      const bad = v.views.find(x => x.on && x.trouble.length); if (bad) throw new Error(`${bad.name}: ${bad.trouble[0]}`)
      const back = v.changes.filter(c => !c.no && !c.unsure && c.here === undefined); if (back.length) throw new Error(`The code of the views was changed by hand since they were written. Nothing was written. Look at it with studio_changes and views, bring in what the person wants to keep, then sync again. To write over it instead, the person presses Send under Sync:\n- ${back.slice(0, 20).map(c => `${c.who}: ${c.what}`).join('\n- ')}`)
      const left = { ...(v.left.length ? { not_in_the_file_any_more: v.left } : {}), ...(v.notes.length || v.replace ? { notes: [...v.notes, ...(v.replace ? [`${v.replace.names.join(', ')} ${v.replace.names.length > 1 ? 'are' : 'is'} also in StarterGui and would show twice, so no script shows the views of ${v.replace.names.length > 1 ? 'them' : 'it'}. The person can replace ${v.replace.names.length > 1 ? 'them' : 'it'} under Sync.`] : [])] } : {}) }, costs = v.views.filter(x => x.on && x.ask.length).map(x => ({ name: x.name, why: x.ask }))
      if (!v.adds && v.runtime === 'same' && v.views.every(x => !x.on || x.state === 'same')) return { written: 'nothing, the views are up to date', ...left }
      const spot = v.to === 'folder' ? { key: `folder:${v.folder}`, kept: true } : v.spot, key = `${s.project ?? s.name}|${v.way}|${spot?.key}`, more = !!v.adds || !!v.starter?.make
      const may = async (costs?: object) => { if (!await page.question('approvesync', { remember: costs || !spot ? undefined : v.to === 'folder' ? 'folder' : spot.kept ? 'place' : 'open', file: s.name, to: 'views', where: `${v.way}, into ${v.to === 'folder' ? v.folder : `“${v.studio}”, which is open in Studio`}${v.adds || v.starter?.make ? `. It also adds ${[v.adds, v.starter?.make ? 'a script that shows the screens' : ''].filter(Boolean).join(' and ')}` : ''}`, costs, minutes: 15 }, 900)) throw new Error('The person said no. Nothing was written; do not ask again unless they bring it up.'); if (!costs && spot) settings.remember(key, v.studio ?? v.folder, spot.kept) }
      return slow((async () => {
        // What may cost them something is theirs to decide, whatever the setting says.
        if (costs.length) await may(costs); else if (!free && (more || !settings.let(key))) await may()
        const o = { without: !!a.without_images, ...(at ? { studio: at } : {}) }; let r = await s.views.send(s.name, { ...o, anyway: costs.length > 0 }); if ('ask' in r) { await may(r.ask); r = await s.views.send(s.name, { ...o, anyway: true }) }
        if ('ask' in r) throw new Error('What is there changed meanwhile. Nothing was written.')
        return [text({ ...r, ...left, ...(v.images.length ? { images_left_empty: v.images.length } : {}), note: `The views and Runtime are written again each time, so code goes in other scripts, which require them.${r.starter ? ` ${r.starter} shows the screens with their samples: it is where to give them data, and stays as it is once it was changed.` : ''}${v.to === 'studio' ? ' The place is not saved. Undo in Studio takes it back.' : ''}` })]
      })(), 'Writing the views.')
    }
    if (a.to === 'studio') {
      const gaps = await work.missing(work.used(s.name)); if (gaps.length && !a.without_images) throw new Error(`${gaps.length} images are not on Roblox yet. Use upload_images first, or without_images to leave them empty.`)
      const all = await sync.studios(), one = a.studio ? all.find(x => x.name === a.studio || x.id === a.studio) : all.length === 1 ? all[0] : undefined; if (!one) throw new Error(all.length ? `Say which place: ${all.map(x => x.name).join(', ')}` : 'No place is open in Studio. Ask the person to open it.')
      const ask = async (trouble?: object) => { if (!await page.question('approvesync', { file: s.name, to: 'studio', where: one.name, trouble, minutes: 15 }, 900)) throw new Error('The person said no. Nothing was sent; do not ask again unless they bring it up.') }
      return slow((async () => {
        let r = await sync.send(s.name, false, one.id, a.without_images)
        if ('trouble' in r) { if (r.trouble.changes.length) throw new Error(`Changed by hand in Studio since the last send. Nothing was sent. Look at them with studio_changes, bring in what the person wants to keep, then sync again. What cannot be brought in has to be sent over by the person, under Sync:\n- ${r.trouble.changes.slice(0, 20).map(c => `${c.who}: ${c.what}${c.no ? ' (cannot be brought in)' : ''}`).join('\n- ')}`); await ask(r.trouble); r = await sync.send(s.name, true, one.id, a.without_images) }
        if ('trouble' in r) throw new Error('Studio changed meanwhile. Nothing was sent.')
        const d = r.done; return [text({ sent_to: one.name, added: d.added, updated: d.updated, kept_from_studio: d.kept, ...(d.left.length ? { still_there_but_not_in_the_file: d.left } : {}), ...(gaps.length ? { images_left_empty: gaps.length } : {}), note: `The place is not saved. One undo in Studio takes it back.${r.views ? ` The script Screens, which showed the same screens with ${r.views}, was taken out.` : ''}` })]
      })(), 'Sending to Studio.')
    }
    if (!st.place) throw new Error(`No place is chosen for ${s.project === null ? `“${s.name}”` : `the project “${s.project}”`}. Ask the person to choose one: Sync, at the top of the editor.`)
    const { keyInfo } = await import('./roblox.ts'), info = await keyInfo(settings); if (!info.name) throw new Error(info.note)
    const missing = await work.missing(work.used(s.name)); if (missing.length) throw new Error(`${missing.length} images are not on Roblox yet. Use upload_images first.`)
    const where = st.place.name, key = `${s.project ?? s.name}|Instances|place:${st.place.place}`, asks = !free && !settings.let(key), may = async (trouble?: object) => { if (!await page.question('approvesync', { file: s.name, to: a.to, where, trouble, remember: trouble ? undefined : 'place', minutes: 15 }, 900)) throw new Error('The person said no to syncing. Nothing was sent; do not ask again unless they bring it up.'); if (!trouble) settings.remember(key, where, true) }
    return slow((async () => {
      if (asks) await may()
      let r = await sync.place(s.name, { publish: false, anyway: false })
      // What may cost them something is theirs to decide, whatever the setting says.
      if ('trouble' in r) { await may(r.trouble); r = await sync.place(s.name, { publish: false, anyway: true }) }
      if ('trouble' in r) throw new Error('The place changed meanwhile. Nothing was saved.')
      const d = r.done; return [text({ saved_in: where, added: d.added, updated: d.updated, kept_from_studio: d.kept, ...(d.left.length ? { still_there_but_not_in_the_file: d.left } : {}), note: 'Players see it once the person publishes the place.' })]
    })(), !asks ? 'Syncing.' : 'The person is being asked in the browser.')
  }, { openWorldHint: true, destructiveHint: true })
  tool('job_status', 'What came of slow work, waiting for it if it is still going.', { job: z.string(), seconds: z.number().min(0).max(600).optional().describe(`How long to wait. Default ${PATIENCE}.`) }, async a => finished(a.job, await jobs.wait(a.job, a.seconds ?? PATIENCE), ''), LOOK)
  return mcp
}
