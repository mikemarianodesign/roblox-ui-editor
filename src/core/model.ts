// The document: a tree of real Roblox instances, with real property names. Nothing is translated on the way out.

import defaults from './defaults.json' with { type: 'json' }

export type UDim = [scale: number, offset: number]
export type UDim2 = [xs: number, xo: number, ys: number, yo: number]
export type Vec2 = [number, number]
export interface FontFace { family: string; weight?: number; italic?: boolean }
/** [time, "#rrggbb"] and [time, value] */
export type ColorSeq = [number, string][]
export type NumberSeq = [number, number][]
/** A value that has a name in the file, and is that everywhere it is used. */
export interface TokenRef { token: string }
export type Value = string | number | boolean | number[] | FontFace | ColorSeq | NumberSeq | TokenRef
export type Props = Record<string, Value>

/** What a node sets, by itself and in a variant: "@Short" (a style query), ":Hover" (a GuiState) or "@Short:Hover". */
export interface Layer { props?: Props; when?: Record<string, Props>; /** Ids of the styles it has. */ styles?: string[]; transition?: Transition; interaction?: Interaction; motion?: Motion; /** Of a ParticleEmitter2D: when it emits how many at once. */ burst?: Burst; /** The gamepad button that uses this one, from anywhere on the screen. */ shortcut?: string; code?: Code }
/** What the game's own code controls here, by the names it has there: properties, what it is told of when this is used, and a list that what is in here is made from. */
export interface Code { props?: Record<string, string>; event?: string; list?: CodeList }
/** With names of its own for which item is selected, if its items are tabs. */
export interface CodeList { name: string; selected?: string; onSelect?: string }
/** `button` is the one that sets it off, if that is not the one it is in. On Open goes by the window that it is in. */
export interface Burst { on: 'Press' | 'Open'; count: number; button?: string; /** Seconds until it goes off, so that several can follow each other. */ delay?: number }
export const DOES = ['Open', 'Close', 'OpenClose', 'Tab', 'Switch', 'Slider'] as const
/**
 * What an element does when a player uses it. Open, Close, OpenClose and Tab are for a target, a ScreenGui or an element
 * that shows or not; a Tab also closes the targets of the tabs beside it. A Switch is on or off. A Slider is the track, and
 * the others are what follows its value. All of these are ids, as everything else in the file sees them. With autoClose, what
 * an OpenClose opened also closes when a button in it is used, or when a player taps somewhere else, while its button shows.
 */
