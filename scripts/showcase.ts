// The screens in the README, made with the same edits an agent uses. node scripts/showcase.ts <folder of art> <files folder>
// The art is six subjects to a sheet (pets, gear, relics), three across and two down, a background for each, and frames to 9-slice.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { edits, type Said, type Said1 } from '../src/core/agent.ts'
import { parse } from '../src/core/edits.ts'
import { LOCAL } from '../src/core/images.ts'
import type { Props, Value } from '../src/core/model.ts'
import { Library } from '../src/server/library.ts'
import { decode, encode, shrink, trim, type Raster } from '../src/server/png.ts'

const [art, out] = process.argv.slice(2) as [string, string]; mkdirSync(out, { recursive: true })
const library = new Library(out, () => {}), read = (n: string) => decode(readFileSync(join(art, `${n}.png`)))!
const cell = (r: Raster, x: number, y: number): Raster => { const w = Math.floor(r.w / 3), h = Math.floor(r.h / 2), px = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) px.set(r.px.subarray(((y * h + j) * r.w + x * w) * 4, ((y * h + j) * r.w + x * w + w) * 4), j * w * 4); return { w, h, px } }
const sheet = (name: string, names: string[]) => { const r = read(name); return Object.fromEntries(names.map((n, i) => [n, LOCAL + library.add(n, encode(shrink(trim(cell(r, i % 3, Math.floor(i / 3))), 420))).id])) }
const back = (name: string) => LOCAL + library.add(name, encode(shrink(read(name), 1536))).id
const pets = sheet('pets', ['Corgi', 'Dragon', 'Axolotl', 'Kitten', 'Penguin', 'Red panda']), gear = sheet('gear', ['Drone', 'Shield', 'Jetpack', 'Helmet', 'Grapple', 'Core']), relics = sheet('relics', ['Sword', 'Buckler', 'Potion', 'Map', 'Amulet', 'Spellbook'])

const PI = sheet('ui-pets', ['Coin', 'Gem', 'Bolt', 'Clover', 'Star', 'Paw']), HI = sheet('hud', ['Armor', 'Speed', 'Energy', 'Hex', 'Target', 'Check']), RI = sheet('ui-relics', ['Laurel', 'Chest', 'Temple', 'Jewel', 'Crown', 'Flask'])

/** A frame that stretches without its corners changing. */
const framed = (name: string): Props => { const p = library.slice(library.add(name[0]!.toUpperCase() + name.slice(1), readFileSync(join(art, `frame-${name.replace(/ /g, '-')}.png`))).id); return { Image: LOCAL + p.id, ScaleType: 'Slice', SliceCenter: p.slice! } }
const FRAMES = Object.fromEntries(['q frame', 'q card', 'q button', 'l panel', 'l slot', 'l button', 'p window', 'p card', 'p button'].map(n => [n, framed(n)])) as Record<string, Props>

