// Lays out and draws every test screen, and posts back rectangles and pictures.
import { layout, type Box } from '../src/core/layout.ts'
import { isText, type FontFace, type Node } from '../src/core/model.ts'
import { fontsOf } from '../src/core/rich.ts'
import { draw } from '../src/render/draw.ts'
import { cssFont, loadFont, measure } from '../src/render/fonts.ts'
import { scenes } from './scenes.ts'

const [w, h] = new URLSearchParams(location.search).get('v')!.split('x').map(Number) as [number, number]
const all = (n: Node): Node[] => [n, ...(n.children ?? []).flatMap(all)]
const turned = (b: Box, up?: Box) => {
  const a = Number(up?.node.props?.Rotation ?? 0) * Math.PI / 180
  if (!a || !up) return [b.x, b.y, b.w, b.h]
  const cx = up.x + up.w / 2, cy = up.y + up.h / 2, dx = b.x + b.w / 2 - cx, dy = b.y + b.h / 2 - cy
  return [cx + dx * Math.cos(a) - dy * Math.sin(a) - b.w / 2, cy + dx * Math.sin(a) + dy * Math.cos(a) - b.h / 2, b.w, b.h]
}
const advances = (b: Box) => { const c = document.createElement('canvas').getContext('2d')!; c.font = cssFont((b.node.props?.FontFace ?? { family: 'LegacyArial' }) as FontFace, b.text!.size); return b.text!.lines.map(l => [...l.text].map(x => c.measureText(x).width)) }
const post = (path: string, body: BodyInit) => fetch('/out/' + path, { method: 'POST', body })
try {
  const nodes = scenes.flatMap(all), images = new Map<string, HTMLImageElement>()
  await Promise.all(nodes.filter(isText).flatMap(fontsOf).map(f => loadFont(f).catch(() => {})))
  await Promise.all([...new Set(nodes.map(n => n.props?.Image as string).filter(Boolean))].map(async u => { const i = new Image(); i.src = u.replace('rbxasset://', '/rbxcontent/'); await i.decode(); images.set(u, i) }))
  const out: Record<string, unknown> = {}
  // AbsolutePosition of what is inside something turned is of its turned middle.
  const flat = (b: Box, up?: Box): unknown => ({ name: b.node.name, rect: turned(b, up), bounds: b.text && [b.text.width, b.text.height], size: b.text?.size, lines: b.text?.lines.map(l => l.text), children: b.children.map(c => flat(c, b)), adv: b.text && advances(b) })
  for (const s of scenes) {
    const c = document.createElement('canvas'); c.width = 1920; c.height = Math.round(1920 * h / w)
    const box = layout(s, w, h, measure)
    const ctx = c.getContext('2d')!; ctx.scale(1920 / w, 1920 / w)
    draw(ctx, [box], images)
    out[s.name!] = flat(box)
    await post(`${s.name}.web.png`, await new Promise<Blob>(ok => c.toBlob(b => ok(b!))))
  }
  await post('web.json', JSON.stringify(out))
} catch (e) { await post('error.txt', String((e as Error).stack ?? e)) }
await post('done', '')