export interface Interaction { does: typeof DOES[number]; target?: string; autoClose?: boolean; value?: boolean | number; min?: number; max?: number; step?: number; suffix?: string; fill?: string; handle?: string; label?: string }
/** The gamepad's buttons that can be a shortcut. A uses what is selected, and the others are for getting about. */
export const SHORTCUTS = ['ButtonY', 'ButtonX', 'ButtonB', 'ButtonL1', 'ButtonR1', 'ButtonL2', 'ButtonR2', 'ButtonL3', 'ButtonR3'] as const
/** Roblox's picture of a gamepad button, as UserInputService:GetImageForKeyCode has it. */
export const glyph = (key: string) => `rbxasset://textures/ui/Controls/DefaultController/${key}@2x.png`
export const glyphKey = (image: unknown) => typeof image === 'string' ? /^rbxasset:\/\/textures\/ui\/Controls\/DefaultController\/(\w+)@2x\.png$/.exec(image)?.[1] : undefined
export const REFS = ['target', 'fill', 'handle', 'label'] as const
export const FROM = ['Fade', 'Scale', 'Pop', 'Top', 'Bottom', 'Left', 'Right'] as const
/** How long a change takes, as TweenInfo has it. */
export interface Timing { time: number; style?: string; direction?: string; delay?: number }
/** How it comes in when the window it is in, or is, opens. Without `close`, it goes the same way. */
export interface Motion extends Timing { from: typeof FROM[number]; close?: Timing & { from?: typeof FROM[number] } }
/** How it comes in, or how it goes. */
export const going = (m: Motion, open: boolean): Timing & { from: typeof FROM[number] } => { if (!open) return { style: 'Quad', direction: 'In', ...(m.close ?? { time: m.time }), from: m.close?.from ?? m.from }; const { close: _, ...t } = m; return t }
/** Every element that a layer goes by. */
export const refs = (l: Layer): string[] => [...REFS.flatMap(k => l.interaction?.[k] ?? []), ...(l.burst?.button !== undefined ? [l.burst.button] : [])]
/** The same layer, with its references put through `f`. */
export function relinked<T extends Layer>(l: T, f: (id: string) => string): T { if (l.burst?.button !== undefined) l = { ...l, burst: { ...l.burst, button: f(l.burst.button) } }; return l.interaction ? { ...l, interaction: { ...l.interaction, ...Object.fromEntries(REFS.flatMap(k => l.interaction![k] === undefined ? [] : [[k, f(l.interaction![k]!)]])) } } : l }
/** How long styled properties take to change: all of them, and some by themselves. */
export interface Timings extends Partial<Timing> { props?: Record<string, Timing> }
/** And when it goes to a state, by ":Hover" and so on. As in the engine, what counts is the state it goes to. */
export interface Transition extends Timings { when?: Record<string, Timings> }
/** By property, with * for all the others. */
export type Glides = Record<string, Timing>
export function glides(t: Timings | undefined): Glides { const out: Glides = {}; if (!t) return out; if (t.time !== undefined) out['*'] = { time: t.time, ...(t.style ? { style: t.style } : {}), ...(t.direction ? { direction: t.direction } : {}), ...(t.delay ? { delay: t.delay } : {}) }; return Object.assign(out, t.props) }
/** What changes an element from inside it goes by the element's timing, unless it has its own. */
export const lent = (n: Node, c: Node): Node => n.transition && !c.transition && isModifier(c) && !isEmitter(c) ? { ...c, transition: n.transition } : c
/** One over another. */
export function timed(a: Transition | undefined, b: Transition | undefined): Transition | undefined {
  if (!a || !b) return b ?? a
  const over = (x: Timings, y: Timings): Timings => { const { props: p, ...s } = x, { props: q, ...t } = y, props = { ...p, ...q }; return { ...(t.time === undefined ? s : t), ...(Object.keys(props).length ? { props } : {}) } }
  const { when: v, ...x } = a, { when: w, ...y } = b, when = { ...v }; for (const [k, t] of Object.entries(w ?? {})) when[k] = over(when[k] ?? {}, t)
  return { ...over(x, y), ...(Object.keys(when).length ? { when } : {}) }
}
export interface Node extends Layer {
  class: string; name?: string; id?: string; /** Only for the editor: not to be picked on the canvas. */ locked?: boolean; children?: Node[]
  /** An instance of a component has its id here, no children, and what it has of its own for what is inside: by id, or "id/id" in an instance inside it. */
  component?: string; over?: Record<string, Layer>
  /** Only once resolved: this modifier comes from a style. */ styled?: boolean; /** Only once resolved: how long its changes take. */ glides?: Glides; /** Resolved only: a UIScale that gets smaller on :Press. */ shrinks?: boolean
}

export type Kind = 'UDim' | 'UDim2' | 'Vector2' | 'Color3' | 'bool' | 'int' | 'float' | 'string' | 'Font' | 'Content' | 'ColorSequence' | 'NumberSequence' | 'NumberRange' | 'Rect' | `Enum.${string}`

