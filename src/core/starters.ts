// The examples a new person can start from. Made with the same edits an agent uses, out of Roblox instances only: no
// images, so they look right before anything is uploaded. Every button in them does something in Play.

import { edits, type Said, type Said1 } from './agent.ts'
import { parse, type Doc } from './edits.ts'
import type { Props } from './model.ts'

const TITLE = { family: 'FredokaOne', weight: 400 }, INK = '#1b2440', T = (name: string) => ({ token: name })
const corner = (r: number): Said1 => ({ class: 'UICorner', props: { CornerRadius: [0, r] } }), round: Said1 = { class: 'UICorner', props: { CornerRadius: [0.5, 0] } }
const stroke = (n = 3, color: any = T('Ink')): Said1 => ({ class: 'UIStroke', props: { Color: color, Thickness: n, ApplyStrokeMode: 'Border' } })
const pad = (n: number): Said1 => ({ class: 'UIPadding', props: { PaddingLeft: [0, n], PaddingRight: [0, n], PaddingTop: [0, n], PaddingBottom: [0, n] } })
const list = (gap: number, more: Props = {}): Said1 => ({ class: 'UIListLayout', props: { Padding: [0, gap], ...more } })
const words = (name: string, Text: string, more: Props = {}, children?: Said1[]): Said1 => ({ class: 'TextLabel', name, props: { Text, BackgroundTransparency: 1, FontFace: TITLE, TextSize: 20, TextColor3: T('Ink'), ...more }, ...(children ? { children } : {}) })
const group = (name: string, props: Props, children: Said1[], more: Partial<Said1> = {}): Said1 => ({ class: 'Frame', name, props: { BackgroundTransparency: 1, ...props }, children, ...more })
const push = (name: string, Text: string, style: string, props: Props, more: Partial<Said1> = {}): Said1 => ({ class: 'TextButton', name, styles: [style], props: { Text, ...props }, ...more })
/** One color, darker for a press. */
const looks = (name: string, color: string, hover: string, press: string): Said => ({ op: 'add', to: 'styles', node: { class: 'TextButton', name, props: { BackgroundColor3: color, TextColor3: '#ffffff', FontFace: TITLE, TextSize: 20 }, when: { ':Hover': { BackgroundColor3: hover }, ':Press': { BackgroundColor3: press }, ':Selected': { BackgroundColor3: press } }, transition: { time: 0.15, when: { ':Press': { time: 0.04 } } }, children: [corner(14), stroke()] } })

const base: Said[] = [
  { op: 'token', name: 'Ink', kind: 'Color3', value: INK }, { op: 'token', name: 'Paper', kind: 'Color3', value: '#fff5e1' }, { op: 'token', name: 'Card', kind: 'Color3', value: '#ffe3b0' }, { op: 'token', name: 'Gold', kind: 'Color3', value: '#ffc53d' },
  { op: 'query', name: 'Narrow', MaxSize: [600, 0] }, { op: 'query', name: 'Big', MinSize: [1200, 700] }, { op: 'query', name: 'TopNarrow', MaxSize: [400, 0] },
  looks('Blue', '#3d6bff', '#5b83ff', '#2b51d0'), looks('Green', '#2fa84f', '#3dbd5f', '#22823b'), looks('Red', '#e5484d', '#f2636a', '#bd3338'), looks('Orange', '#ee7b1a', '#fb9038', '#c56210'),
]
const big = (n = 1.4): Said1 => ({ class: 'UIScale', when: { '@Big': { Scale: n } } })
const coin = (name: string, size: number, color: string): Said1 => ({ class: 'Frame', name, props: { Size: [0, size, 0, size], BackgroundColor3: color }, children: [round, stroke(2)] })
const pill = (name: string, amount: string, color: string): Said1 => ({
  class: 'Frame', name, props: { Size: [0, 104, 0, 40], BackgroundColor3: '#12151c', BackgroundTransparency: 0.25 },
  children: [round, list(8, { FillDirection: 'Horizontal', VerticalAlignment: 'Center', HorizontalAlignment: 'Center' }), coin('Icon', 22, color), words('Amount', amount, { Size: [0, 0, 0, 24], AutomaticSize: 'X', TextColor3: '#ffffff' })],
})
const topbar = (pills: Said1[]): Said => ({ op: 'add', node: { class: 'ScreenGui', name: 'TopBar', props: { ScreenInsets: 'TopbarSafeInsets', ResetOnSpawn: false }, children: [group('Row', { Size: [1, -12, 0, 44], Position: [0, 0, 0, 12] }, [list(8, { FillDirection: 'Horizontal', HorizontalAlignment: 'Right', VerticalAlignment: 'Center' }), ...pills])] } })
/** A window in the middle, which starts closed: a dim backdrop that closes it, a title and a close button. */
const window_ = (name: string, title: string, size: [number, number], narrow: [number, number], children: Said1[]): Said => ({ op: 'add', node: { class: 'ScreenGui', name: `${name}Gui`, props: { DisplayOrder: 10, ResetOnSpawn: false, Enabled: false }, children: [
  { class: 'TextButton', name: 'Backdrop', props: { Text: '', AutoButtonColor: false, Selectable: false, BackgroundColor3: '#0b0f1c', BackgroundTransparency: 0.45, AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [1, 400, 1, 400] }, interaction: { does: 'Close', target: `${name}Gui` } as any },
  { class: 'Frame', name, props: { Active: true, AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], Size: [0, size[0], 0, size[1]], BackgroundColor3: T('Paper') }, when: { '@Narrow': { Size: [0, narrow[0], 0, narrow[1]] } }, motion: { from: 'Scale', time: 0.22, style: 'Back', close: { from: 'Scale', time: 0.12 } },
    children: [corner(22), stroke(4), big(1.7), words('Title', title, { Position: [0, 20, 0, 12], Size: [1, -90, 0, 44], TextSize: 30, TextXAlignment: 'Left' }), push('Close', 'X', 'Red', { AnchorPoint: [1, 0], Position: [1, -12, 0, 12], Size: [0, 44, 0, 44] }, { interaction: { does: 'Close', target: `${name}Gui` } as any }), ...children] },
] } })
const opens = (target: string) => ({ interaction: { does: 'OpenClose', target } as any })
const make = (said: Said[]): Doc => edits(parse({ version: 1, screens: [] }), [...base, ...said]).doc

