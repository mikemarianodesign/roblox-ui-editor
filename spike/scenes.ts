// Screens that exercise what the editor has to get right. Every guess the engine does not document gets a case.
import type { Node, Value } from '../src/core/model.ts'

type P = Record<string, Value>
const n = (cls: string, name: string, props: P = {}, ...children: Node[]): Node => ({ class: cls, name, props, children })
const box = (name: string, props: P, ...c: Node[]) => n('Frame', name, { BorderSizePixel: 0, ...props }, ...c)
const label = (name: string, props: P, ...c: Node[]) => n('TextLabel', name, { BorderSizePixel: 0, BackgroundTransparency: 1, TextColor3: '#ffffff', FontFace: { family: 'BuilderSans' }, ...props }, ...c)
const screen = (name: string, ...c: Node[]) => n('ScreenGui', name, { ScreenInsets: 'None', ZIndexBehavior: 'Sibling', Enabled: false }, box('Back', { Size: [1, 0, 1, 0], BackgroundColor3: '#1e2030' }, ...c))
const at = (x: number, y: number, w: number, h: number): P => ({ Position: [0, x, 0, y], Size: [0, w, 0, h] })
const corner = (r: number, s = 0) => n('UICorner', 'C', { CornerRadius: [s, r] })
const C = ['#ff5c7a', '#ffb84d', '#4dd18a', '#4da3ff', '#b07cff']
const chips = (k: number, w = 40, h = 30, extra: P = {}) => Array.from({ length: k }, (_, i) => box(`Chip${i}`, { Size: [0, w + i * 6, 0, h], BackgroundColor3: C[i % 5]!, LayoutOrder: i, ...extra }))
const PANEL = { BackgroundColor3: '#2b2e44' }

