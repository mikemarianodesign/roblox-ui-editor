// The document: a tree of real Roblox instances, with real property names. Nothing is translated on the way out.

export type UDim = [scale: number, offset: number]
export type UDim2 = [xs: number, xo: number, ys: number, yo: number]
export type Vec2 = [number, number]
export interface FontFace { family: string; weight?: number; italic?: boolean }
/** [time, "#rrggbb"] and [time, value] */
export type ColorSeq = [number, string][]
export type NumberSeq = [number, number][]
export type Value = string | number | boolean | number[] | FontFace | ColorSeq | NumberSeq

export interface Node { class: string; name?: string; props?: Record<string, Value>; children?: Node[] }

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
  ApplyStrokeMode: { Contextual: 0, Border: 1 },
  LineJoinMode: { Round: 0, Bevel: 1, Miter: 2 },
  AspectType: { FitWithinMaxSize: 0, ScaleWithParentSize: 1 },
  DominantAxis: { Width: 0, Height: 1 },
  UIFlexAlignment: { None: 0, Fill: 1, SpaceAround: 2, SpaceBetween: 3, SpaceEvenly: 4 },
  UIFlexMode: { None: 0, Grow: 1, Shrink: 2, Fill: 3, Custom: 4 },
  StartCorner: { TopLeft: 0, TopRight: 1, BottomLeft: 2, BottomRight: 3 },
}

const GUI: Record<string, Kind> = {
  Position: 'UDim2', Size: 'UDim2', AnchorPoint: 'Vector2', Rotation: 'float', AutomaticSize: 'Enum.AutomaticSize', SizeConstraint: 'Enum.SizeConstraint',
  LayoutOrder: 'int', ZIndex: 'int', Visible: 'bool', ClipsDescendants: 'bool', BackgroundColor3: 'Color3', BackgroundTransparency: 'float', BorderSizePixel: 'int',
}
const TEXT: Record<string, Kind> = {
  Text: 'string', TextSize: 'float', TextColor3: 'Color3', TextTransparency: 'float', FontFace: 'Font', TextWrapped: 'bool', TextScaled: 'bool', LineHeight: 'float',
  TextXAlignment: 'Enum.TextXAlignment', TextYAlignment: 'Enum.TextYAlignment', TextTruncate: 'Enum.TextTruncate',
}
const IMAGE: Record<string, Kind> = {
  Image: 'Content', ImageColor3: 'Color3', ImageTransparency: 'float', ScaleType: 'Enum.ScaleType', SliceCenter: 'Rect', SliceScale: 'float', TileSize: 'UDim2',
}
const FLOW: Record<string, Kind> = { HorizontalAlignment: 'Enum.HorizontalAlignment', VerticalAlignment: 'Enum.VerticalAlignment', FillDirection: 'Enum.FillDirection', SortOrder: 'Enum.SortOrder' }

export const CLASSES: Record<string, Record<string, Kind>> = {
  ScreenGui: { Enabled: 'bool', DisplayOrder: 'int', ResetOnSpawn: 'bool', ScreenInsets: 'Enum.ScreenInsets', ZIndexBehavior: 'Enum.ZIndexBehavior' },
  Frame: GUI,
  CanvasGroup: { ...GUI, GroupTransparency: 'float', GroupColor3: 'Color3' },
  TextLabel: { ...GUI, ...TEXT },
  TextButton: { ...GUI, ...TEXT, AutoButtonColor: 'bool' },
  ImageLabel: { ...GUI, ...IMAGE },
  ImageButton: { ...GUI, ...IMAGE, AutoButtonColor: 'bool' },
  UIListLayout: { ...FLOW, Padding: 'UDim', Wraps: 'bool', HorizontalFlex: 'Enum.UIFlexAlignment', VerticalFlex: 'Enum.UIFlexAlignment' },
  UIGridLayout: { ...FLOW, CellSize: 'UDim2', CellPadding: 'UDim2', FillDirectionMaxCells: 'int', StartCorner: 'Enum.StartCorner' },
  UIFlexItem: { FlexMode: 'Enum.UIFlexMode' },
  UIPadding: { PaddingLeft: 'UDim', PaddingRight: 'UDim', PaddingTop: 'UDim', PaddingBottom: 'UDim' },
  UICorner: { CornerRadius: 'UDim' },
  UIStroke: { Color: 'Color3', Thickness: 'float', Transparency: 'float', ApplyStrokeMode: 'Enum.ApplyStrokeMode', LineJoinMode: 'Enum.LineJoinMode' },
  UIGradient: { Color: 'ColorSequence', Transparency: 'NumberSequence', Rotation: 'float', Offset: 'Vector2' },
  UIScale: { Scale: 'float' },
  UIAspectRatioConstraint: { AspectRatio: 'float', AspectType: 'Enum.AspectType', DominantAxis: 'Enum.DominantAxis' },
  UISizeConstraint: { MinSize: 'Vector2', MaxSize: 'Vector2' },
  UITextSizeConstraint: { MinTextSize: 'int', MaxTextSize: 'int' },
}

export const isGui = (n: Node) => 'Size' in (CLASSES[n.class] ?? {})
export const isText = (n: Node) => 'TextSize' in (CLASSES[n.class] ?? {})
export const isImage = (n: Node) => 'ImageColor3' in (CLASSES[n.class] ?? {})
export const child = (n: Node, cls: string) => n.children?.find(c => c.class === cls)
export const fontUrl = (family: string) => family.includes('://') ? family : `rbxasset://fonts/families/${family}.json`
type Wide<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean : T
export function prop<T extends Value>(n: Node | undefined, name: string, or: T): Wide<T> { return (n?.props?.[name] ?? or) as Wide<T> }

/** Every property, checked against its class. A misspelt one is refused here rather than lost in Studio. */
export function check(n: Node, path = n.name ?? n.class): string[] {
  const kinds = CLASSES[n.class]
  if (!kinds) return [`${path}: ${n.class} is not supported`]
  const bad: string[] = []
  for (const [k, v] of Object.entries(n.props ?? {})) {
    const kind = kinds[k]
    if (!kind) bad.push(`${path}: ${n.class} has no ${k}`)
    else if (kind.startsWith('Enum.') && !(String(v) in ENUMS[kind.slice(5)]!)) bad.push(`${path}.${k}: ${v} is not a ${kind}`)
  }
  return bad.concat(...(n.children ?? []).map(c => check(c, `${path}/${c.name ?? c.class}`)))
}