/** Enum items by value, as the engine numbers them. */
export const ENUMS: Record<string, Record<string, number>> = {
  FillDirection: { Horizontal: 0, Vertical: 1 },
  HorizontalAlignment: { Center: 0, Left: 1, Right: 2 },
  VerticalAlignment: { Center: 0, Top: 1, Bottom: 2 },
  SortOrder: { Name: 0, LayoutOrder: 2 },
  AutomaticSize: { None: 0, X: 1, Y: 2, XY: 3 },
  SizeConstraint: { RelativeXY: 0, RelativeXX: 1, RelativeYY: 2 },
  TextXAlignment: { Left: 0, Right: 1, Center: 2 },
  TextYAlignment: { Top: 0, Center: 1, Bottom: 2 },
  TextTruncate: { None: 0, AtEnd: 1, SplitWord: 2 },
  ScaleType: { Stretch: 0, Slice: 1, Tile: 2, Fit: 3, Crop: 4 },
  ZIndexBehavior: { Global: 0, Sibling: 1 },
  ScreenInsets: { None: 0, DeviceSafeInsets: 1, CoreUISafeInsets: 2, TopbarSafeInsets: 3 },
  SafeAreaCompatibility: { None: 0, FullscreenExtension: 1 },
  ApplyStrokeMode: { Contextual: 0, Border: 1 },
  LineJoinMode: { Round: 0, Bevel: 1, Miter: 2 },
  BorderStrokePosition: { Outer: 0, Center: 1, Inner: 2 },
  StrokeSizingMode: { FixedSize: 0, ScaledSize: 1 },
  ApplyShadowMode: { Shape: 0, Text: 1 },
  GradientType: { Linear: 0, Radial: 1, Conical: 2, Elliptical: 3 },
  GradientTileMode: { Clamp: 0, Repeat: 1, Mirror: 2 },
  AspectType: { FitWithinMaxSize: 0, ScaleWithParentSize: 1 },
  DominantAxis: { Width: 0, Height: 1 },
  UIFlexAlignment: { None: 0, Fill: 1, SpaceAround: 2, SpaceBetween: 3, SpaceEvenly: 4 },
  UIFlexMode: { None: 0, Grow: 1, Shrink: 2, Fill: 3, Custom: 4 },
  ScrollingDirection: { X: 1, Y: 2, XY: 4 },
  ScrollBarInset: { None: 0, ScrollBar: 1, Always: 2 },
  ItemLineAlignment: { Automatic: 0, Start: 1, Center: 2, End: 3, Stretch: 4 },
  PreferredInput: { KeyboardAndMouse: 0, Gamepad: 1, Touch: 2, MicroGamepad: 3 },
  StartCorner: { TopLeft: 0, TopRight: 1, BottomLeft: 2, BottomRight: 3 },
  EasingStyle: { Linear: 0, Sine: 1, Back: 2, Quad: 3, Quart: 4, Quint: 5, Bounce: 6, Elastic: 7, Exponential: 8, Circular: 9, Cubic: 10 },
  EasingDirection: { In: 0, Out: 1, InOut: 2 },
  ParticleEmitter2DEmissionMode: { Point: 0, BoundingBox: 1 },
  ParticleFlipbookLayout: { None: 0, Grid2x2: 1, Grid4x4: 2, Grid8x8: 3, Custom: 4 },
  ParticleFlipbookMode: { Loop: 0, OneShot: 1, PingPong: 2, Random: 3 },
}

const GUI: Record<string, Kind> = {
  Position: 'UDim2', Size: 'UDim2', AnchorPoint: 'Vector2', Rotation: 'float', AutomaticSize: 'Enum.AutomaticSize', SizeConstraint: 'Enum.SizeConstraint',
  LayoutOrder: 'int', ZIndex: 'int', Visible: 'bool', Interactable: 'bool', Active: 'bool', Selectable: 'bool', ClipsDescendants: 'bool', BackgroundColor3: 'Color3', BackgroundTransparency: 'float', BorderSizePixel: 'int',
}
const TEXT: Record<string, Kind> = {
  Text: 'string', RichText: 'bool', TextSize: 'float', TextColor3: 'Color3', TextTransparency: 'float', FontFace: 'Font', TextWrapped: 'bool', TextScaled: 'bool', LineHeight: 'float',
  TextXAlignment: 'Enum.TextXAlignment', TextYAlignment: 'Enum.TextYAlignment', TextTruncate: 'Enum.TextTruncate',
}
const IMAGE: Record<string, Kind> = {
  Image: 'Content', ImageColor3: 'Color3', ImageTransparency: 'float', ScaleType: 'Enum.ScaleType', SliceCenter: 'Rect', SliceScale: 'float', TileSize: 'UDim2',
}
const FLOW: Record<string, Kind> = { HorizontalAlignment: 'Enum.HorizontalAlignment', VerticalAlignment: 'Enum.VerticalAlignment', FillDirection: 'Enum.FillDirection', SortOrder: 'Enum.SortOrder' }