export const layoutScene = screen('Layout',
  box('ScalePad', { ...at(20, 20, 200, 120), ...PANEL }, n('UIPadding', 'P', { PaddingLeft: [0.1, 0], PaddingTop: [0, 12], PaddingRight: [0, 8], PaddingBottom: [0.05, 4] }), box('In', { Size: [0.5, 5, 0.5, 0], Position: [0.5, 0, 0.5, 0], AnchorPoint: [0.5, 0.5], BackgroundColor3: C[0]! })),
  box('ListRow', { ...at(240, 20, 300, 60), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', Padding: [0, 7], HorizontalAlignment: 'Center', VerticalAlignment: 'Center', SortOrder: 'LayoutOrder' }), ...chips(4)),
  box('ListOdd', { ...at(240, 90, 301, 61), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', Padding: [0.02, 0], HorizontalAlignment: 'Right', VerticalAlignment: 'Bottom', SortOrder: 'LayoutOrder' }), ...chips(3, 41, 25)),
  box('Wrap', { ...at(560, 20, 200, 130), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', Padding: [0, 6], Wraps: true, HorizontalAlignment: 'Left', SortOrder: 'LayoutOrder' }), ...chips(5)),
  box('Between', { ...at(20, 160, 300, 50), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', HorizontalFlex: 'SpaceBetween', VerticalAlignment: 'Center', SortOrder: 'LayoutOrder' }), ...chips(3)),
  box('Evenly', { ...at(20, 220, 300, 50), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', HorizontalFlex: 'SpaceEvenly', Padding: [0, 4], VerticalAlignment: 'Center', SortOrder: 'LayoutOrder' }), ...chips(3)),
  box('Around', { ...at(20, 280, 300, 50), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', HorizontalFlex: 'SpaceAround', Padding: [0, 4], VerticalAlignment: 'Center', SortOrder: 'LayoutOrder' }), ...chips(3)),
  box('Fill', { ...at(340, 160, 300, 50), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', HorizontalFlex: 'Fill', VerticalFlex: 'Fill', Padding: [0, 4], SortOrder: 'LayoutOrder' }), ...chips(3)),
  box('Grow', { ...at(340, 220, 300, 50), ...PANEL }, n('UIListLayout', 'L', { FillDirection: 'Horizontal', Padding: [0, 4], SortOrder: 'LayoutOrder' }), box('A', { Size: [0, 50, 1, 0], BackgroundColor3: C[0]!, LayoutOrder: 1 }), box('B', { Size: [0, 30, 1, 0], BackgroundColor3: C[1]!, LayoutOrder: 2 }, n('UIFlexItem', 'F', { FlexMode: 'Grow' })), box('D', { Size: [0, 60, 1, 0], BackgroundColor3: C[2]!, LayoutOrder: 3 })),
  box('Grid', { ...at(660, 160, 220, 170), ...PANEL }, n('UIGridLayout', 'G', { CellSize: [0, 60, 0, 40], CellPadding: [0, 8, 0, 6], HorizontalAlignment: 'Center', VerticalAlignment: 'Center', SortOrder: 'LayoutOrder' }), ...chips(5)),
  box('GridScale', { ...at(340, 280, 300, 120), ...PANEL }, n('UIGridLayout', 'G', { CellSize: [0.3, 0, 0.45, 0], CellPadding: [0.02, 0, 0.05, 0], StartCorner: 'TopRight', SortOrder: 'LayoutOrder' }), ...chips(5)),
  box('Aspect', { ...at(20, 345, 140, 80), ...PANEL }, box('Sq', { Size: [1, 0, 1, 0], AnchorPoint: [0.5, 0.5], Position: [0.5, 0, 0.5, 0], BackgroundColor3: C[3]! }, n('UIAspectRatioConstraint', 'A', { AspectRatio: 1 }))),
  box('AspectP', { ...at(170, 345, 150, 80), ...PANEL }, box('Wide', { Size: [0.3, 0, 0.9, 0], BackgroundColor3: C[3]! }, n('UIAspectRatioConstraint', 'A', { AspectRatio: 1.5, AspectType: 'ScaleWithParentSize', DominantAxis: 'Height' }))),
  box('Scaled', { ...at(660, 345, 200, 80), ...PANEL }, box('S', { Size: [0.5, 10, 0.5, 0], Position: [0, 10, 0, 10], BackgroundColor3: C[4]! }, n('UIScale', 'S', { Scale: 1.25 }), box('T', { Size: [0.5, 10, 0.5, 5], Position: [0, 6, 0, 6], BackgroundColor3: C[1]! }))),
  box('AutoXY', { ...at(20, 440, 0, 0), ...PANEL, AutomaticSize: 'XY' }, n('UIPadding', 'P', { PaddingLeft: [0, 10], PaddingTop: [0, 6], PaddingRight: [0, 10], PaddingBottom: [0, 6] }), n('UIListLayout', 'L', { Padding: [0, 5], SortOrder: 'LayoutOrder' }), ...chips(2, 90, 18)),
  box('AutoY', { ...at(170, 440, 150, 10), ...PANEL, AutomaticSize: 'Y' }, n('UIListLayout', 'L', { Padding: [0, 3], SortOrder: 'LayoutOrder' }), box('Full', { Size: [1, 0, 0, 24], BackgroundColor3: C[2]! }), box('Half', { Size: [0.5, 0, 0, 24], BackgroundColor3: C[1]! })),
  box('AutoFree', { ...at(340, 440, 40, 20), ...PANEL, AutomaticSize: 'XY' }, box('Off', { ...at(30, 12, 70, 30), BackgroundColor3: C[0]! })),
  box('Limits', { ...at(520, 440, 300, 60), ...PANEL }, box('M', { Size: [1, 0, 1, 0], BackgroundColor3: C[4]! }, n('UISizeConstraint', 'Z', { MaxSize: [180, 30], MinSize: [20, 10] }))),
)

const LOREM = 'Every hero needs a hat. Buy three and get a sparkle trail for free!'
const sizes = [12, 14, 18, 24, 36, 48]
export const textScene = screen('Text',
  ...sizes.map((s, i) => label(`B${s}`, { Position: [0, 20, 0, 15 + sizes.slice(0, i).reduce((a, b) => a + b + 8, 0)], AutomaticSize: 'XY', Text: `Play now ${s}`, TextSize: s, FontFace: { family: 'BuilderSans', weight: 700 } })),
  ...['GothamSSm', 'FredokaOne', 'LuckiestGuy', 'SourceSansPro', 'Montserrat', 'Bangers', 'PressStart2P', 'Oswald', 'Roboto', 'TitilliumWeb'].slice(1).map((f, i) => label(f, { Position: [0, 300, 0, 15 + i * 36], AutomaticSize: 'XY', Text: `${f} 1,250 Coins`, TextSize: 28, FontFace: { family: f } })),
  label('Wrapped', { ...at(620, 15, 220, 100), Text: LOREM, TextSize: 20, TextWrapped: true, TextXAlignment: 'Left', TextYAlignment: 'Top', BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }),
  label('WrappedAuto', { Position: [0, 620, 0, 130], Size: [0, 200, 0, 0], AutomaticSize: 'Y', Text: LOREM, TextSize: 18, LineHeight: 1.2, TextWrapped: true, TextXAlignment: 'Center', BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }),
  label('Scaled', { ...at(620, 260, 220, 40), Text: 'Scaled to fit', TextScaled: true, BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }),
  label('ScaledTwo', { ...at(620, 310, 160, 70), Text: 'Scaled over two lines', TextScaled: true, BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }),
  label('ScaledMax', { ...at(620, 390, 220, 50), Text: 'Limited', TextScaled: true, BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }, n('UITextSizeConstraint', 'T', { MaxTextSize: 22 })),
  label('Padded', { Position: [0, 20, 0, 260], AutomaticSize: 'XY', Text: 'Padded button', TextSize: 20, BackgroundTransparency: 0, BackgroundColor3: C[3]! }, corner(12), n('UIPadding', 'P', { PaddingLeft: [0, 18], PaddingRight: [0, 18], PaddingTop: [0, 10], PaddingBottom: [0, 10] })),
  label('Outlined', { ...at(20, 330, 260, 60), Text: 'SHOP', TextSize: 52, FontFace: { family: 'LuckiestGuy' } }, n('UIStroke', 'S', { Thickness: 4, Color: '#7a1f3d' }), n('UIGradient', 'G', { Color: [[0, '#fff3a0'], [1, '#ff9a3d']], Rotation: 90 })),
)

const IMG = 'rbxasset://textures/ui/'
export const styleScene = screen('Style',
  box('Round', { ...at(20, 20, 120, 80), BackgroundColor3: C[0]! }, corner(16)),
  box('Pill', { ...at(160, 20, 140, 50), BackgroundColor3: C[1]! }, corner(0, 1)),
  box('Stroke', { ...at(330, 25, 120, 70), BackgroundColor3: C[2]! }, corner(14), n('UIStroke', 'S', { Thickness: 5, Color: '#0d4d2b' })),
  box('StrokeSquare', { ...at(480, 25, 100, 70), BackgroundColor3: C[3]! }, n('UIStroke', 'S', { Thickness: 6, Color: '#ffffff', LineJoinMode: 'Round' })),
  box('StrokeMiter', { ...at(610, 25, 100, 70), BackgroundColor3: C[3]! }, n('UIStroke', 'S', { Thickness: 6, Color: '#ffffff', LineJoinMode: 'Miter' })),
  box('StrokeGhost', { ...at(740, 25, 100, 70), BackgroundColor3: C[4]!, BackgroundTransparency: 0.5 }, corner(10), n('UIStroke', 'S', { Thickness: 6, Color: '#ffffff', Transparency: 0.4 })),
  ...[0, 90, 45, 30, 200].map((r, i) => box(`Grad${r}`, { ...at(20 + i * 170, 130, 150, 80), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Rotation: r, Color: [[0, '#ff0000'], [0.5, '#ffff00'], [1, '#0000ff']] }))),
  box('GradTint', { ...at(20, 230, 150, 60), BackgroundColor3: C[3]! }, corner(12), n('UIGradient', 'G', { Rotation: 90, Color: [[0, '#ffffff'], [1, '#808080']] })),
  box('GradFade', { ...at(190, 230, 150, 60), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Transparency: [[0, 0], [1, 1]] })),
  box('GradOffset', { ...at(360, 230, 150, 60), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Offset: [0.25, 0], Color: [[0, '#ff0000'], [1, '#0000ff']] })),
  box('Turned', { ...at(550, 235, 100, 50), BackgroundColor3: C[1]!, Rotation: 20 }, corner(8), box('Kid', { ...at(10, 10, 30, 20), BackgroundColor3: C[0]! })),
  box('Clip', { ...at(700, 230, 100, 60), BackgroundColor3: '#2b2e44', ClipsDescendants: true }, corner(16), box('Over', { ...at(-20, 30, 90, 60), BackgroundColor3: C[0]! })),
  n('ImageLabel', 'Fit', { ...at(20, 320, 120, 70), BorderSizePixel: 0, BackgroundColor3: '#2b2e44', Image: IMG + 'RobuxIcon.png', ScaleType: 'Fit' }),
  n('ImageLabel', 'Crop', { ...at(160, 320, 120, 70), BorderSizePixel: 0, BackgroundColor3: '#2b2e44', Image: IMG + 'Gear.png', ScaleType: 'Crop' }),
  n('ImageLabel', 'Slice', { ...at(300, 320, 160, 70), BorderSizePixel: 0, BackgroundTransparency: 1, Image: IMG + 'RoundedRect8px.png', ScaleType: 'Slice', SliceCenter: [8, 8, 24, 24], ImageColor3: C[2]! }),
  n('ImageLabel', 'SliceBig', { ...at(480, 320, 160, 70), BorderSizePixel: 0, BackgroundTransparency: 1, Image: IMG + 'RoundedRect8px.png', ScaleType: 'Slice', SliceCenter: [8, 8, 24, 24], SliceScale: 2.5, ImageColor3: C[3]! }),
  n('ImageLabel', 'Tile', { ...at(660, 320, 160, 70), BorderSizePixel: 0, BackgroundColor3: '#2b2e44', Image: IMG + 'Gear.png', ScaleType: 'Tile', TileSize: [0, 32, 0, 32] }),
  n('CanvasGroup', 'Group', { ...at(20, 410, 140, 70), BorderSizePixel: 0, BackgroundColor3: '#2b2e44', GroupTransparency: 0.3 }, corner(18), box('Over', { ...at(-10, 30, 100, 60), BackgroundColor3: C[4]! })),
  box('Z', { ...at(200, 410, 160, 70), BackgroundColor3: '#2b2e44' }, box('Top', { ...at(10, 10, 60, 40), BackgroundColor3: C[0]!, ZIndex: 3 }), box('Under', { ...at(40, 20, 80, 40), BackgroundColor3: C[1]!, ZIndex: 2 })),
)

const item = (i: number, name: string, price: string) => box(name, { BackgroundColor3: '#ffffff', LayoutOrder: i }, corner(14), n('UIStroke', 'Edge', { Thickness: 3, Color: '#2a1b52' }), n('UIGradient', 'G', { Rotation: 90, Color: [[0, '#6b4fd8'], [1, '#3d2a94']] }),
  n('ImageLabel', 'Art', { Size: [0.5, 0, 0.5, 0], Position: [0.5, 0, 0.08, 0], AnchorPoint: [0.5, 0], BackgroundTransparency: 1, Image: IMG + 'RobuxIcon.png', ScaleType: 'Fit' }),
  label('Title', { Size: [1, 0, 0, 20], Position: [0, 0, 0.56, 0], Text: name, TextSize: 17, FontFace: { family: 'BuilderSans', weight: 700 } }),
  n('TextButton', 'Buy', { Size: [0.8, 0, 0, 26], Position: [0.5, 0, 1, -8], AnchorPoint: [0.5, 1], BorderSizePixel: 0, BackgroundColor3: '#3ecf6b', Text: price, TextSize: 18, TextColor3: '#ffffff', FontFace: { family: 'BuilderSans', weight: 700 } }, corner(8), n('UIStroke', 'S', { Thickness: 2, Color: '#14703a', ApplyStrokeMode: 'Border' })))
export const shopScene = screen('Shop',
  box('Window', { Size: [0, 620, 0, 440], Position: [0.5, 0, 0.5, 0], AnchorPoint: [0.5, 0.5], BackgroundColor3: '#4a35a8' }, corner(22), n('UIStroke', 'Edge', { Thickness: 5, Color: '#1f1442' }),
    label('Heading', { Size: [1, 0, 0, 56], Position: [0, 0, 0, 6], Text: 'HAT SHOP', TextSize: 44, FontFace: { family: 'LuckiestGuy' } }, n('UIStroke', 'S', { Thickness: 4, Color: '#1f1442' })),
    box('Items', { Size: [1, -40, 1, -84], Position: [0, 20, 0, 66], BackgroundTransparency: 1 }, n('UIGridLayout', 'G', { CellSize: [0, 176, 0, 166], CellPadding: [0, 20, 0, 18], HorizontalAlignment: 'Center', SortOrder: 'LayoutOrder' }),
      item(1, 'Top Hat', '250'), item(2, 'Crown', '1,200'), item(3, 'Beanie', '80'), item(4, 'Halo', '3,000'), item(5, 'Party Hat', '150'), item(6, 'Fedora', '400'))))

const rows = (k: number, w: Value = [1, 0, 0, 34]) => Array.from({ length: k }, (_, i) => box(`Row${i}`, { Size: w, BackgroundColor3: C[i % 5]!, LayoutOrder: i }))
const list = (gap: number, more: P = {}) => n('UIListLayout', 'L', { SortOrder: 'LayoutOrder', Padding: [0, gap], ...more })
const scroll = (name: string, props: P, ...c: Node[]) => n('ScrollingFrame', name, { BorderSizePixel: 0, ...PANEL, CanvasSize: [0, 0, 0, 0], ...props }, ...c)
/** Scrolling, text inputs, and elements left as the engine makes them. */
export const partsScene = screen('Parts',
  scroll('Auto', { ...at(20, 20, 160, 200), AutomaticCanvasSize: 'Y', ScrollBarThickness: 8 }, list(6), ...rows(8)),
  scroll('Down', { ...at(200, 20, 160, 200), AutomaticCanvasSize: 'Y', VerticalScrollBarInset: 'ScrollBar', ScrollBarImageColor3: '#ffb84d' }, list(6), n('UIPadding', 'P', { PaddingLeft: [0, 10], PaddingRight: [0, 10], PaddingTop: [0, 10], PaddingBottom: [0, 10] }), ...rows(8)),
  scroll('Across', { ...at(380, 20, 200, 90), AutomaticCanvasSize: 'X', ScrollingDirection: 'X', ScrollBarThickness: 6 }, list(8, { FillDirection: 'Horizontal' }), ...rows(6, [0, 60, 0, 60])),
  scroll('Fixed', { ...at(380, 130, 200, 90), CanvasSize: [0, 0, 0, 300], CanvasPosition: [0, 100], BackgroundTransparency: 0.4 }, box('Half', { Position: [0.5, 0, 0.5, 0], Size: [0.5, 0, 0.5, 0], BackgroundColor3: C[2]! })),
  scroll('Short', { ...at(600, 20, 160, 90), AutomaticCanvasSize: 'Y' }, list(6), ...rows(2)),
  scroll('Always', { ...at(600, 130, 160, 90), VerticalScrollBarInset: 'Always' }, box('All', { Size: [1, 0, 1, 0], BackgroundColor3: C[3]! })),
  n('TextBox', 'Empty', { ...at(20, 250, 240, 44), BorderSizePixel: 0, BackgroundColor3: '#14161f', Text: '', PlaceholderText: 'Type a name', PlaceholderColor3: '#8b93a7', TextColor3: '#ffffff', TextSize: 20, TextXAlignment: 'Left', FontFace: { family: 'BuilderSans', weight: 500 } }, corner(8), n('UIPadding', 'P', { PaddingLeft: [0, 14] })),
  n('TextBox', 'Filled', { ...at(280, 250, 240, 44), BorderSizePixel: 0, BackgroundColor3: '#14161f', Text: 'Blocky', PlaceholderText: 'Type a name', TextColor3: '#ffffff', TextSize: 20, FontFace: { family: 'BuilderSans', weight: 500 } }),
  n('Frame', 'PlainFrame', at(20, 330, 100, 60)), n('TextLabel', 'PlainLabel', at(140, 330, 100, 60)), n('TextButton', 'PlainButton', at(260, 330, 100, 60)), n('TextBox', 'PlainBox', at(380, 330, 100, 60)),
  n('Frame', 'PlainList', { ...at(560, 250, 200, 200), ...PANEL }, n('UIListLayout', 'L'), box('B', { Size: [1, 0, 0, 30], BackgroundColor3: C[0]!, LayoutOrder: 1 }), box('A', { Size: [1, 0, 0, 30], BackgroundColor3: C[1]!, LayoutOrder: 2 })),
)

export const scenes: Node[] = [layoutScene, textScene, styleScene, shopScene, partsScene]