function hud(): Doc {
  const row = (name: string, say: string, kid: Said1): Said1 => group(name, { Size: [1, 0, 0, 48] }, [words('Label', say, { Size: [0, 130, 1, 0], TextXAlignment: 'Left' }), kid])
  const toggle = (value: boolean): Said1 => ({ class: 'TextButton', name: 'Toggle', props: { Text: '', AnchorPoint: [1, 0.5], Position: [1, 0, 0.5, 0], Size: [0, 76, 0, 44], BackgroundColor3: '#b9b3a6' }, when: { ':Selected': { BackgroundColor3: '#2fa84f' } }, transition: { time: 0.15 }, interaction: { does: 'Switch', value } as any, children: [round, stroke(),
    { class: 'Frame', name: 'Knob', props: { AnchorPoint: [0.5, 0.5], Position: [0, 22, 0.5, 0], Size: [0, 32, 0, 32], BackgroundColor3: '#ffffff' }, when: { ':Selected': { Position: [1, -22, 0.5, 0] } }, transition: { time: 0.15 }, children: [round, stroke(2)] }] })
  const slider: Said1 = group('Slider', { AnchorPoint: [1, 0.5], Position: [1, -8, 0.5, 0], Size: [1, -150, 0, 14], BackgroundTransparency: 0, BackgroundColor3: '#b9b3a6' }, [round, stroke(2),
    { class: 'Frame', name: 'Fill', props: { Size: [0.6, 0, 1, 0], BackgroundColor3: '#3d6bff' }, children: [round] }, { class: 'Frame', name: 'Knob', props: { AnchorPoint: [0.5, 0.5], Position: [0.6, 0, 0.5, 0], Size: [0, 30, 0, 30], BackgroundColor3: '#ffffff' }, children: [round, stroke()] }], { interaction: { does: 'Slider', value: 60 } as any })
  const quest = (name: string, say: string): Said1 => words(name, say, { Size: [1, 0, 0, 20], TextSize: 15, TextColor3: '#ffffff', TextXAlignment: 'Left' })
  return make([
    topbar([pill('Coins', '1,250', '#ffc53d'), pill('Gems', '48', '#37d0c6')]),
    { op: 'add', node: { class: 'ScreenGui', name: 'HUD', props: { ResetOnSpawn: false }, children: [
      group('Menu', { Position: [0, 14, 0, 14], Size: [0, 128, 0, 160] }, [list(8), big(), push('BagButton', 'Bag', 'Orange', { Size: [0, 128, 0, 48] }, opens('BagGui')), push('QuestsButton', 'Quests', 'Green', { Size: [0, 128, 0, 48] }, opens('Quests')), push('SettingsButton', 'Settings', 'Blue', { Size: [0, 128, 0, 48] }, opens('SettingsGui'))]),
      { class: 'Frame', name: 'Quests', props: { AnchorPoint: [1, 0], Position: [1, -14, 0, 14], Size: [0, 184, 0, 94], BackgroundColor3: '#12151c', BackgroundTransparency: 0.35 }, motion: { from: 'Right', time: 0.2 }, children: [corner(14), pad(12), list(4), big(1.3), words('Heading', 'Quests', { Size: [1, 0, 0, 22], TextSize: 18, TextColor3: T('Gold'), TextXAlignment: 'Left' }), quest('Quest1', 'Find 3 shells  1/3'), quest('Quest2', 'Win a race  0/1')] },
      group('Level', { AnchorPoint: [0.5, 1], Position: [0.5, 0, 1, -14], Size: [0, 240, 0, 44] }, [big(), words('Name', 'Level 12', { Size: [1, 0, 0, 22], TextSize: 18, TextColor3: '#ffffff' }, [{ class: 'UIStroke', props: { Color: INK, Thickness: 2 } }]),
        { class: 'Frame', name: 'Bar', props: { Position: [0, 0, 0, 26], Size: [1, 0, 0, 16], BackgroundColor3: '#12151c' }, children: [round, stroke(2), { class: 'Frame', name: 'Fill', props: { Size: [0.64, 0, 1, 0], BackgroundColor3: '#37d0c6' }, children: [round] }] }], { when: { '@Narrow': { Position: [0.5, 0, 1, -116] } } }),
    ] } },
    window_('Settings', 'Settings', [440, 250], [370, 250], [group('Rows', { Position: [0, 24, 0, 74], Size: [1, -48, 0, 160] }, [list(6), row('Music', 'Music', slider), row('Sounds', 'Sounds', toggle(true)), row('Shadows', 'Shadows', toggle(false))])]),
    window_('Bag', 'Bag', [440, 260], [370, 260], [group('Slots', { Position: [0, 22, 0, 72], Size: [1, -44, 1, -90] }, [{ class: 'UIGridLayout', props: { CellSize: [0, 72, 0, 72], CellPadding: [0, 10, 0, 10], HorizontalAlignment: 'Center' } },
      ...['#ffc53d', '#37d0c6', '#e5484d', '', '', '', '', ''].map((c, i): Said1 => ({ class: 'Frame', name: `Slot${i + 1}`, props: { BackgroundColor3: T('Card') }, children: [corner(14), stroke(2), ...(c ? [{ ...coin('Item', 34, c), props: { ...coin('Item', 34, c).props, AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0] } } as Said1] : [])] }))])]),
    { op: 'collapse', id: 'Menu', query: 'Narrow' }, { op: 'hint', id: 'BagButton', key: 'ButtonY' }, { op: 'hint', id: 'SettingsButton', key: 'ButtonX' }, { op: 'hint', id: 'Settings/Close', key: 'ButtonB' }, { op: 'hint', id: 'Bag/Close', key: 'ButtonB' },
  ])
}