const C = (r: number): Said1 => ({ class: 'UICorner', props: { CornerRadius: [0, r] } }), ROUND: Said1 = { class: 'UICorner', props: { CornerRadius: [0.5, 0] } }
const line = (Color: Value, Thickness: number, more: Props = {}): Said1 => ({ class: 'UIStroke', props: { Color, Thickness, ApplyStrokeMode: 'Border', ...more } })
const fade = (a: string, b: string, Rotation = 90): Said1 => ({ class: 'UIGradient', props: { Color: [[0, a], [1, b]], Rotation } })
const drop = (y: number, blur: number, t = 0.6): Said1 => ({ class: 'UIShadow', props: { Color: '#000000', Transparency: t, BlurRadius: [0, blur], Offset: [0, 0, 0, y] } })
const row = (gap: number, more: Props = {}): Said1 => ({ class: 'UIListLayout', props: { Padding: [0, gap], FillDirection: 'Horizontal', VerticalAlignment: 'Center', SortOrder: 'LayoutOrder', ...more } })
const col = (gap: number, more: Props = {}): Said1 => ({ class: 'UIListLayout', props: { Padding: [0, gap], SortOrder: 'LayoutOrder', ...more } })
const box = (name: string, props: Props, children: Said1[] = [], more: Partial<Said1> = {}): Said1 => ({ class: 'Frame', name, props: { BackgroundTransparency: 'BackgroundColor3' in props ? 0 : 1, ...props }, children, ...more })
const pic = (name: string, Image: string, props: Props, more: Partial<Said1> = {}): Said1 => ({ class: 'ImageLabel', name, props: { Image, BackgroundTransparency: 1, ScaleType: 'Fit', ...props }, ...more })
/** What a window, a card or a button is drawn on: one of the frames, under everything else in it. */
const base = (frame: string, SliceScale: number, kids: Said1[] = [], props: Props = {}, more: Partial<Said1> = {}): Said1 => ({ class: 'ImageLabel', name: 'Base', props: { Size: [1, 0, 1, 0], BackgroundTransparency: 1, ...FRAMES[frame], SliceScale, ...props }, children: kids, ...more })
/** A picture has no shadow of its own, so something behind it casts one. */
const shade = (inset: number, r: number, ...kids: Said1[]): Said1 => box('Shadow', { Position: [0, inset, 0, inset], Size: [1, -2 * inset, 1, -2 * inset], BackgroundColor3: '#000000' }, [C(r), ...kids])
/** Where an effect comes from. What is after it in the list is drawn over it. */
const spot = (name: string, props: Props, more: Partial<Said1> = {}): Said1 => box(name, { AnchorPoint: [0.5, 0.5], ...props }, [], more)
/** A picture with words after it, in the middle. */
const both = (image: string, size: number, label: Said1, gap = 6, tint: Props = {}): Said1 => box('Row', { Size: [1, 0, 1, 0] }, [row(gap, { HorizontalAlignment: 'Center' }), pic('Icon', image, { Size: [0, size, 0, size], LayoutOrder: 0, ...tint }), { ...label, props: { ...label.props, LayoutOrder: 1, Size: [0, 0, 1, 0], AutomaticSize: 'X' } }])
const say = (name: string, Text: string, props: Props, children?: Said1[], more: Partial<Said1> = {}): Said1 => ({ class: 'TextLabel', name, props: { Text, BackgroundTransparency: 1, TextColor3: '#ffffff', ...props }, ...(children ? { children } : {}), ...more })
const world = (image: string, sky: [string, string], Position: Value = [0.5, 0, 0.5, 0], Size: Value = [1, 0, 1, 0]): Said => ({ op: 'add', node: { class: 'ScreenGui', name: 'World', props: { DisplayOrder: -10, ScreenInsets: 'None', ResetOnSpawn: false }, children: [box('Sky', { Size: [1, 0, 1, 0], BackgroundColor3: '#ffffff' }, [fade(...sky), pic('View', image, { AnchorPoint: [0.5, 0.5], Position, Size, ScaleType: 'Crop' })])] } })
const big = (Scale: number): Said1 => ({ class: 'UIScale', when: { '@Big': { Scale } } })
/** Lifts under the pointer and gives when pressed. Never for the button itself: what a player can tap would shrink too, and a tap near the edge is lost. */
const lively = (hover = 1.06): Said1 => ({ class: 'UIScale', props: { Scale: 1 }, when: { ':Hover': { Scale: hover }, ':Press': { Scale: 0.95 } }, transition: { time: 0.18, style: 'Back', when: { ':Press': { time: 0.06 } } } })
/** A button that stays as it is for taps, with a face in it that moves and has the looks. */
const press = (name: string, props: Props, look: Props, kids: Said1[], more: Partial<Said1> = {}, face: Partial<Said1> = {}): Said1 => ({ class: 'TextButton', name, props: { Text: '', BackgroundTransparency: 1, AutoButtonColor: false, ...props }, ...more, children: [box('Face', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [1, 0, 1, 0], ...look }, kids, face)] })
const queries: Said[] = [{ op: 'query', name: 'Narrow', MaxSize: [600, 0] }, { op: 'query', name: 'Big', MinSize: [1100, 680] }]
const texture = (name: string) => LOCAL + library.add(name, readFileSync(new URL(`../src/particles/${name}.png`, import.meta.url))).id
const save = (name: string, said: Said[]) => writeFileSync(join(out, `${name}.rbxui.json`), JSON.stringify(edits(parse({ version: 1, screens: [] }), [...queries, ...said], undefined, texture).doc, null, 1))