export const CLASSES: Record<string, Record<string, Kind>> = {
  ScreenGui: { Enabled: 'bool', DisplayOrder: 'int', ResetOnSpawn: 'bool', ScreenInsets: 'Enum.ScreenInsets', SafeAreaCompatibility: 'Enum.SafeAreaCompatibility', ZIndexBehavior: 'Enum.ZIndexBehavior' },
  Frame: GUI,
  ScrollingFrame: { ...GUI, CanvasSize: 'UDim2', AutomaticCanvasSize: 'Enum.AutomaticSize', CanvasPosition: 'Vector2', ScrollingEnabled: 'bool', ScrollingDirection: 'Enum.ScrollingDirection', ScrollBarThickness: 'int', ScrollBarImageColor3: 'Color3', ScrollBarImageTransparency: 'float', VerticalScrollBarInset: 'Enum.ScrollBarInset', HorizontalScrollBarInset: 'Enum.ScrollBarInset' },
  CanvasGroup: { ...GUI, GroupTransparency: 'float', GroupColor3: 'Color3' },
  TextLabel: { ...GUI, ...TEXT },
  TextButton: { ...GUI, ...TEXT, AutoButtonColor: 'bool' },
  TextBox: { ...GUI, ...TEXT, PlaceholderText: 'string', PlaceholderColor3: 'Color3', ClearTextOnFocus: 'bool', MultiLine: 'bool' },
  ImageLabel: { ...GUI, ...IMAGE },
  ImageButton: { ...GUI, ...IMAGE, AutoButtonColor: 'bool' },
  UIListLayout: { ...FLOW, Padding: 'UDim', Wraps: 'bool', HorizontalFlex: 'Enum.UIFlexAlignment', VerticalFlex: 'Enum.UIFlexAlignment', ItemLineAlignment: 'Enum.ItemLineAlignment' },
  UIGridLayout: { ...FLOW, CellSize: 'UDim2', CellPadding: 'UDim2', FillDirectionMaxCells: 'int', StartCorner: 'Enum.StartCorner' },
  UIFlexItem: { FlexMode: 'Enum.UIFlexMode' },
  UIPadding: { PaddingLeft: 'UDim', PaddingRight: 'UDim', PaddingTop: 'UDim', PaddingBottom: 'UDim' },
  UICorner: { CornerRadius: 'UDim', TopLeftRadius: 'UDim', TopRightRadius: 'UDim', BottomLeftRadius: 'UDim', BottomRightRadius: 'UDim' },
  UIStroke: { Color: 'Color3', Thickness: 'float', Transparency: 'float', ApplyStrokeMode: 'Enum.ApplyStrokeMode', LineJoinMode: 'Enum.LineJoinMode', BorderStrokePosition: 'Enum.BorderStrokePosition', BorderOffset: 'UDim', StrokeSizingMode: 'Enum.StrokeSizingMode', ZIndex: 'int', Enabled: 'bool' },
  UIShadow: { Color: 'Color3', Transparency: 'float', BlurRadius: 'UDim', Offset: 'UDim2', Spread: 'UDim2', Inset: 'bool', Mode: 'Enum.ApplyShadowMode', ShowBehindParent: 'bool', ZIndex: 'int', Enabled: 'bool' },
  UIGradient: { Color: 'ColorSequence', Transparency: 'NumberSequence', Rotation: 'float', Offset: 'Vector2', Type: 'Enum.GradientType', TileMode: 'Enum.GradientTileMode', Scale: 'float', Enabled: 'bool' },
  UIScale: { Scale: 'float' },
  UIAspectRatioConstraint: { AspectRatio: 'float', AspectType: 'Enum.AspectType', DominantAxis: 'Enum.DominantAxis' },
  UISizeConstraint: { MinSize: 'Vector2', MaxSize: 'Vector2' },
  UITextSizeConstraint: { MinTextSize: 'int', MaxTextSize: 'int' },
  ParticleEmitter2D: {
    Enabled: 'bool', TextureContent: 'Content', Color: 'ColorSequence', Transparency: 'NumberSequence', Size: 'NumberSequence', Squash: 'NumberSequence', Brightness: 'float', Blend: 'float', LightInfluence: 'float', ZIndex: 'int',
    Rate: 'float', Lifetime: 'NumberRange', EmissionMode: 'Enum.ParticleEmitter2DEmissionMode', EmissionOffset: 'Vector2', EmissionSpread: 'Vector2', EmissionAngle: 'float', SpreadAngle: 'float',
    Speed: 'NumberRange', Acceleration: 'Vector2', Drag: 'float', Rotation: 'NumberRange', RotSpeed: 'NumberRange', LockedToParent: 'bool', TimeScale: 'float',
    FlipbookLayout: 'Enum.ParticleFlipbookLayout', FlipbookSizeX: 'int', FlipbookSizeY: 'int', FlipbookMode: 'Enum.ParticleFlipbookMode', FlipbookFramerate: 'NumberRange', FlipbookStartRandom: 'bool', FlipbookBlendFrames: 'bool',
  },
}