function shop(): Doc {
  const page = (name: string, on: boolean, items: [string, string, string, string][]): Said1 => group(name, { Visible: on, Position: [0, 18, 0, 122], Size: [1, -36, 1, -138] }, [list(12, { FillDirection: 'Horizontal', HorizontalAlignment: 'Center' }),
    ...items.map(([id, say, price, color]): Said1 => ({ component: 'ItemCard', name: id, parts: { Item: { BackgroundColor3: color, ...(name === 'BoostsPage' ? { Size: [0, 56, 0, 56], Position: [0.5, 0, 0, 18] } : {}) }, Label: { Text: say }, Buy: { Text: price } } } as unknown as Said1))])
  const tab = (name: string, say: string, target: string): Said1 => push(name, say, 'Tab', { Size: [0, 116, 0, 44] }, { interaction: { does: 'Tab', target } as any })
  return make([
    { op: 'add', to: 'styles', node: { class: 'TextButton', name: 'Tab', props: { BackgroundColor3: T('Card'), TextColor3: T('Ink'), FontFace: TITLE, TextSize: 20 }, when: { ':Hover': { BackgroundColor3: '#ffd68a' }, ':Selected': { BackgroundColor3: T('Gold') } }, transition: { time: 0.12 }, children: [corner(14), stroke()] } },
    { op: 'add', to: 'components', node: { class: 'Frame', name: 'ItemCard', props: { Size: [0, 146, 0, 170], BackgroundColor3: T('Card') }, when: { '@Narrow': { Size: [0, 104, 0, 170] } }, children: [corner(16), stroke(),
      { class: 'Frame', name: 'Item', props: { AnchorPoint: [0.5, 0], Position: [0.5, 0, 0, 14], Size: [0, 50, 0, 64], BackgroundColor3: '#ff8fab' }, children: [round, stroke(), { class: 'UIGradient', props: { Color: [[0, '#ffffff'], [1, '#c9c9d6']], Rotation: 90 } }] },
      words('Label', 'Egg', { Position: [0, 4, 0, 84], Size: [1, -8, 0, 24], TextSize: 17 }), push('Buy', '100', 'Green', { AnchorPoint: [0.5, 1], Position: [0.5, 0, 1, -10], Size: [1, -20, 0, 44] })] } },
    topbar([pill('Coins', '1,250', '#ffc53d')]),
    { op: 'add', node: { class: 'ScreenGui', name: 'HUD', props: { ResetOnSpawn: false }, children: [push('ShopButton', 'Shop', 'Orange', { Position: [0, 14, 0, 14], Size: [0, 128, 0, 52] }, { ...opens('ShopGui'), children: [big()] })] } },
    window_('Shop', 'Shop', [500, 314], [370, 314], [
      group('Tabs', { Position: [0, 20, 0, 66], Size: [1, -40, 0, 44] }, [list(10, { FillDirection: 'Horizontal' }), tab('EggsTab', 'Eggs', 'EggsPage'), tab('BoostsTab', 'Boosts', 'BoostsPage')]),
      page('EggsPage', true, [['SunnyEgg', 'Sunny egg', '100', '#ffd166'], ['CoralEgg', 'Coral egg', '250', '#ff7f6e'], ['MoonEgg', 'Moon egg', '900', '#9d8df1']]),
      page('BoostsPage', false, [['Speed', 'Speed', '80', '#4cc9f0'], ['Luck', 'Luck', '150', '#6fd66f'], ['Coins2x', 'Coins x2', '300', '#ffc53d']])]),
    { op: 'hint', id: 'ShopButton', key: 'ButtonY' }, { op: 'hint', id: 'Shop/Close', key: 'ButtonB' }, { op: 'hint', id: 'EggsTab', key: 'ButtonL1' }, { op: 'hint', id: 'BoostsTab', key: 'ButtonR1' },
  ])
}

