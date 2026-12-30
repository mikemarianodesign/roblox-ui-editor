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

const shadow = (p: P, ...c: Node[]) => n('UIShadow', 'Sh', p, ...c), WARM: Value = [[0, '#ff0000'], [0.5, '#ffff00'], [1, '#0000ff']]
const pale = (name: string, ...c: Node[]) => n('ScreenGui', name, { ScreenInsets: 'None', ZIndexBehavior: 'Sibling', Enabled: false }, box('Back', { Size: [1, 0, 1, 0], BackgroundColor3: '#d8dce8' }, ...c))
const card = (name: string, x: number, y: number, p: P, ...c: Node[]) => box(name, { ...at(x, y, 110, 70), BackgroundColor3: '#ffffff', ...p }, ...c)
export const shadeScene = pale('Shade',
  card('Plain', 30, 30, {}, shadow({})),
  card('Blur', 180, 30, {}, shadow({ BlurRadius: [0, 20] })),
  card('Drop', 330, 30, {}, corner(16), shadow({ BlurRadius: [0, 12], Offset: [0, 0, 0, 10], Transparency: 0.5 })),
  card('Hard', 480, 30, {}, corner(16), shadow({ Offset: [0, 8, 0, 8], Color: '#aa3355' })),
  card('Spread', 640, 30, {}, corner(16), shadow({ Spread: [0, 12, 0, 6], Color: '#3355aa' })),
  card('Shrink', 800, 30, {}, corner(16), shadow({ Spread: [0, -20, 0, -10], Offset: [0, 0, 0, 24], BlurRadius: [0, 10] })),
  card('Scale', 30, 140, {}, shadow({ BlurRadius: [0.25, 0], Offset: [0.1, 0, 0.1, 0], Spread: [0.1, 0, 0.1, 0] })),
  card('Ghost', 180, 140, { BackgroundTransparency: 1 }, corner(16), shadow({ BlurRadius: [0, 10], Offset: [0, 4, 0, 4] })),
  card('Masked', 330, 140, { BackgroundTransparency: 1 }, corner(16), shadow({ BlurRadius: [0, 10], Offset: [0, 4, 0, 4], ShowBehindParent: false })),
  card('Half', 480, 140, { BackgroundTransparency: 0.5 }, corner(16), shadow({ BlurRadius: [0, 10], Offset: [0, 8, 0, 8] })),
  card('Inset', 640, 140, {}, corner(16), shadow({ Inset: true, BlurRadius: [0, 16] })),
  card('InsetOff', 800, 140, {}, corner(16), shadow({ Inset: true, BlurRadius: [0, 6], Offset: [0, 6, 0, 6], Spread: [0, 4, 0, 4], Color: '#3355aa' })),
  card('Turned', 40, 260, { Rotation: 20 }, corner(12), shadow({ BlurRadius: [0, 8], Offset: [0, 0, 0, 14] })),
  card('Colored', 190, 250, {}, corner(16), shadow({ BlurRadius: [0, 14], Spread: [0, 8, 0, 8] }, n('UIGradient', 'G', { Color: WARM }))),
  card('Two', 340, 250, {}, corner(16), shadow({ Offset: [0, 14, 0, 0], Color: '#ff0000', ZIndex: -2 }), shadow({ Offset: [0, 7, 0, 0], Color: '#00aa00', ZIndex: -1 })),
  card('Stroked', 490, 250, {}, corner(16), n('UIStroke', 'S', { Thickness: 6, Color: '#335fff' }), shadow({ BlurRadius: [0, 10], Offset: [0, 0, 0, 12] })),
  card('InStroke', 650, 250, {}, corner(16), n('UIStroke', 'S', { Thickness: 6, Color: '#335fff', BorderStrokePosition: 'Inner' }), shadow({ Inset: true, BlurRadius: [0, 16] })),
  card('InKid', 800, 250, {}, shadow({ Inset: true, BlurRadius: [0, 16] }), box('Kid', { ...at(0, 0, 40, 40), BackgroundColor3: C[0]! })),
  label('Words', { ...at(20, 350, 200, 60), Text: 'SHOP', TextSize: 48, FontFace: { family: 'LuckiestGuy' } }, shadow({ Mode: 'Text', Offset: [0, 4, 0, 6] })),
  label('WordsBlur', { ...at(230, 350, 200, 60), Text: 'SHOP', TextSize: 48, FontFace: { family: 'LuckiestGuy' } }, shadow({ Mode: 'Text', Offset: [0, 0, 0, 4], BlurRadius: [0, 8] })),
  label('WordsLine', { ...at(440, 350, 200, 60), Text: 'SHOP', TextSize: 48, FontFace: { family: 'LuckiestGuy' } }, n('UIStroke', 'S', { Thickness: 4, Color: '#335fff' }), shadow({ Mode: 'Text', Offset: [0, 0, 0, 8] })),
  label('WordsShape', { ...at(650, 350, 120, 60), Text: 'SHOP', TextSize: 36, FontFace: { family: 'LuckiestGuy' } }, shadow({ BlurRadius: [0, 6], Color: '#335fff' })),
  box('Clipped', { ...at(800, 350, 120, 60), BackgroundColor3: '#bcc2d6', ClipsDescendants: true }, box('In', { ...at(20, 15, 60, 40), BackgroundColor3: '#ffffff' }, shadow({ BlurRadius: [0, 16], Offset: [0, 10, 0, 10] }))),
  card('CornerTL', 30, 440, { BackgroundColor3: C[0]! }, n('UICorner', 'C', { TopLeftRadius: [0, 30], TopRightRadius: [0, 0], BottomLeftRadius: [0, 0], BottomRightRadius: [0, 12] })),
  card('CornerBig', 180, 440, { BackgroundColor3: C[1]! }, n('UICorner', 'C', { TopLeftRadius: [0, 60], TopRightRadius: [0, 60], BottomLeftRadius: [0, 60], BottomRightRadius: [0, 0] })),
  card('CornerTab', 330, 440, { BackgroundColor3: C[2]! }, n('UICorner', 'C', { TopLeftRadius: [0.5, 0], TopRightRadius: [0.5, 0], BottomLeftRadius: [0, 0], BottomRightRadius: [0, 0] }), n('UIStroke', 'S', { Thickness: 5, Color: '#0d4d2b' })),
  card('CornerShadow', 490, 440, {}, n('UICorner', 'C', { TopLeftRadius: [0, 30], TopRightRadius: [0, 0], BottomLeftRadius: [0, 0], BottomRightRadius: [0, 30] }), shadow({ Offset: [0, 8, 0, 8], BlurRadius: [0, 4] })),
  card('CornerPast', 650, 440, { BackgroundColor3: C[3]! }, n('UICorner', 'C', { TopLeftRadius: [0, 90], TopRightRadius: [0, 10], BottomLeftRadius: [0, 10], BottomRightRadius: [0, 10] })),
  card('Dim', 800, 440, { BackgroundTransparency: 1 }, shadow({ Transparency: 0.5, Spread: [0, 8, 0, 8], ShowBehindParent: false })),
)
const st = (p: P, ...c: Node[]) => n('UIStroke', 'S', { Thickness: 8, Color: '#ffffff', ...p }, ...c)
export const lineScene = screen('Line',
  card('Outer', 30, 25, { BackgroundColor3: C[0]! }, corner(16), st({ Transparency: 0.3 })),
  card('Center', 180, 25, { BackgroundColor3: C[0]! }, corner(16), st({ Transparency: 0.3, BorderStrokePosition: 'Center' })),
  card('Inner', 330, 25, { BackgroundColor3: C[0]! }, corner(16), st({ Transparency: 0.3, BorderStrokePosition: 'Inner' })),
  card('InnerSq', 480, 25, { BackgroundColor3: C[0]! }, st({ BorderStrokePosition: 'Inner' })),
  card('Out', 640, 25, { BackgroundColor3: C[0]! }, corner(16), st({ Thickness: 4, BorderOffset: [0, 8] })),
  card('In', 800, 25, { BackgroundColor3: C[0]! }, corner(16), st({ Thickness: 4, BorderOffset: [0, -10] })),
  card('OutScale', 30, 130, { BackgroundColor3: C[1]! }, st({ Thickness: 4, BorderOffset: [0.1, 0] })),
  card('Sized', 180, 130, { BackgroundColor3: C[1]! }, corner(16), st({ Thickness: 0.1, StrokeSizingMode: 'ScaledSize' })),
  card('Order', 330, 130, { BackgroundColor3: C[1]! }, corner(16), st({ Thickness: 10, Color: '#2222aa', ZIndex: 2 }), st({ Thickness: 5, ZIndex: 3 })),
  card('InnerGrad', 480, 130, { BackgroundColor3: C[1]! }, corner(16), st({ BorderStrokePosition: 'Inner' }, n('UIGradient', 'G', { Color: WARM }))),
  card('InnerKid', 640, 130, { BackgroundColor3: C[1]! }, corner(16), st({ BorderStrokePosition: 'Inner' }), box('Kid', { ...at(0, 0, 50, 35), BackgroundColor3: '#2222aa' })),
  card('Bevel', 800, 130, { BackgroundColor3: C[1]! }, st({ LineJoinMode: 'Bevel' })),
  label('TextSized', { ...at(20, 225, 170, 60), Text: 'SHOP', TextSize: 44, FontFace: { family: 'LuckiestGuy' } }, st({ Thickness: 0.1, Color: '#7a1f3d', StrokeSizingMode: 'ScaledSize' })),
  label('TextTwo', { ...at(200, 225, 170, 60), Text: 'SHOP', TextSize: 44, FontFace: { family: 'LuckiestGuy' } }, st({ Thickness: 7, Color: '#ffb84d', ZIndex: 1 }), st({ Thickness: 3, Color: '#7a1f3d', ZIndex: 2 })),
  label('TextJoin', { ...at(380, 225, 170, 60), Text: 'MAZE', TextSize: 44, FontFace: { family: 'BuilderSans', weight: 800 } }, st({ Thickness: 6, Color: '#7a1f3d', LineJoinMode: 'Miter' })),
  label('TextOff', { ...at(560, 225, 170, 60), Text: 'SHOP', TextSize: 44, FontFace: { family: 'LuckiestGuy' } }, st({ Thickness: 3, Color: '#7a1f3d', BorderOffset: [0, 3] })),
  card('Off', 800, 225, { BackgroundColor3: C[1]! }, st({ Enabled: false }), n('UIGradient', 'G', { Color: WARM, Enabled: false })),
  ...(['Radial', 'Conical', 'Elliptical', 'Linear'] as const).flatMap((t, i) => [
    box(t, { ...at(20 + i * 120, 310, 110, 70), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Type: t, Color: WARM })),
    box(`${t}T`, { ...at(500 + i * 120, 310, 110, 70), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Type: t, Color: WARM, Rotation: 30, Offset: [0.2, 0.1], Scale: 0.5 })),
    box(`${t}R`, { ...at(20 + i * 120, 395, 110, 60), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Type: t, Color: WARM, Scale: 0.4, TileMode: 'Repeat' })),
    box(`${t}M`, { ...at(500 + i * 120, 395, 110, 60), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Type: t, Color: WARM, Scale: 0.4, TileMode: 'Mirror' })),
    box(`${t}B`, { ...at(20 + i * 120, 468, 110, 60), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Type: t, Color: WARM, Scale: 2 })),
    box(`${t}F`, { ...at(500 + i * 120, 468, 110, 60), BackgroundColor3: '#ffffff' }, n('UIGradient', 'G', { Type: t, Transparency: [[0, 0], [1, 1]] })),
  ]),
)
const rich = (name: string, x: number, y: number, Text: string, p: P = {}, ...c: Node[]) => label(name, { Position: [0, x, 0, y], AutomaticSize: 'XY', RichText: true, TextSize: 24, BackgroundTransparency: 0, BackgroundColor3: '#2b2e44', Text, ...p }, ...c)
export const richScene = screen('Rich',
  rich('Color', 20, 15, 'Win <font color="#FFB84D">500</font> <font color="rgb(77,209,138)">coins</font> now'),
  rich('Weights', 20, 50, 'Plain <b>bold</b> <i>italic</i> <b><i>both</i></b>'),
  rich('Weight', 20, 85, 'A <font weight="800">heavy</font> <font weight="Light">light</font> <font face="LuckiestGuy">Lucky</font> <font family="rbxasset://fonts/families/Bangers.json">Bang</font>'),
  rich('Size', 20, 120, 'small <font size="48">Big</font> small'),
  rich('SizeDown', 20, 180, 'Big <font size="12">tiny</font> Big'),
  rich('Lines', 20, 215, 'One<br/>Two <font size="36">big</font><br />Three'),
  rich('Under', 20, 320, '<u>under</u> <s>struck</s> <u><font size="40">Big</font></u>'),
  rich('Case', 20, 375, '<uc>upper</uc> <sc>Small Caps</sc> <uppercase>up</uppercase>'),
  rich('Mark', 20, 410, 'a <mark color="#009966" transparency="0">marked</mark> <mark color="#ff0000" transparency="0.5">half</mark> z'),
  rich('Stroke', 20, 450, '<stroke color="#7a1f3d" thickness="3">Stroke</stroke> none <stroke color="#335fff" thickness="2" transparency="0.5" joins="miter">MITER</stroke>'),
  rich('Clear', 20, 490, 'a <font transparency="0.5">half</font> b'),
  rich('Escaped', 420, 15, '1 &lt; 2 &amp; &quot;x&quot; &apos;y&apos; &gt;'),
  rich('Comment', 420, 50, 'a<!-- not this -->b'),
  rich('Broken', 420, 85, 'a <b>open'),
  rich('Unknown', 420, 120, 'a <zz>tag</zz> b'),
  rich('BareAmp', 420, 155, 'Tom & Jerry'),
  rich('Newline', 420, 190, 'One\nTwo  spaces'),
  rich('Upper', 420, 250, 'x <B>BIG</B> <FONT COLOR="#ff0000">red</FONT>'),
  rich('Wrap', 660, 15, 'Buy a <b>hat</b> and get <font size="30" color="#FFB84D">two sparkle</font> trails for free!', { AutomaticSize: 'Y', Size: [0, 200, 0, 0], TextWrapped: true, TextXAlignment: 'Left' }),
  rich('WrapCenter', 660, 150, 'Buy a <b>hat</b> and get <font size="14">two sparkle</font> trails for free!', { AutomaticSize: 'Y', Size: [0, 200, 0, 0], TextWrapped: true, LineHeight: 1.3 }),
  rich('Fit', 660, 290, 'Big <font size="12">fixed</font> <b>fit</b>', { AutomaticSize: 'None', Size: [0, 220, 0, 60], TextScaled: true }),
  rich('Gradient', 660, 365, 'Gold <font color="#ff0000">red</font>', { AutomaticSize: 'None', Size: [0, 200, 0, 50], TextSize: 40 }, n('UIGradient', 'G', { Rotation: 90, Color: [[0, '#ffffff'], [1, '#666666']] })),
  rich('Outlined', 660, 430, 'Out <font color="#FFB84D">line</font>', { AutomaticSize: 'None', Size: [0, 200, 0, 50], TextSize: 40 }, n('UIStroke', 'S', { Thickness: 3, Color: '#335fff' })),
  rich('Shaded', 420, 300, 'Sha <font color="#FFB84D">dow</font>', { AutomaticSize: 'None', Size: [0, 200, 0, 50], TextSize: 40, BackgroundTransparency: 1 }, shadow({ Mode: 'Text', Offset: [0, 4, 0, 4], Color: '#ff0000' })),
  rich('Cut', 420, 365, 'Long <b>words here that do not fit</b>', { AutomaticSize: 'None', Size: [0, 180, 0, 30], TextTruncate: 'AtEnd' }),
  rich('Attr', 420, 410, "<font color='#ff0000' size='30'>single</font> x"),
  rich('MarkBig', 420, 460, '<mark color="#009966">a <font size="40">Big</font></mark> z'),
)