/** Each corner by itself, clockwise from the top left. What is not set is CornerRadius. */
export const CORNERS = ['TopLeftRadius', 'TopRightRadius', 'BottomRightRadius', 'BottomLeftRadius'] as const
export const isGui = (n: Node) => 'AnchorPoint' in (CLASSES[n.class] ?? {})
export const isEmitter = (n: Pick<Node, 'class'>) => n.class === 'ParticleEmitter2D'
export const isText = (n: Node) => 'TextSize' in (CLASSES[n.class] ?? {})
export const isImage = (n: Node) => 'ImageColor3' in (CLASSES[n.class] ?? {})
export const child = (n: Node, cls: string) => n.children?.find(c => c.class === cls)
export const fontUrl = (family: string) => family.includes('://') ? family : `rbxasset://fonts/families/${family}.json`
type Wide<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean : T
export function prop<T extends Value>(n: Node | undefined, name: string, or: T): Wide<T> { return (n?.props?.[name] ?? or) as Wide<T> }

/** What the engine has when a property is not set (scripts/learn.ts). */
export const DEFAULTS = defaults as unknown as Record<string, Record<string, Value>>
export const get = <T extends Value = Value>(n: Node, name: string): T => (n.props?.[name] ?? (n.class === 'UICorner' ? n.props?.CornerRadius : undefined) ?? DEFAULTS[n.class]?.[name]) as T
export const isButton = (n: Pick<Node, 'class'>) => n.class === 'TextButton' || n.class === 'ImageButton'
export const isContainer = (n: Node) => ['ScreenGui', 'Frame', 'ScrollingFrame', 'CanvasGroup'].includes(n.class)
/** UICorner, UIListLayout and the like: they change what they are in, and have no place of their own. */
export const isModifier = (n: Node) => n.class !== 'ScreenGui' && !isGui(n)

export const isToken = (v: unknown): v is TokenRef => typeof v === 'object' && v !== null && !Array.isArray(v) && typeof (v as TokenRef).token === 'string'
/** In the order they win: what is selected still looks so under the pointer. Selected is a tag of ours, the others are the engine's. */
export const STATES = ['Hover', 'Press', 'Selected', 'NonInteractable'] as const
export type State = typeof STATES[number]
export interface When { query?: string; state?: State }
export function parseWhen(key: string): When | null { const m = /^(?:@([A-Za-z]\w*))?(?::(Hover|Press|Selected|NonInteractable))?$/.exec(key); return m && key ? { ...(m[1] ? { query: m[1] } : {}), ...(m[2] ? { state: m[2] as State } : {}) } : null }
export const whenKey = (w: When) => `${w.query ? `@${w.query}` : ''}${w.state ? `:${w.state}` : ''}`
/** What a style, a variant or a token cannot set. */
export const fixed = (cls: string, k: string) => cls === 'ScreenGui' || cls === 'ParticleEmitter2D' || cls === 'TextBox' && k === 'Text' || k === 'Interactable' || k === 'Active' || k === 'Selectable'

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), nums = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(num), hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const seq = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.length >= 2 && v.length <= 20 && v.every((k, i) => Array.isArray(k) && k.length === 2 && num(k[0]) && ok(k[1]) && (i ? k[0] >= v[i - 1][0] : k[0] === 0)) && v.at(-1)[0] === 1
export function valid(kind: Kind, v: unknown): boolean {
  if (kind.startsWith('Enum.')) return typeof v === 'string' && Object.hasOwn(ENUMS[kind.slice(5)]!, v)
  switch (kind) {
    case 'UDim': case 'Vector2': return nums(v, 2)
    case 'NumberRange': return nums(v, 2) && (v as number[])[0]! <= (v as number[])[1]!
    case 'UDim2': case 'Rect': return nums(v, 4)
    case 'Color3': return hex(v)
    case 'bool': return typeof v === 'boolean'
    case 'int': return Number.isInteger(v)
    case 'float': return num(v)
    case 'string': case 'Content': return typeof v === 'string'
    case 'Font': { const f = v as FontFace; return !!f && typeof f.family === 'string' && /^[\w ./:-]+$/.test(f.family) && (f.weight === undefined || num(f.weight)) }
    case 'ColorSequence': return seq(v, hex)
    case 'NumberSequence': return seq(v, num)
    default: return false
  }
}