// Pets: chunky, bright, by rarity.
{
  const F = { family: 'FredokaOne', weight: 400 }, INK = '#2a1259', ink = (n = 2.5): Said1 => ({ class: 'UIStroke', props: { Color: INK, Thickness: n, LineJoinMode: 'Round' } })
  const RARE: Record<string, [string, string]> = { Common: ['#8fe886', '#36b254'], Rare: ['#7fd4ff', '#2b80ff'], Epic: ['#d3a5ff', '#8a3dfb'], Legendary: ['#ffe57d', '#ff9f1a'] }
  const all: [string, keyof typeof RARE & string, number, number, number][] = [['Corgi', 'Legendary', 24, 92, 64], ['Dragon', 'Epic', 18, 71, 83], ['Axolotl', 'Rare', 12, 48, 57], ['Kitten', 'Epic', 16, 66, 78], ['Penguin', 'Common', 7, 35, 22], ['Red panda', 'Rare', 11, 54, 41]]
  const id = (n: string) => n.replace(' ', '')
  const meter = (name: string, y: number, color: [string, string]): Said1 => box(name, { Position: [0, 0, 0, y], Size: [1, 0, 0, 20] }, [
    pic('Icon', PI[name === 'Speed' ? 'Bolt' : 'Clover']!, { AnchorPoint: [0, 0.5], Position: [0, -4, 0.5, 0], Size: [0, 22, 0, 22] }), say('Label', name, { Position: [0, 22, 0, 0], Size: [0, 46, 1, 0], FontFace: F, TextSize: 15, TextXAlignment: 'Left', TextColor3: '#cdbcff' }),
    box('Track', { AnchorPoint: [0, 0.5], Position: [0, 70, 0.5, 0], Size: [1, -100, 0, 12], BackgroundColor3: '#1d0c47' }, [ROUND, box('Fill', { Size: [0.5, 0, 1, 0], BackgroundColor3: '#ffffff' }, [ROUND, fade(...color)])]),
    say('Value', '50', { AnchorPoint: [1, 0], Position: [1, 0, 0, 0], Size: [0, 30, 1, 0], FontFace: F, TextSize: 15, TextXAlignment: 'Right' })])
  save('Pets', [
    { op: 'token', name: 'Ink', kind: 'Color3', value: INK }, { op: 'token', name: 'Panel', kind: 'Color3', value: '#3d1b99' },
    { op: 'add', to: 'components', node: { class: 'Frame', name: 'PetCard', props: { BackgroundTransparency: 1 }, children: [
      box('Face', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [1, 0, 1, 0], }, [lively(), base('p card', 0.32, [fade(...RARE.Common!)]),
        pic('Pet', '', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.46, 0], Size: [0, 78, 0, 78] }),
        say('Name', 'Pet', { AnchorPoint: [0.5, 1], Position: [0.5, 0, 1, -6], Size: [1, 0, 0, 20], FontFace: F, TextSize: 17 }, [ink()]),
        say('Level', '1', { Position: [0, -5, 0, -5], Size: [0, 32, 0, 26], FontFace: F, TextSize: 15, BackgroundTransparency: 0, BackgroundColor3: { token: 'Ink' } }, [ROUND])])] } },
    { op: 'add', to: 'components', node: { class: 'Frame', name: 'PetDetail', props: { Size: [1, 0, 1, 0], BackgroundTransparency: 1 }, children: [
      box('Glow', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0, 58], Size: [0, 210, 0, 210], BackgroundColor3: '#ffffff' }, [{ class: 'UIGradient', props: { Type: 'Radial', Color: [[0, '#b98bff'], [1, '#b98bff']], Transparency: [[0, 0.15], [0.55, 0.75], [1, 1]] } }]),
      pic('Pet', '', { AnchorPoint: [0.5, 0], Position: [0.5, 0, 0, 4], Size: [0, 104, 0, 104] }, { motion: { from: 'Scale', time: 0.3, style: 'Back' } }),
      say('Name', 'Pet', { Position: [0, 0, 0, 108], Size: [1, 0, 0, 28], FontFace: F, TextSize: 26 }, [ink(3)]),
      say('Rarity', 'Common', { AnchorPoint: [0.5, 0], Position: [0.5, 0, 0, 137], Size: [0, 100, 0, 22], FontFace: F, TextSize: 14, TextColor3: INK, BackgroundTransparency: 0, BackgroundColor3: '#ffffff' }, [ROUND]),
      box('Stars', { AnchorPoint: [1, 0], Position: [1, -10, 0, 10], Size: [0, 20, 0, 84] }, [col(1), ...[1, 2, 3, 4].map(i => pic(`Star${i}`, PI.Star!, { LayoutOrder: i, Size: [0, 20, 0, 20] }))]),
      box('Stats', { Position: [0, 14, 0, 165], Size: [1, -28, 0, 44] }, [meter('Speed', 0, ['#8ef0ff', '#1fb6ff']), meter('Luck', 24, ['#fff08a', '#ffb01f'])])] } },
    world(back('bg-pets'), ['#58b7ff', '#e4f6ff'], [0.5, 0, 0.56, 0], [1.24, 0, 1.24, 0]),
    { op: 'add', node: { class: 'ScreenGui', name: 'TopBar', props: { ScreenInsets: 'TopbarSafeInsets', ResetOnSpawn: false }, children: [box('Row', { Size: [1, -10, 0, 44], Position: [0, 0, 0, 7] }, [row(10, { HorizontalAlignment: 'Right' }),
      ...([['Coins', '12,480'], ['Gems', '365']] as [string, string][]).map(([n, v], i) => box(n, { LayoutOrder: i, Size: [0, i ? 92 : 122, 0, 38], BackgroundColor3: { token: 'Ink' }, BackgroundTransparency: 0.15 }, [ROUND, pic('Icon', PI[i ? 'Gem' : 'Coin']!, { AnchorPoint: [0, 0.5], Position: [0, -4, 0.5, 0], Size: [0, 42, 0, 42] }), say('Amount', v, { Position: [0, 38, 0, 0], Size: [1, -50, 1, 0], FontFace: F, TextSize: 19 })]))])] } },
    { op: 'add', node: { class: 'ScreenGui', name: 'HUD', props: { ResetOnSpawn: false }, children: [press('PetsButton', { AnchorPoint: [0, 0.5], Position: [0, 14, 0.5, 0], Size: [0, 78, 0, 78] }, {}, [lively(), base('p card', 0.3, [fade('#ffb4e1', '#ff5fae')]), pic('Icon', pets.Corgi!, { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.42, 0], Size: [0.73, 0, 0.73, 0] }), say('Label', 'Pets', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 1, -6], Size: [1, 0, 0, 22], FontFace: F, TextSize: 19 }, [ink(3)], { when: { '@Big': { Size: [1, 0, 0, 32], TextSize: 27 } } })], { interaction: { does: 'OpenClose', target: 'PetsGui' } as any, when: { '@Big': { Size: [0, 110, 0, 110] } } })] } },
    { op: 'add', node: { class: 'ScreenGui', name: 'PetsGui', props: { ResetOnSpawn: false, DisplayOrder: 5, Enabled: false }, children: [box('Window', { Active: true, AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 4], Size: [0, 620, 0, 304] }, [big(1.7), shade(8, 26, drop(12, 26, 0.45)), base('p window', 0.42, [fade('#ffffff', '#c9b6ff')]),
      pic('TitleIcon', PI.Paw!, { Position: [0, 18, 0, 11], Size: [0, 38, 0, 38] }), say('Title', 'My pets', { Position: [0, 62, 0, 8], Size: [0, 160, 0, 44], FontFace: F, TextSize: 32, TextXAlignment: 'Left' }, [ink(3.5)]),
      say('Count', '6 of 50', { Position: [0, 200, 0, 18], Size: [0, 78, 0, 26], FontFace: F, TextSize: 15, BackgroundTransparency: 0, BackgroundColor3: '#5123c9' }, [ROUND]),
      box('Grid', { Position: [0, 20, 0, 58], Size: [0, 342, 0, 230] }, [{ class: 'UIGridLayout', props: { CellSize: [0, 106, 0, 108], CellPadding: [0, 12, 0, 12], SortOrder: 'LayoutOrder' } },
        ...all.map(([n, r, lv], i): Said1 => ({ class: 'TextButton', name: id(n), props: { Text: '', LayoutOrder: i, BackgroundTransparency: 1, AutoButtonColor: false }, interaction: { does: 'Tab', target: `${id(n)}Page` } as any, children: [{ component: 'PetCard', name: 'Card', props: { Size: [1, 0, 1, 0] }, parts: { 'Base/UIGradient': { Color: [[0, RARE[r]![0]], [1, RARE[r]![1]]] }, Pet: { Image: pets[n]! }, Name: { Text: n }, Level: { Text: String(lv) } } } as unknown as Said1, ...(r === 'Legendary' ? [box('Shimmer', { Position: [0, 8, 0, 8], Size: [1, -16, 1, -16] })] : []), box('Picked', { Position: [0, -4, 0, -4], Size: [1, 8, 1, 8], Visible: false }, [C(22), line('#ffffff', 4), lively()], { when: { ':Selected': { Visible: true } } as any })] }))], { when: { '@Narrow': { Position: [0.5, -171, 0, 350] } } }),
      box('Details', { AnchorPoint: [1, 0], Position: [1, -18, 0, 18], Size: [0, 222, 0, 268], BackgroundColor3: { token: 'Panel' }, ClipsDescendants: true }, [C(20),
        spot('Cheer', { Position: [0.5, 0, 0, 60], Size: [0, 110, 0, 110] }),
        spot('Lift', { Position: [0.5, 0, 0, 70], Size: [0, 120, 0, 120] }),
        box('Pages', { Size: [1, 0, 1, 0] }, all.map(([n, r, , speed, luck], i): Said1 => ({ component: 'PetDetail', name: `${id(n)}Page`, props: { Visible: i === 0 }, parts: { Pet: { Image: pets[n]! }, Name: { Text: n }, Rarity: { Text: r, BackgroundColor3: RARE[r]![0] }, ...Object.fromEntries([1, 2, 3, 4].map(k => [`Star${k}`, k > Object.keys(RARE).indexOf(r) + 1 ? { ImageColor3: '#1d0c47', ImageTransparency: 0.55 } : {}])), 'Speed/Fill': { Size: [speed / 100, 0, 1, 0] }, 'Speed/Value': { Text: String(speed) }, 'Luck/Fill': { Size: [luck / 100, 0, 1, 0] }, 'Luck/Value': { Text: String(luck) } } } as unknown as Said1))),
        press('Equip', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 1, -30], Size: [1, -28, 0, 46] }, {}, [base('p button', 0.28, [fade('#ffffff', '#c4e6c0')]), both(PI.Paw!, 28, say('Label', 'Equip', { FontFace: F, TextSize: 23 }, [ink(2.5)])), lively(1.04)])], { when: { '@Narrow': { AnchorPoint: [0.5, 0], Position: [0.5, 0, 0, 66], Size: [1, -36, 0, 268] } } }),
      press('Close', { AnchorPoint: [0.5, 0.5], Position: [1, -8, 0, 8], Size: [0, 46, 0, 46] }, { BackgroundColor3: '#ffffff' }, [ROUND, fade('#ff8a8a', '#e8323c'), line({ token: 'Ink' }, 3.5), say('Label', 'X', { Size: [1, 0, 1, 0], FontFace: F, TextSize: 23 }, [ink(2.5)]), lively()], { interaction: { does: 'Close', target: 'PetsGui' } as any })],
      { when: { '@Narrow': { Size: [0, 374, 0, 600] } }, motion: { from: 'Scale', time: 0.32, style: 'Back', close: { from: 'Scale', time: 0.14 } } })] } },
    { op: 'particles', in: 'Corgi/Shimmer', preset: 'Sparkles' },
    { op: 'particles', in: 'Details/Lift', preset: 'Level up', on: 'Press', button: 'Details/Equip', scale: 0.62 },
    { op: 'particles', in: 'Details/Cheer', preset: 'Hearts', on: 'Press', button: 'Details/Equip', count: 14, delay: 0.1 },
  ])
}