function daily(): Doc {
  const amounts = ['50', '75', '100', '150', '200', '300', '1,000']
  return make([
    { op: 'add', to: 'components', node: { class: 'Frame', name: 'DayCard', props: { BackgroundColor3: T('Card') }, children: [corner(14), stroke(), words('Day', 'Day 1', { Position: [0, 0, 0, 6], Size: [1, 0, 0, 20], TextSize: 16 }), { ...coin('Coin', 28, '#ffc53d'), props: { ...coin('Coin', 28, '#ffc53d').props, AnchorPoint: [0.5, 0], Position: [0.5, 0, 0, 30] } }, words('Amount', '50', { Position: [0, 0, 0, 60], Size: [1, 0, 0, 20], TextSize: 16 })] } },
    { op: 'add', node: { class: 'ScreenGui', name: 'HUD', props: { ResetOnSpawn: false }, children: [push('RewardsButton', 'Rewards', 'Orange', { Position: [0, 14, 0, 14], Size: [0, 128, 0, 52] }, { ...opens('RewardsGui'), children: [big()] })] } },
    window_('Rewards', 'Daily rewards', [500, 334], [370, 450], [
      group('Days', { Position: [0, 18, 0, 68], Size: [1, -36, 1, -142] }, [{ class: 'UIGridLayout', props: { CellSize: [0, 104, 0, 86], CellPadding: [0, 14, 0, 10], HorizontalAlignment: 'Center' }, when: { '@Narrow': { CellSize: [0, 98, 0, 86], CellPadding: [0, 12, 0, 10] } } },
        ...amounts.map((n, i): Said1 => ({ component: 'DayCard', name: `Day${i + 1}`, ...(i === 2 ? { props: { BackgroundColor3: T('Gold') } } : i < 2 ? { props: { BackgroundColor3: '#b8e6b0' } } : {}), parts: { Day: { Text: i < 2 ? 'Claimed' : i === 2 ? 'Today' : `Day ${i + 1}` }, Amount: { Text: n } } } as unknown as Said1))]),
      push('Claim', 'Claim 100', 'Green', { AnchorPoint: [0.5, 1], Position: [0.5, 0, 1, -14], Size: [0, 220, 0, 50], TextSize: 24 }, { interaction: { does: 'Close', target: 'RewardsGui' } as any })]),
    { op: 'hint', id: 'RewardsButton', key: 'ButtonY' }, { op: 'hint', id: 'Claim', key: 'ButtonX' }, { op: 'hint', id: 'Rewards/Close', key: 'ButtonB' },
  ])
}

export interface Starter { name: string; about: string; /** The button that shows what it is about. */ press: string; doc: () => Doc }
export const STARTERS: Starter[] = [
  { name: 'Game HUD', about: 'Menu, quests, a bag and settings', press: 'HUD/Menu/SettingsButton', doc: hud },
  { name: 'Shop', about: 'Tabs and item cards', press: 'HUD/ShopButton', doc: shop },
  { name: 'Daily rewards', about: 'Seven days and a claim button', press: 'HUD/RewardsButton', doc: daily },
]
