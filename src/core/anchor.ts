// What grows or shrinks on hover and press does so around its AnchorPoint, so an element that gets such a state gets a
// center one, and a Position that keeps it where it is.

import { definition } from './components.ts'
import { apply, index, type Doc, type Edit } from './edits.ts'
import { DEFAULTS, isGui, isModifier, isToken, parseWhen, type Node, type Props, type Value } from './model.ts'

const presses = (n: Node) => Object.entries(n.when ?? {}).some(([k, p]) => ['Hover', 'Press'].includes(parseWhen(k)?.state ?? '') && Object.keys(p).length > 0)
/** An instance with what its component has. */
const whole = (doc: Doc, n: Node): Node => { const d = definition(doc, n.component); if (!d) return n; const when = { ...d.when }; for (const [k, p] of Object.entries(n.when ?? {})) when[k] = { ...when[k], ...p }; return { ...d, ...n, props: { ...d.props, ...n.props }, when, styles: n.styles ?? d.styles, children: d.children } as Node }
const dressed = (doc: Doc, n: Node) => (n.styles ?? []).flatMap(id => doc.styles?.find(s => s.id === id) ?? [])
const animated = (doc: Doc, n: Node) => presses(n) || [...n.children ?? [], ...dressed(doc, n).flatMap(s => [s, ...s.children ?? []])].some(c => (isModifier(c) || !!doc.styles?.includes(c)) && presses(c))

/** These edits, and what centers the elements that get their first hover or press state by them. `skipped` could not be without moving. */
export function centered(doc: Doc, edits: Edit[]): { edits: Edit[]; skipped: string[] } {
  if (!edits.some(e => e.op === 'add' || e.op === 'set' && (e.when !== undefined || e.styles))) return { edits, skipped: [] }
  const after = apply(doc, edits), was = index(doc), more: Edit[] = [], skipped: string[] = [], said = new Set(edits.flatMap(e => e.op === 'set' && e.props && 'AnchorPoint' in e.props ? [e.id] : []))
  for (const { node, in: top } of index(after).values()) {
    if (top === 'styles' || !isGui(node) || said.has(node.id!)) continue
    const n = whole(after, node), old = was.get(node.id!)?.node; if (!animated(after, n) || old && animated(doc, whole(doc, old))) continue
    const own = n.props ?? {}, at = own.AnchorPoint ?? [0, 0]; if (!old && node.props?.AnchorPoint !== undefined && !node.component || !isToken(at) && (at as number[]).every(v => v === 0.5)) continue
    const read = (k: string, p: Props = own) => (p[k] ?? own[k] ?? DEFAULTS[n.class]![k]) as Value, scale = n.children?.find(c => c.class === 'UIScale'), styles = dressed(after, n)
    const place = ['Position', 'Size', 'AnchorPoint'], odd = [own, ...Object.values(n.when ?? {})].some(p => [...place, 'AutomaticSize'].some(k => isToken(p[k]))) || Object.values(n.when ?? {}).some(p => p.AnchorPoint !== undefined || p.AutomaticSize !== undefined) || styles.some(s => [s.props, ...Object.values(s.when ?? {})].some(p => p?.Position !== undefined || p?.AnchorPoint !== undefined) || s.props?.Size !== undefined || s.props?.AutomaticSize !== undefined)
    if (odd || read('AutomaticSize') !== 'None' || read('SizeConstraint') !== 'RelativeXY' || n.children?.some(c => ['UIAspectRatioConstraint', 'UISizeConstraint'].includes(c.class)) || scale && (isToken(scale.props?.Scale) || Object.keys(scale.when ?? {}).some(k => k.startsWith('@')))) { skipped.push(node.name ?? node.class); continue }
    const s = (scale?.props?.Scale ?? 1) as number, [ax, ay] = at as [number, number], r = (v: number) => Math.round(v * 1e5) / 1e5
    const moved = (key?: string): Value => { const q = key && parseWhen(key)?.query, there = q ? n.when?.[`@${q}`] ?? {} : {}, p = read('Position', { ...there, ...(key ? n.when![key] : {}) }) as number[], z = read('Size', there) as number[], x = (0.5 - ax) * s, y = (0.5 - ay) * s; return [r(p[0]! + z[0]! * x), Math.round(p[1]! + z[1]! * x), r(p[2]! + z[2]! * y), Math.round(p[3]! + z[3]! * y)] }
    more.push({ op: 'set', id: node.id!, props: { AnchorPoint: [0.5, 0.5], Position: moved() } })
    for (const [k, p] of Object.entries(n.when ?? {})) if (p.Position !== undefined || p.Size !== undefined && !parseWhen(k)!.state) more.push({ op: 'set', id: node.id!, when: k, props: { Position: moved(k) } })
  }
  return { edits: [...edits, ...more], skipped }
}
