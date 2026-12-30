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
export interface Layer { props?: Props; when?: Record<string, Props>; /** Ids of the styles it has. */ styles?: string[]; transition?: Transition }
/** How long a styled property takes to change, as TweenInfo has it. */
export interface Transition { time: number; style?: string; direction?: string }
export interface Node extends Layer {
  class: string; name?: string; id?: string; /** Only for the editor: not to be picked on the canvas. */ locked?: boolean; children?: Node[]
  /** An instance of a component has its id here, no children, and what it has of its own for what is inside: by id, or "id/id" in an instance inside it. */
  component?: string; over?: Record<string, Layer>
  /** Only once resolved: this modifier comes from a style. */ styled?: boolean
}

export type Kind = 'UDim' | 'UDim2' | 'Vector2' | 'Color3' | 'bool' | 'int' | 'float' | 'string' | 'Font' | 'Content' | 'ColorSequence' | 'NumberSequence' | 'Rect' | `Enum.${string}`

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
  StartCorner: { TopLeft: 0, TopRight: 1, BottomLeft: 2, BottomRight: 3 },
  EasingStyle: { Linear: 0, Sine: 1, Back: 2, Quad: 3, Quart: 4, Quint: 5, Bounce: 6, Elastic: 7, Exponential: 8, Circular: 9, Cubic: 10 },
  EasingDirection: { In: 0, Out: 1, InOut: 2 },
}

const GUI: Record<string, Kind> = {
  Position: 'UDim2', Size: 'UDim2', AnchorPoint: 'Vector2', Rotation: 'float', AutomaticSize: 'Enum.AutomaticSize', SizeConstraint: 'Enum.SizeConstraint',
  LayoutOrder: 'int', ZIndex: 'int', Visible: 'bool', Interactable: 'bool', Active: 'bool', ClipsDescendants: 'bool', BackgroundColor3: 'Color3', BackgroundTransparency: 'float', BorderSizePixel: 'int',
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
  ScrollingFrame: { ...GUI, CanvasSize: 'UDim2', AutomaticCanvasSize: 'Enum.AutomaticSize', CanvasPosition: 'Vector2', ScrollingDirection: 'Enum.ScrollingDirection', ScrollBarThickness: 'int', ScrollBarImageColor3: 'Color3', ScrollBarImageTransparency: 'float', VerticalScrollBarInset: 'Enum.ScrollBarInset', HorizontalScrollBarInset: 'Enum.ScrollBarInset' },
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
}

/** Each corner by itself, clockwise from the top left. What is not set is CornerRadius. */
export const CORNERS = ['TopLeftRadius', 'TopRightRadius', 'BottomRightRadius', 'BottomLeftRadius'] as const
export const isGui = (n: Node) => 'Size' in (CLASSES[n.class] ?? {})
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
export const STATES = ['Hover', 'Press', 'NonInteractable'] as const
export type State = typeof STATES[number]
export interface When { query?: string; state?: State }
export function parseWhen(key: string): When | null { const m = /^(?:@([A-Za-z]\w*))?(?::(Hover|Press|NonInteractable))?$/.exec(key); return m && key ? { ...(m[1] ? { query: m[1] } : {}), ...(m[2] ? { state: m[2] as State } : {}) } : null }
export const whenKey = (w: When) => `${w.query ? `@${w.query}` : ''}${w.state ? `:${w.state}` : ''}`
/** What a style, a variant or a token cannot set. */
export const fixed = (cls: string, k: string) => cls === 'ScreenGui' || cls === 'TextBox' && k === 'Text' || k === 'Interactable' || k === 'Active'

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), nums = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(num), hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const seq = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.length >= 2 && v.length <= 20 && v.every((k, i) => Array.isArray(k) && k.length === 2 && num(k[0]) && ok(k[1]) && (i ? k[0] >= v[i - 1][0] : k[0] === 0)) && v.at(-1)[0] === 1
export function valid(kind: Kind, v: unknown): boolean {
  if (kind.startsWith('Enum.')) return typeof v === 'string' && Object.hasOwn(ENUMS[kind.slice(5)]!, v)
  switch (kind) {
    case 'UDim': case 'Vector2': return nums(v, 2)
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
    if (!parseWhen(w)) bad.push(`${path}: ${w} is not a variant. Use @Query, :Hover, :Press, :NonInteractable, or both as @Query:Hover`)
    for (const [k, v] of Object.entries(props)) if (!Object.hasOwn(kinds, k)) bad.push(`${path}: ${n.class} has no ${k}`); else if (fixed(n.class, k)) bad.push(`${path}: ${n.class}.${k} cannot change in a variant`); else if (!isToken(v) && !valid(kinds[k]!, v)) bad.push(`${path}.${k} (${w}): ${JSON.stringify(v)} is not a ${kinds[k]}`)
  }
  const t = n.transition; if (t && !(num(t.time) && t.time >= 0 && t.time <= 10 && (t.style === undefined || Object.hasOwn(ENUMS.EasingStyle!, t.style)) && (t.direction === undefined || Object.hasOwn(ENUMS.EasingDirection!, t.direction)))) bad.push(`${path}: a transition is {"time":0.15,"style":"Quad","direction":"Out"}`)
  return bad.concat(...(n.children ?? []).map(c => check(c, `${path}/${c.name ?? c.class}`)))
}