const LUCKY = { FontFace: { family: 'LuckiestGuy' }, Text: 'SHOP', TextSize: 40 }
export const moreScene = pale('More',
  label('LineFar', { ...at(20, 20, 150, 60), ...LUCKY }, st({ Thickness: 2, Color: '#335fff' }), shadow({ Mode: 'Text', Offset: [0, 0, 0, 14] })),
  label('LineFirst', { ...at(180, 20, 150, 60), ...LUCKY }, shadow({ Mode: 'Text', Offset: [0, 0, 0, 14] }), st({ Thickness: 2, Color: '#335fff' })),
  label('TwoA', { ...at(340, 20, 150, 60), ...LUCKY }, st({ Thickness: 3, Color: '#7a1f3d', ZIndex: 1 }), st({ Thickness: 7, Color: '#ffb84d', ZIndex: 2 })),
  label('TwoB', { ...at(500, 20, 150, 60), ...LUCKY }, st({ Thickness: 7, Color: '#ffb84d', ZIndex: 1 }), st({ Thickness: 3, Color: '#7a1f3d', ZIndex: 2 })),
  label('TwoC', { ...at(660, 20, 150, 60), ...LUCKY }, st({ Thickness: 3, Color: '#7a1f3d', ZIndex: 2 }), st({ Thickness: 7, Color: '#ffb84d', ZIndex: 1 })),
  label('TwoD', { ...at(820, 20, 150, 60), ...LUCKY }, st({ Thickness: 7, Color: '#ffb84d', ZIndex: 2 }), st({ Thickness: 3, Color: '#7a1f3d', ZIndex: 1 })),
  label('GhostText', { ...at(20, 110, 150, 60), ...LUCKY, TextTransparency: 1 }, shadow({ Mode: 'Text', Offset: [0, 0, 0, 6], BlurRadius: [0, 4] })),
  label('OnBack', { ...at(180, 110, 150, 60), ...LUCKY, BackgroundTransparency: 0, BackgroundColor3: C[3]! }, corner(12), shadow({ Mode: 'Text', Offset: [0, 0, 0, 5] }), shadow({ Offset: [0, 0, 0, 6] })),
  card('White', 350, 110, {}, corner(12), shadow({ Color: '#ffffff', Spread: [0, 14, 0, 14], BlurRadius: [0, 6] }, n('UIGradient', 'G', { Color: WARM }))),
  n('ImageLabel', 'Img', { ...at(500, 115, 100, 60), BorderSizePixel: 0, BackgroundTransparency: 1, Image: IMG + 'Gear.png', ScaleType: 'Fit' }, shadow({ Offset: [0, 6, 0, 6], Transparency: 0.4 })),
  n('ImageLabel', 'ImgIn', { ...at(640, 115, 100, 60), BorderSizePixel: 0, BackgroundColor3: '#ffffff', Image: IMG + 'Gear.png', ScaleType: 'Crop' }, shadow({ Inset: true, BlurRadius: [0, 16] })),
  n('CanvasGroup', 'Group', { ...at(780, 115, 110, 60), BorderSizePixel: 0, BackgroundColor3: '#ffffff' }, corner(14), st({ Thickness: 4, Color: '#335fff', BorderStrokePosition: 'Center' }), shadow({ Offset: [0, 8, 0, 8] }), shadow({ Inset: true, BlurRadius: [0, 12] }), box('Kid', { ...at(0, 0, 50, 30), BackgroundColor3: C[0]! })),
  n('ScrollingFrame', 'Scroll', { ...at(20, 200, 110, 70), BorderSizePixel: 0, BackgroundColor3: '#ffffff' }, shadow({ Offset: [0, 8, 0, 8] })),
  card('ClipOwn', 170, 200, { ClipsDescendants: true }, corner(16), shadow({ Offset: [0, 8, 0, 8] }), st({ Thickness: 4, Color: '#335fff' })),
  card('Off', 320, 200, {}, shadow({ Offset: [0, 8, 0, 8], Enabled: false })),
  n('Frame', 'Bordered', { ...at(470, 200, 110, 70), BorderSizePixel: 6, BackgroundColor3: '#ffffff' }, shadow({ Offset: [0, 14, 0, 14] })),
  label('BorderIn', { ...at(640, 200, 150, 70), ...LUCKY, BackgroundTransparency: 0, BackgroundColor3: C[3]! }, corner(12), st({ Thickness: 6, ApplyStrokeMode: 'Border', BorderStrokePosition: 'Inner' })),
  card('BigBlur', 840, 200, {}, corner(16), shadow({ BlurRadius: [0, 60] })),
  rich('Caps', 20, 300, '<sc>Small Caps</sc> x', { FontFace: { family: 'SourceSansPro' }, TextSize: 30 }),
  rich('Caps2', 20, 345, '<sc>Small Caps</sc> x', { FontFace: { family: 'Montserrat' }, TextSize: 30 }),
  rich('Dress', 240, 300, '<u>Under</u> <s>struck</s> <u><s>two</s></u>', { FontFace: { family: 'LuckiestGuy' }, TextSize: 40, BackgroundTransparency: 1 }),
  rich('DressBig', 240, 350, '<u>Under</u> <s>struck</s>', { TextSize: 60 }),
  rich('DressColor', 560, 300, '<u>a <font color="#ff0000">red</font> b</u> <u><stroke color="#335fff" thickness="3">line</stroke></u>', { TextSize: 40, BackgroundTransparency: 0 }),
  rich('SpanAndStroke', 560, 350, 'A <stroke color="#ff0000" thickness="4">two</stroke>', { TextSize: 40 }, st({ Thickness: 2, Color: '#335fff' })),
  rich('Nested', 560, 410, '<font size="40"><stroke color="#000000" sizing="scaled" thickness="0.1">x <font transparency="0.5">y</font></stroke></font> <mark>m</mark> <mark transparency="0.2">n</mark>'),
  rich('BadAttr', 760, 300, '<font colour="#ff0000">one</font> <font color="red">two</font> <font size="x">three</font>'),
  rich('BadNest', 760, 335, '<b><i>x</b></i> y'),
  rich('BadClose', 760, 370, 'x</b> y'),
  rich('Lt', 760, 405, 'a < b'),
  rich('Entity', 760, 440, 'a &nbsp; &#65; b'),
  rich('BrPlain', 760, 475, 'a<br>b'),
  rich('NoRich', 20, 420, 'x <b>y</b> &lt;', { RichText: false }),
  rich('RichCut', 20, 455, '<font size="16">Long words</font> here that do not fit', { AutomaticSize: 'None', Size: [0, 180, 0, 30], TextTruncate: 'AtEnd', TextXAlignment: 'Left' }),
  label('PlainCut', { ...at(20, 495, 180, 30), Text: 'Long words here that do not fit', TextSize: 24, TextTruncate: 'AtEnd', TextXAlignment: 'Left', BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }),
  label('PlainCutWrap', { ...at(220, 440, 140, 60), Text: 'Long words here that do not fit in it', TextSize: 24, TextWrapped: true, TextTruncate: 'AtEnd', TextXAlignment: 'Left', BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }),
  label('PlainSplit', { ...at(380, 440, 150, 30), Text: 'Long words here', TextSize: 24, TextTruncate: 'SplitWord', TextXAlignment: 'Left', BackgroundTransparency: 0, BackgroundColor3: '#2b2e44' }),
)

export const scenes: Node[] = [layoutScene, textScene, styleScene, shopScene, partsScene, shadeScene, lineScene, richScene, moreScene]