// Loadout: thin lines and glass, over the whole screen.
{
  const R = (weight = 600) => ({ family: 'Rajdhani', weight }), CY = '#5ce9ff', OR = '#ff9b3d'
  const items: [string, string, string, number, number, number][] = [['Drone', 'Scout drone', 'Finds hidden crates nearby', 40, 85, 62], ['Shield', 'Halo shield', 'Blocks three hits, then recharges', 95, 30, 48], ['Jetpack', 'Twin jetpack', 'Hold jump to fly for four seconds', 35, 92, 70], ['Helmet', 'Scan visor', 'Marks rivals through walls', 58, 44, 88], ['Grapple', 'Grapple hook', 'Pulls you to any ledge', 28, 96, 54], ['Core', 'Power core', 'Every ability recharges faster', 50, 62, 97]]
  const glass = (name: string, props: Props, kids: Said1[], more: Partial<Said1> = {}): Said1 => box(name, { BackgroundColor3: '#071322', BackgroundTransparency: 0.22, ...props }, [C(6), line(CY, 1.5, { Transparency: 0.55 }), ...kids], more)
  /** Light around an edge: a shadow with a color that is not moved. */
  const glow = (Color: Value, blur: number, Transparency: number, more: Partial<Said1> = {}): Said1 => ({ class: 'UIShadow', props: { Color, Transparency, BlurRadius: [0, blur], Offset: [0, 0, 0, 0], Spread: [0, blur / 4, 0, blur / 4] }, ...more })
  const stat = (name: string, i: number): Said1 => box(name, { LayoutOrder: i, Size: [1, 0, 0, 27] }, [pic('Icon', HI[name]!, { Position: [0, 0, 0, 1], Size: [0, 16, 0, 16], ImageColor3: { token: 'Cyan' } }), say('Label', name, { Position: [0, 23, 0, 0], Size: [1, -23, 0, 18], FontFace: R(), TextSize: 16, TextXAlignment: 'Left', TextColor3: '#a9c6d8' }), say('Value', '50', { Size: [1, 0, 0, 18], FontFace: R(700), TextSize: 17, TextXAlignment: 'Right' }),
    box('Track', { Position: [0, 0, 0, 20], Size: [1, 0, 0, 5], BackgroundColor3: '#1c3447' }, [box('Fill', { Size: [0.5, 0, 1, 0], BackgroundColor3: '#ffffff' }, [fade('#1f9bd1', CY, 0), glow(CY, 10, 0.25)])])])
  save('Loadout', [
    { op: 'token', name: 'Cyan', kind: 'Color3', value: CY }, { op: 'token', name: 'Orange', kind: 'Color3', value: OR },
    { op: 'add', to: 'components', node: { class: 'Frame', name: 'ItemPage', props: { Size: [1, 0, 1, 0], BackgroundTransparency: 1 }, children: [
      box('Stage', { Position: [0, 0, 0, 0], Size: [1, -290, 1, -78] }, [
        box('Glow', { AnchorPoint: [0.5, 0.5], Position: [0.61, 0, 0.5, 0], Size: [0, 320, 0, 320], BackgroundColor3: '#ffffff' }, [{ class: 'UIGradient', props: { Type: 'Radial', Color: [[0, CY], [1, CY]], Transparency: [[0, 0.45], [0.5, 0.85], [1, 1]] } }]),
        spot('Arrive', { Position: [0.61, 0, 0.5, 0], Size: [0, 200, 0, 200] }), spot('Charge', { Position: [0.61, 0, 0.5, 0], Size: [0, 200, 0, 200] }), spot('Air', { Position: [0.61, 0, 0.5, 0], Size: [0, 300, 0.9, 0] }),
        pic('Item', '', { AnchorPoint: [0.5, 0.5], Position: [0.61, 0, 0.5, 0], Size: [0, 214, 0.92, 0] }, { motion: { from: 'Scale', time: 0.28, style: 'Quint' } })], { when: { '@Narrow': { Position: [0, 0, 0, 40], Size: [1, 0, 0, 246] } } }),
      ({ class: 'ImageLabel', name: 'Panel', props: { ...FRAMES['l panel'], SliceScale: 0.3, ImageTransparency: 0.06, BackgroundTransparency: 1, AnchorPoint: [1, 0], Position: [1, 0, 0, 0], Size: [0, 270, 1, -78] }, children: [{ class: 'UIPadding', props: { PaddingLeft: [0, 18], PaddingRight: [0, 18], PaddingTop: [0, 8], PaddingBottom: [0, 12] } },
        say('Name', 'Item', { Size: [1, 0, 0, 34], FontFace: R(700), TextSize: 32, TextXAlignment: 'Left' }), say('About', 'What it does', { Position: [0, 0, 0, 34], Size: [1, 0, 0, 20], FontFace: R(500), TextSize: 16, TextXAlignment: 'Left', TextColor3: OR }),
        box('Stats', { Position: [0, 0, 0, 58], Size: [1, 0, 0, 91] }, [col(5), stat('Armor', 0), stat('Speed', 1), stat('Energy', 2)]),
        { class: 'TextButton', name: 'Equip', props: { Text: '', AnchorPoint: [0.5, 1], Position: [0.5, 0, 1, 0], Size: [1, 0, 0, 40], BackgroundTransparency: 1, AutoButtonColor: false }, children: [
          shade(5, 4, glow({ token: 'Orange' }, 20, 0.25, { when: { ':Hover': { Transparency: 0 }, ':Press': { Transparency: 0.7 } } })), base('l button', 0.24, [fade('#fff1d6', '#ffb27a')], {}, { when: { ':Press': { ImageColor3: '#c98a5a' } }, transition: { time: 0.12 } }),
          both(HI.Check!, 20, say('Label', 'Equip', { FontFace: R(700), TextSize: 22, TextColor3: '#1a0d00' }), 9, { ImageColor3: '#1a0d00' })] }], when: { '@Narrow': { AnchorPoint: [0, 0], Position: [0, 0, 0, 296], Size: [1, 0, 0, 236] }, '@Big': { AnchorPoint: [1, 0.5], Position: [1, 0, 0.5, -39], Size: [0, 290, 0, 260] } }, motion: { from: 'Right', time: 0.3, style: 'Quint' } }) as Said1,
    ] } },
    world(back('bg-gear'), ['#050b18', '#0c1c33']),
    { op: 'add', node: { class: 'ScreenGui', name: 'LoadoutGui', props: { ResetOnSpawn: false }, children: [box('Root', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [1, -28, 1, -14] }, [big(1.6),
      box('Pages', { Size: [1, 0, 1, 0] }, items.map(([k, n, about, ...v], i): Said1 => ({ component: 'ItemPage', name: `${k}Page`, props: { Visible: i === 2 }, parts: { Item: { Image: gear[k]! }, Name: { Text: n }, About: { Text: about }, ...Object.fromEntries(['Armor', 'Speed', 'Energy'].flatMap((s, j) => [[`${s}/Fill`, { Size: [v[j]! / 100, 0, 1, 0] }], [`${s}/Value`, { Text: String(v[j]) }]])) } } as unknown as Said1))),
      box('Heading', { Size: [0, 240, 0, 48] }, [pic('Mark', HI.Hex!, { Position: [0, 0, 0, 4], Size: [0, 38, 0, 38], ImageColor3: { token: 'Orange' } }), say('Title', 'Loadout', { Position: [0, 44, 0, 0], Size: [1, -44, 0, 44], FontFace: R(700), TextSize: 33, TextXAlignment: 'Left' })]),
      box('Slots', { AnchorPoint: [0.5, 1], Position: [0.5, 0, 1, 0], Size: [1, -230, 0, 66] }, [row(10, { HorizontalFlex: 'Fill' } as Props), ...items.map(([k], i): Said1 => ({ class: 'TextButton', name: k, props: { Text: '', LayoutOrder: i, Size: [0, 40, 1, 0], BackgroundTransparency: 1, AutoButtonColor: false }, interaction: { does: 'Tab', target: `${k}Page` } as any, children: [shade(5, 4, glow(CY, 20, 1, { when: { ':Hover': { Transparency: 0.65 }, ':Selected': { Transparency: 0 } } })), base('l slot', 0.17, [], { ImageColor3: '#a9b8c8' }, { when: { ':Hover': { ImageColor3: '#ffffff' }, ':Selected': { ImageColor3: '#ffffff' } }, transition: { time: 0.12 } }), box('Lit', { Position: [0, 7, 0, 7], Size: [1, -14, 1, -14], BackgroundColor3: '#ffffff', BackgroundTransparency: 1 }, [{ class: 'UIGradient', props: { Type: 'Radial', Color: [[0, '#4ce6ff'], [1, '#0d5f86']], Transparency: [[0, 0.35], [1, 0.75]] } }], { when: { ':Selected': { BackgroundTransparency: 0 } }, transition: { time: 0.12 } }), pic('Icon', gear[k]!, { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [1, -14, 1, -14] })] }))], { when: { '@Narrow': { Position: [0.5, 0, 0, 608], Size: [1, 0, 0, 62] }, '@Big': { Size: [1, 0, 0, 66] } } }),
    ], { when: { '@Big': { Size: [0.6, 0, 0.6, 0] } } })] } },
    { op: 'particles', in: 'ItemPage/Stage/Arrive', preset: 'Arcane burst', on: 'Open', color: '#38d6ff', scale: 0.95 },
    { op: 'particles', in: 'ItemPage/Stage/Air', preset: 'Magic', props: { Color: [[0, '#d9fbff'], [1, '#2bb6ff']] } },
    { op: 'particles', in: 'ItemPage/Stage/Charge', preset: 'Thunder strike', on: 'Press', button: 'ItemPage/Panel/Equip', scale: 1.15 },
  ])
}