const lasts = (t: Timing, more: string[] = []) => num(t.time) && t.time >= 0 && t.time <= 10 && (t.delay === undefined || num(t.delay) && t.delay >= 0 && t.delay <= 10) && (t.style === undefined || Object.hasOwn(ENUMS.EasingStyle!, t.style)) && (t.direction === undefined || Object.hasOwn(ENUMS.EasingDirection!, t.direction)) && Object.keys(t).every(k => ['time', 'style', 'direction', 'delay', ...more].includes(k))
const eases = (t: Timings, more: string[] = []) => typeof t === 'object' && t && lasts({ ...t, time: t.time ?? 0 }, ['props', ...more]) && Object.values(t.props ?? {}).every(x => typeof x === 'object' && x && lasts(x))
/** What is wrong with what it does and how it moves, as far as it can be told without the rest of the file. */
export function unsound(l: Layer, path: string): string[] {
  const bad: string[] = [], a = l.interaction, m = l.motion
  if (a) {
    if (!DOES.includes(a.does)) return [`${path}: ${JSON.stringify(a.does)} is not something it can do. These are: ${DOES.join(', ')}`]
    for (const k of Object.keys(a)) if (!(['does', ...(a.does === 'Slider' ? ['value', 'min', 'max', 'step', 'suffix', 'fill', 'handle', 'label'] : a.does === 'Switch' ? ['value'] : a.does === 'OpenClose' ? ['target', 'autoClose'] : ['target'])].includes(k))) bad.push(`${path}: ${a.does} has no ${k}`)
    for (const k of REFS) if (a[k] !== undefined && typeof a[k] !== 'string') bad.push(`${path}: ${k} is an element`)
    for (const k of ['min', 'max', 'step'] as const) if (a[k] !== undefined && (!num(a[k]) || k === 'step' && a[k]! < 0)) bad.push(`${path}: ${k} is a number`)
    if (a.value !== undefined && !(a.does === 'Slider' ? num(a.value) : typeof a.value === 'boolean')) bad.push(`${path}: the value of a ${a.does} is ${a.does === 'Slider' ? 'a number' : 'true or false'}`)
    if (a.min !== undefined && a.max !== undefined && a.min >= a.max) bad.push(`${path}: max must be more than min`)
    if (a.autoClose !== undefined && typeof a.autoClose !== 'boolean') bad.push(`${path}: autoClose is true or false`)
    if (a.suffix !== undefined && typeof a.suffix !== 'string') bad.push(`${path}: suffix is text`)
  }
  if (l.shortcut !== undefined && !(SHORTCUTS as readonly string[]).includes(l.shortcut)) bad.push(`${path}: ${JSON.stringify(l.shortcut)} cannot be a shortcut. These can: ${SHORTCUTS.join(', ')}${l.shortcut === 'ButtonA' ? '. A already uses the button that is selected' : ''}`)
  if (m && !(FROM.includes(m.from) && lasts(m, ['from', 'close']) && (m.close === undefined || typeof m.close === 'object' && m.close && lasts(m.close, ['from']) && (m.close.from === undefined || FROM.includes(m.close.from))))) bad.push(`${path}: a motion is {"from":"Scale","time":0.25,"style":"Back","direction":"Out","delay":0,"close":{"from":"Fade","time":0.15}}, from ${FROM.join(', ')}`)
  const b = l.burst; if (b && !(['Press', 'Open'].includes(b.on) && Number.isInteger(b.count) && b.count >= 1 && b.count <= 500 && (b.button === undefined || b.on === 'Press' && typeof b.button === 'string') && Object.keys(b).every(k => ['on', 'count', 'button', 'delay'].includes(k)) && (b.delay === undefined || typeof b.delay === 'number' && b.delay >= 0 && b.delay <= 10))) bad.push(`${path}: a burst is {"on":"Press","count":30} or {"on":"Open","count":30}, up to 500 at once, with "button" for a Press of a button that it is not in, and "delay" for seconds to wait first, up to 10`)
  const c = l.code, name = (v: unknown) => typeof v === 'string' && /^[A-Za-z]\w*$/.test(v); if (c !== undefined && !(typeof c === 'object' && c && !Array.isArray(c) && Object.keys(c).every(k => ['props', 'event', 'list'].includes(k)) && (c.props === undefined || typeof c.props === 'object' && c.props && Object.values(c.props).every(name)) && (c.event === undefined || name(c.event)) && (c.list === undefined || typeof c.list === 'object' && c.list && name(c.list.name) && Object.entries(c.list).every(([k, v]) => ['name', 'selected', 'onSelect'].includes(k) && name(v))))) bad.push(`${path}: code is {"props":{"Text":"title"},"event":"onBuy","list":{"name":"items"}}, each a name of letters, digits and _, starting with a letter`)
  const t = l.transition; if (t && !(eases(t, ['when']) && Object.entries(t.when ?? {}).every(([k, x]) => k.startsWith(':') && parseWhen(k) && eases(x)))) bad.push(`${path}: a transition is {"time":0.15,"style":"Quad","direction":"Out","delay":0}, with "props":{"Size":{"time":0.3}} for some by themselves and "when":{":Hover":{"time":0.05}} for going to a state`)
  return bad
}
/** Every property, checked against its class. A misspelt one is refused here rather than lost in Studio. */
export function check(n: Node, path = n.name ?? n.class): string[] {
  const kinds: Record<string, Kind> | undefined = Object.hasOwn(CLASSES, n.class) ? CLASSES[n.class] : undefined
  if (!kinds) return [`${path}: ${n.class} is not supported`]
  const bad: string[] = []
  for (const [k, v] of Object.entries(n.props ?? {})) {
    const kind = kinds[k]
    if (!kind) bad.push(`${path}: ${n.class} has no ${k}`)
    else if (isToken(v) ? fixed(n.class, k) : !valid(kind, v)) bad.push(isToken(v) ? `${path}.${k} cannot use a token` : `${path}.${k}: ${JSON.stringify(v)} is not a ${kind}`)
  }
  for (const [w, props] of Object.entries(n.when ?? {})) {
    if (!parseWhen(w)) bad.push(`${path}: ${w} is not a variant. Use @Query, :Hover, :Press, :Selected, :NonInteractable, or both as @Query:Hover`)
    for (const [k, v] of Object.entries(props)) if (!Object.hasOwn(kinds, k)) bad.push(`${path}: ${n.class} has no ${k}`); else if (fixed(n.class, k)) bad.push(`${path}: ${n.class}.${k} cannot change in a variant`); else if (!isToken(v) && !valid(kinds[k]!, v)) bad.push(`${path}.${k} (${w}): ${JSON.stringify(v)} is not a ${kinds[k]}`)
  }
  bad.push(...unsound(n, path))
  for (const t of [n.transition, ...Object.values(n.transition?.when ?? {})]) for (const k of Object.keys(t?.props ?? {})) if (!Object.hasOwn(kinds, k)) bad.push(`${path}: ${n.class} has no ${k}`)
  return bad.concat(...(n.children ?? []).map(c => check(c, `${path}/${c.name ?? c.class}`)))
}