// Quest complete: carved gold on dark wood, and the rewards come in one after another.
{
  const T = { family: 'Playfair Display', weight: 800 }, B = (weight = 600) => ({ family: 'Lora', weight }), GOLD = '#f3c969', gold = (n: number): Said1 => ({ class: 'UIStroke', props: { Color: '#ffffff', Thickness: n, ApplyStrokeMode: 'Border' }, children: [fade('#ffe9a8', '#a8702a')] })
  const loot: [string, string, string, string, number][] = [['Amulet', 'Tide amulet', 'Epic', '#b679ff', 0.3], ['Sword', 'Emerald blade', 'Legendary', GOLD, 0.72], ['Potion', 'Ember tonic', 'x 3', '#ff8a4c', 0.44]]
  save('Quest complete', [
    { op: 'token', name: 'Gold', kind: 'Color3', value: GOLD }, { op: 'token', name: 'Parchment', kind: 'Color3', value: '#f4e6c4' },
    { op: 'add', to: 'components', node: { class: 'Frame', name: 'Reward', props: { Size: [0, 150, 0, 148], BackgroundTransparency: 1 }, children: [shade(4, 10, drop(5, 12, 0.5)), base('q card', 0.32, [fade('#ffffff', '#b9c4b4')]),
      box('Glow', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0, 58], Size: [0, 150, 0, 150], BackgroundColor3: '#ffffff' }, [{ class: 'UIGradient', props: { Type: 'Radial', Color: [[0, GOLD], [1, GOLD]], Transparency: [[0, 0.35], [0.55, 0.85], [1, 1]] } }]),
      pic('Item', '', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0, 56], Size: [0, 96, 0, 96] }),
      say('Name', 'Item', { Position: [0, 0, 0, 104], Size: [1, 0, 0, 22], FontFace: B(700), TextSize: 17, TextColor3: { token: 'Parchment' } }), pic('Mark', RI.Jewel!, { AnchorPoint: [0.5, 0.5], Position: [0, 20, 0, 20], Size: [0, 28, 0, 28] }), say('Kind', 'Epic', { Position: [0, 0, 0, 124], Size: [1, 0, 0, 18], FontFace: B(500), TextSize: 14, TextColor3: { token: 'Gold' } })] } },
    world(back('bg-relics'), ['#0c1d16', '#20352a']),
    { op: 'add', node: { class: 'ScreenGui', name: 'HUD', props: { ResetOnSpawn: false }, children: [press('Finish', { AnchorPoint: [0.5, 1], Position: [0.5, 0, 1, -18], Size: [0, 190, 0, 50] }, {}, [base('q card', 0.24), say('Label', 'Finish quest', { Size: [1, 0, 1, 0], FontFace: B(700), TextSize: 20, TextColor3: { token: 'Gold' } }, undefined, { when: { '@Big': { TextSize: 29 } } }), lively()], { interaction: { does: 'Open', target: 'QuestGui' } as any, when: { '@Big': { Size: [0, 280, 0, 74] } } })] } },
    { op: 'add', node: { class: 'ScreenGui', name: 'QuestGui', props: { ResetOnSpawn: false, DisplayOrder: 5, Enabled: false }, children: [
      box('Dim', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [1, 400, 1, 400], BackgroundColor3: '#04100b', BackgroundTransparency: 0.4 }, [], { motion: { from: 'Fade', time: 0.25 } }),
      box('Window', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 13], Size: [0, 560, 0, 274] }, [big(1.75), shade(6, 10, drop(14, 32, 0.3)), base('q frame', 0.42, [fade('#ffffff', '#c7b7a4')]),
        say('Banner', '', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0, 0], Size: [0, 326, 0, 54], BackgroundTransparency: 0, BackgroundColor3: '#8f2430' }, [C(10), gold(2.5), box('Crest', { Size: [1, 0, 1, 0] }, [row(12, { HorizontalAlignment: 'Center' }), pic('Left', RI.Laurel!, { LayoutOrder: 0, Size: [0, 38, 0, 38] }), say('Label', 'Quest complete', { LayoutOrder: 1, Size: [0, 0, 1, 0], AutomaticSize: 'X', FontFace: T, TextSize: 30, TextColor3: '#fff3cf' }), pic('Right', RI.Laurel!, { LayoutOrder: 2, Size: [0, 38, 0, 38] })])], { motion: { from: 'Scale', time: 0.35, style: 'Back', delay: 0.1 } }),
        box('Story', { Position: [0, 0, 0, 31], Size: [1, 0, 0, 24] }, [both(RI.Temple!, 24, say('Label', 'The Sunken Temple is yours', { FontFace: B(500), TextSize: 17, TextColor3: { token: 'Parchment' } }), 8)]),
        box('Loot', { AnchorPoint: [0.5, 0], Position: [0.5, 0, 0, 62], Size: [1, -40, 0, 148] }, [row(18, { HorizontalAlignment: 'Center' }), ...loot.map(([k, n, r, light, delay], i): Said1 => box(k, { LayoutOrder: i, Size: [0, 150, 0, 148] }, [spot('Light', { Position: [0.5, 0, 0.5, 0], Size: [1, 0, 1, 0] }), { component: 'Reward', name: 'Card', motion: { from: 'Pop', time: 0.45, style: 'Back', delay }, parts: { 'Glow/UIGradient': { Color: [[0, light], [1, light]] }, Item: { Image: relics[k]! }, Name: { Text: n }, Kind: { Text: r }, Mark: { Image: RI[k === 'Sword' ? 'Crown' : k === 'Potion' ? 'Flask' : 'Jewel']! } } } as unknown as Said1]))], { when: { '@Narrow': { Size: [1, -40, 0, 480] } } }),
        press('Collect', { AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 1, -30], Size: [0, 200, 0, 46] }, {}, [base('q button', 0.36, [fade('#fff6d8', '#f0b45a')]), both(RI.Chest!, 32, say('Label', 'Collect', { FontFace: B(700), TextSize: 21, TextColor3: '#3a2208' }), 10), lively(1.05)], { interaction: { does: 'Close', target: 'QuestGui' } as any })],
        { motion: { from: 'Scale', time: 0.35, style: 'Back', close: { from: 'Scale', time: 0.15 } }, when: { '@Narrow': { Size: [0, 352, 0, 608] } } })] } },
    { op: 'add', in: 'HUD', node: spot('Payout', { Position: [0.5, 0, 0.72, 0], Size: [0, 200, 0, 60] }) },
    { op: 'particles', in: 'Loot/Amulet/Light', preset: 'Arcane burst', on: 'Open', scale: 0.85 },
    { op: 'particles', in: 'Loot/Sword/Light', preset: 'Legendary reveal', on: 'Open', scale: 1, delay: 0.7 },
    { op: 'particles', in: 'HUD/Payout', preset: 'Jackpot', on: 'Press', button: 'Window/Collect', scale: 1.4, delay: 0.1 },
    { op: 'set', id: 'Loot/UIListLayout', when: '@Narrow', props: { FillDirection: 'Vertical', HorizontalAlignment: 'Center' } },
  ])
}
